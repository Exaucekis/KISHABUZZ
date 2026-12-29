/**
 * Copies des pages publiques dans R2, pour tenir dans la limite CPU du plan gratuit de Workers.
 *
 * Un visiteur sans session reçoit la copie ; Next.js ne tourne que pour la créer ou la rafraîchir,
 * dans une invocation séparée (WORKER_SELF_REFERENCE) : si elle dépasse la limite, la copie reste servie.
 * Une requête avec session, un formulaire ou une page hors liste va toujours à Next.js.
 */
import { PAGE_SNAPSHOT_PREFIX } from "@/lib/serve-media";

const FRESH_MS = 2 * 60_000;
/** Au-delà, la page est recalculée avant de répondre ; la copie ne sert plus qu'en cas d'échec. */
const STALE_MS = 60 * 60_000;
const RENDER_ATTEMPTS = 3;
export const RENDER_HEADER = "x-kb-render";

const PUBLIC_PATHS = [
  /^\/$/,
  /^\/(a-propos|collaborations|conditions-d-utilisation|contact|galerie|mentions-legales|politique-de-confidentialite)$/,
  /^\/(connexion|inscription|recherche)$/,
  /^\/(robots\.txt|sitemap\.xml)$/,
  /^\/(chroniques|publications|portfolio|evenements)(\/[^/]+)?$/,
  /^\/arena-culture(\/(affiches|calendrier))?$/,
  /^\/arena-culture\/(albums|archives|emissions|invites|photos|videos)(\/[^/]+)?$/,
];

/** Seuls paramètres lus par ces pages. Tout autre (utm_*, fbclid…) est retiré avant le rendu. */
const PAGE_PARAMS = ["annee", "categorie", "mois", "page", "saison", "spotlight", "type", "video"];
/** Paramètres qui changent la page selon le visiteur ou en trop de variantes : pas de copie. */
const BYPASS_PARAMS = ["callbackUrl", "error", "preview", "q"];
/** En-têtes de navigation Next.js dont dépend la réponse : ils font tous partie de la clé. */
const RSC_HEADERS = [
  "rsc",
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-router-state-tree",
  "next-url",
];
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?(?:authjs\.session-token|__prerender_bypass)/;
const DROPPED_HEADERS = /^(set-cookie|date|content-length|content-encoding|transfer-encoding|connection|cf-.*|server|report-to|nel|alt-svc)$/i;

export function hasSession(request: Request) {
  return SESSION_COOKIE.test(request.headers.get("cookie") || "");
}

export type PagePlan = { cacheKey: string; url: string; headers: Record<string, string> };

/** Décrit la copie à servir, ou `null` si la requête doit aller à Next.js. */
export function planPage(request: Request): PagePlan | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (hasSession(request)) return null;
  const url = new URL(request.url);
  if (!PUBLIC_PATHS.some((pattern) => pattern.test(url.pathname))) return null;
  if (BYPASS_PARAMS.some((name) => url.searchParams.has(name))) return null;

  const kept = new URLSearchParams();
  for (const name of PAGE_PARAMS) {
    for (const value of url.searchParams.getAll(name)) {
      if (value.length > 100) return null;
      kept.append(name, value);
    }
  }

  const headers: Record<string, string> = {};
  for (const name of RSC_HEADERS) {
    const value = request.headers.get(name);
    if (value === null) continue;
    if (value.length > 4096) return null;
    headers[name] = value;
  }

  const search = kept.toString();
  const cacheKey = JSON.stringify([url.host, url.pathname, search, headers]);
  // `_rsc` n'est qu'une empreinte des en-têtes ci-dessus, que Next.js peut vérifier.
  const rsc = url.searchParams.get("_rsc");
  if (rsc !== null) kept.append("_rsc", rsc);
  const query = kept.toString();
  return { cacheKey, url: `${url.origin}${url.pathname}${query ? `?${query}` : ""}`, headers };
}

type Snapshot = { savedAt: number; headers: [string, string][]; body: Uint8Array };

export function encodeSnapshot(snapshot: Snapshot) {
  const head = new TextEncoder().encode(
    `${JSON.stringify({ savedAt: snapshot.savedAt, headers: snapshot.headers })}\n`
  );
  const out = new Uint8Array(head.length + snapshot.body.length);
  out.set(head);
  out.set(snapshot.body, head.length);
  return out;
}

export function decodeSnapshot(data: Uint8Array): Snapshot | null {
  const end = data.indexOf(10);
  if (end < 0) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(data.subarray(0, end)));
    return { savedAt: head.savedAt, headers: head.headers, body: data.subarray(end + 1) };
  } catch {
    return null;
  }
}

type Bucket = {
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(key: string, value: Uint8Array): Promise<unknown>;
};
export type PageCacheEnv = {
  MEDIA_BUCKET: Bucket;
  WORKER_SELF_REFERENCE: { fetch(request: Request): Promise<Response> };
  CF_VERSION_METADATA?: { id: string };
  CRON_SECRET?: string;
};
type Context = { waitUntil(promise: Promise<unknown>): void };

async function snapshotKey(plan: PagePlan, version: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plan.cacheKey));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  // Une version par déploiement : une page ne peut pas citer les fichiers JS d'un ancien build.
  return `${PAGE_SNAPSHOT_PREFIX}${version}/${hex}`;
}

/** Rend la page dans une autre invocation, sans aucun en-tête du visiteur. */
async function render(plan: PagePlan, env: PageCacheEnv, attempts: number) {
  let failure: Response | null = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await env.WORKER_SELF_REFERENCE.fetch(
        new Request(plan.url, {
          headers: { ...plan.headers, [RENDER_HEADER]: env.CRON_SECRET || "" },
          redirect: "manual",
        })
      );
      if (response.status < 500) return response;
      failure = response;
    } catch {
      // Limite CPU dépassée : l'invocation est interrompue sans réponse.
    }
  }
  return failure;
}

async function toSnapshot(response: Response): Promise<Snapshot | null> {
  if (response.status !== 200 || response.headers.has("set-cookie")) return null;
  const headers = [...response.headers].filter(([name]) => !DROPPED_HEADERS.test(name));
  return { savedAt: Date.now(), headers, body: new Uint8Array(await response.arrayBuffer()) };
}

function respond(snapshot: Snapshot, request: Request, state: string) {
  const headers = new Headers(snapshot.headers);
  headers.set("x-kb-cache", state);
  return new Response(request.method === "HEAD" ? null : (snapshot.body as unknown as BodyInit), { headers });
}

const refreshing = new Set<string>();

async function refresh(plan: PagePlan, key: string, env: PageCacheEnv) {
  if (refreshing.has(key)) return;
  refreshing.add(key);
  try {
    const response = await render(plan, env, 1);
    const snapshot = response && (await toSnapshot(response));
    if (snapshot) await env.MEDIA_BUCKET.put(key, encodeSnapshot(snapshot));
  } catch (error) {
    console.warn("page-cache: rafraîchissement impossible", String(error));
  } finally {
    refreshing.delete(key);
  }
}

export async function servePage(plan: PagePlan, request: Request, env: PageCacheEnv, ctx: Context) {
  const key = await snapshotKey(plan, env.CF_VERSION_METADATA?.id || "dev");
  const stored = await env.MEDIA_BUCKET.get(key).catch(() => null);
  const snapshot = stored ? decodeSnapshot(new Uint8Array(await stored.arrayBuffer())) : null;
  const age = snapshot ? Date.now() - snapshot.savedAt : Infinity;

  if (snapshot && age < FRESH_MS) return respond(snapshot, request, "HIT");
  if (snapshot && age < STALE_MS) {
    ctx.waitUntil(refresh(plan, key, env));
    return respond(snapshot, request, "STALE");
  }

  const response = await render(plan, env, RENDER_ATTEMPTS);
  if (response && response.status < 500) {
    const fresh = await toSnapshot(response);
    if (!fresh) return response;
    ctx.waitUntil(env.MEDIA_BUCKET.put(key, encodeSnapshot(fresh)).catch(() => undefined));
    return respond(fresh, request, "MISS");
  }
  if (snapshot) return respond(snapshot, request, "STALE-ERROR");
  return response ?? new Response("Service momentanément indisponible.", { status: 503, headers: { "Retry-After": "5" } });
}
