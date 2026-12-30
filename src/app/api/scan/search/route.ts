import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canScanEvent, searchPeople } from "@/lib/ticket-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ message: "Connexion requise." }, { status: 401 });
  const url = new URL(request.url);
  const eventId = url.searchParams.get("eventId") || "";
  if (!(await canScanEvent(session.user.id, session.user.role, eventId))) {
    return NextResponse.json({ message: "Accès refusé." }, { status: 403 });
  }
  return NextResponse.json({ matches: await searchPeople(eventId, url.searchParams.get("q") || "") }, { headers: { "Cache-Control": "private, no-store" } });
}
