import { NextResponse } from "next/server";
import { VIDEO_MAX, VIDEO_TYPES, newUploadKey } from "@/lib/admin-upload-store";
import { auth } from "@/lib/auth";
import { getMediaBucket, type UploadedPart } from "@/lib/media-bucket";
import { canAccessAdmin } from "@/lib/roles";
import { absoluteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Envoi d'une vidéo vers R2 en plusieurs morceaux (la mémoire d'un Worker est limitée à 128 Mo).
 *   POST ?action=create&type=…&name=…&folder=…    → { key, uploadId }
 *   POST ?action=part&key=…&uploadId=…&part=N     → { partNumber, etag }   (corps : le morceau)
 *   POST ?action=complete&key=…&uploadId=…        → { url }                (corps : la liste des morceaux)
 *   POST ?action=abort&key=…&uploadId=…
 */
const PART_MAX = 10 * 1024 * 1024;

function fail(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !canAccessAdmin(session.user.role)) return fail("Non autorisé.", 401);

  const bucket = getMediaBucket();
  if (!bucket) return fail("Stockage R2 indisponible.", 501);

  const query = new URL(request.url).searchParams;
  const action = query.get("action");

  try {
    if (action === "create") {
      const type = query.get("type") || "";
      if (!VIDEO_TYPES.has(type)) return fail("Formats vidéo acceptés : MP4, WebM, OGG, MOV.");
      const key = newUploadKey(query.get("folder") || "media", type, query.get("name") || "");
      const upload = await bucket.createMultipartUpload(key, { httpMetadata: { contentType: type } });
      return NextResponse.json({ key, uploadId: upload.uploadId });
    }

    const key = query.get("key") || "";
    const uploadId = query.get("uploadId") || "";
    if (!key || !uploadId) return fail("Envoi inconnu.");
    const upload = bucket.resumeMultipartUpload(key, uploadId);

    if (action === "part") {
      const partNumber = Number(query.get("part"));
      if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 100) {
        return fail("Morceau invalide.");
      }
      const chunk = await request.arrayBuffer();
      if (!chunk.byteLength || chunk.byteLength > PART_MAX) return fail("Morceau invalide.");
      const part = await upload.uploadPart(partNumber, chunk);
      return NextResponse.json({ partNumber: part.partNumber, etag: part.etag });
    }

    if (action === "complete") {
      const parts = (await request.json()) as UploadedPart[];
      const stored = await upload.complete(parts);
      if (stored.size > VIDEO_MAX) {
        await bucket.delete(key);
        return fail("Vidéo trop lourde (80 Mo max).");
      }
      return NextResponse.json({ url: absoluteUrl(`/media/${key}`) });
    }

    if (action === "abort") {
      await upload.abort();
      return NextResponse.json({ ok: true });
    }
    return fail("Action inconnue.");
  } catch (error) {
    console.error("[video-upload]", error instanceof Error ? error.message : error);
    return fail("Échec de l’envoi de la vidéo.", 500);
  }
}
