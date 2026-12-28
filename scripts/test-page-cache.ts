import assert from "node:assert/strict";
import { decodeSnapshot, encodeSnapshot, planPage, servePage, type PageCacheEnv } from "../src/worker/page-cache";

const B = "https://www.kisha-buzz.com";
const plan = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  planPage(new Request(B + path, { headers, method }));

for (const path of ["/", "/contact", "/publications", "/publications/x", "/arena-culture/emissions/x", "/evenements/x", "/connexion", "/recherche"]) {
  assert.ok(plan(path), path);
}
for (const path of [
  "/admin", "/compte", "/compte/billets", "/scan", "/organisateur", "/recherche?q=a", "/s/KB-TCK-1", "/paiement/1",
  "/evenements/x/commander", "/arena-culture/alertes/desinscription?token=a", "/newsletter/desinscription?token=a",
  "/api/cron/publish", "/publications/x?preview=1", "/connexion?callbackUrl=/admin",
]) {
  assert.equal(plan(path), null, path);
}
assert.equal(plan("/", { cookie: "a=1; __Secure-authjs.session-token=z" }), null);
assert.equal(plan("/", { cookie: "authjs.session-token.0=z" }), null);
assert.ok(plan("/", { cookie: "authjs.csrf-token=z" }));
assert.equal(plan("/contact", {}, "POST"), null);

// Un paramètre inconnu ne crée pas de variante et n'atteint pas le rendu ; un paramètre lu, si.
assert.equal(plan("/?utm_source=a")?.cacheKey, plan("/")?.cacheKey);
assert.equal(plan("/?utm_source=a")?.url, `${B}/`);
assert.notEqual(plan("/publications?type=a")?.cacheKey, plan("/publications")?.cacheKey);
// La clé suit les en-têtes réels, pas l'empreinte `_rsc` fournie par le client.
assert.notEqual(plan("/?_rsc=a", { rsc: "1" })?.cacheKey, plan("/?_rsc=a")?.cacheKey);
assert.equal(plan("/?_rsc=a")?.cacheKey, plan("/?_rsc=b")?.cacheKey);

const round = decodeSnapshot(encodeSnapshot({ savedAt: 5, headers: [["a", "b"]], body: new TextEncoder().encode("é\nx") }));
assert.equal(round?.savedAt, 5);
assert.equal(new TextDecoder().decode(round?.body), "é\nx");

async function main() {
  const store = new Map<string, Uint8Array>();
  let answer: () => Response = () => new Response("v1", { headers: { "content-type": "text/html" } });
  let renders = 0;
  const env = {
    CRON_SECRET: "s",
    MEDIA_BUCKET: {
      get: async (key: string) => {
        const data = store.get(key);
        return data ? { arrayBuffer: async () => data.slice().buffer as ArrayBuffer } : null;
      },
      put: async (key: string, value: Uint8Array) => void store.set(key, value),
    },
    WORKER_SELF_REFERENCE: {
      fetch: async (request: Request) => {
        renders++;
        assert.equal(request.headers.get("cookie"), null);
        return answer();
      },
    },
  } satisfies PageCacheEnv;
  const now = Date.now;
  const visit = async () => {
    const jobs: Promise<unknown>[] = [];
    const request = new Request(`${B}/contact`, { headers: { cookie: "x=1" } });
    const response = await servePage(planPage(request)!, request, env, { waitUntil: (job) => void jobs.push(job) });
    const result = `${response.status} ${response.headers.get("x-kb-cache")} ${await response.text()}`;
    await Promise.all(jobs);
    return result;
  };

  assert.equal(await visit(), "200 MISS v1");
  assert.equal(await visit(), "200 HIT v1");
  assert.equal(renders, 1);
  answer = () => { throw new Error("exceededCpu"); };
  Date.now = () => now() + 5 * 60_000;
  assert.equal(await visit(), "200 STALE v1");
  Date.now = () => now() + 3 * 3600_000;
  assert.equal(await visit(), "200 STALE-ERROR v1");
  answer = () => new Response("v2");
  assert.equal(await visit(), "200 MISS v2");
  store.clear();
  answer = () => new Response("non", { status: 404 });
  assert.equal(await visit(), "404 null non");
  answer = () => new Response("moi", { headers: { "set-cookie": "a=b" } });
  assert.equal(await visit(), "200 null moi");
  assert.equal(store.size, 0);
  Date.now = now;
  console.log("page cache tests: ok");
}

void main();
