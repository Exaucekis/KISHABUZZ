import { getMediaBucket } from "@/lib/media-bucket";
import { serveMedia } from "@/lib/serve-media";

export const dynamic = "force-dynamic";

/** Sur Cloudflare, `worker.ts` répond avant Next.js ; cette route sert de repli. */
export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const bucket = getMediaBucket();
  if (!bucket) return new Response("Not found", { status: 404 });
  const { key } = await params;
  return serveMedia(bucket, key.map((part) => decodeURIComponent(part)).join("/"), request);
}
