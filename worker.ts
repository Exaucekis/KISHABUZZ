// Point d'entrée Cloudflare : copies des pages publiques, médias R2, application OpenNext, tâches planifiées.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- le fichier n’existe qu’après le build
// @ts-ignore `.open-next/worker.js` est généré par `opennextjs-cloudflare build`.
import { default as app } from "./.open-next/worker.js";
import type { MediaBucket } from "./src/lib/media-bucket";
import { serveMedia } from "./src/lib/serve-media";
import { hasSession, planPage, RENDER_HEADER, servePage, type PageCacheEnv } from "./src/worker/page-cache";

type Env = PageCacheEnv & { AUTH_URL: string };
type Context = { waitUntil(promise: Promise<unknown>): void };

const CRON_PATHS: Record<string, string> = {
  "0 5 * * *": "/api/cron/publish",
  "15 5 * * *": "/api/cron/tickets",
};

const worker = {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const url = new URL(request.url);
    const isSite = url.hostname === "www.kisha-buzz.com" || url.hostname === "kisha-buzz.com";
    if (isSite && (url.hostname !== "www.kisha-buzz.com" || url.protocol === "http:")) {
      url.hostname = "www.kisha-buzz.com";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 308);
    }

    // Rendu demandé par le cache de pages lui-même.
    if (env.CRON_SECRET && request.headers.get(RENDER_HEADER) === env.CRON_SECRET) {
      const headers = new Headers(request.headers);
      headers.delete(RENDER_HEADER);
      return app.fetch(new Request(request, { headers }), env, ctx);
    }

    if (request.method === "GET" || request.method === "HEAD") {
      const { pathname } = url;
      if (pathname.startsWith("/media/")) {
        let key: string;
        try {
          key = decodeURIComponent(pathname.slice("/media/".length));
        } catch {
          return new Response("Not found", { status: 404 });
        }
        return serveMedia(env.MEDIA_BUCKET as unknown as MediaBucket, key, request);
      }
      // Chaque page demande la session : sans cookie, la réponse est toujours `null`.
      if (pathname === "/api/auth/session" && !hasSession(request)) {
        return Response.json(null, { headers: { "Cache-Control": "private, no-store" } });
      }
      const plan = env.CRON_SECRET ? planPage(request) : null;
      if (plan) return servePage(plan, request, env, ctx);
    }
    return app.fetch(request, env, ctx);
  },

  async scheduled(event: { cron: string }, env: Env, ctx: Context) {
    const path = CRON_PATHS[event.cron];
    if (!path) throw new Error(`Cron inconnu : ${event.cron}`);
    const response: Response = await app.fetch(
      new Request(`${env.AUTH_URL}${path}`, {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }),
      env,
      ctx
    );
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  },
};

export default worker;
