import { NextResponse } from "next/server";
import { persistAdminFile } from "@/lib/admin-upload-store";
import { auth } from "@/lib/auth";
import { canAccessOrganizerHome } from "@/lib/organizer";

export const runtime = "nodejs";

const POSTER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Vérifie les premiers octets : le type annoncé par le navigateur ne suffit pas. */
function looksLikeImage(bytes: Uint8Array) {
  const text = String.fromCharCode(...bytes);
  return (
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    text.startsWith("\x89PNG") ||
    (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP")
  );
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !(await canAccessOrganizerHome(session.user.id, session.user.role))) {
    return NextResponse.json({ message: "Votre espace organisateur n’est pas ouvert." }, { status: 403 });
  }
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !POSTER_TYPES.has(file.type)) {
    return NextResponse.json({ message: "Choisissez une image JPG, PNG ou WebP." }, { status: 400 });
  }
  if (!looksLikeImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    return NextResponse.json({ message: "Ce fichier n’est pas une image lisible." }, { status: 400 });
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
  const result = await persistAdminFile(new File([file], `affiche.${extension}`, { type: file.type }), "events");
  if (!result.ok || !result.url) return NextResponse.json({ message: result.message }, { status: 400 });
  return NextResponse.json({ url: result.url });
}
