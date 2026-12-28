import type { MediaBucket } from "@/lib/media-bucket";

/** Copies de pages (src/worker/page-cache.ts) : même bucket, jamais servies sous /media. */
export const PAGE_SNAPSHOT_PREFIX = "_pages/";

function notFound() {
  return new Response("Not found", { status: 404 });
}

/** Sert un média public stocké dans R2 (clés identiques à celles de l’ancien Vercel Blob). */
export async function serveMedia(bucket: MediaBucket, key: string, request: Request) {
  if (!key || key.startsWith(PAGE_SNAPSHOT_PREFIX)) return notFound();
  const hasRange = request.headers.has("range");
  const object = await bucket.get(key, {
    onlyIf: request.headers,
    ...(hasRange ? { range: request.headers } : {}),
  });
  if (!object) return notFound();

  const headers = new Headers({
    "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
    // Chaque clé contient un identifiant unique : le contenu d'une URL ne change jamais.
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    ETag: object.httpEtag,
    "X-Content-Type-Options": "nosniff",
    // Un SVG téléversé est servi depuis le domaine du site : aucun script ne doit s’y exécuter.
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox",
  });

  // Condition If-None-Match satisfaite : R2 renvoie l'objet sans corps.
  if (!object.body) return new Response(null, { status: 304, headers });

  if (hasRange && object.range) {
    const { suffix } = object.range;
    const offset = suffix !== undefined ? Math.max(0, object.size - suffix) : object.range.offset ?? 0;
    const length = suffix !== undefined ? object.size - offset : object.range.length ?? object.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set("Content-Length", String(length));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}
