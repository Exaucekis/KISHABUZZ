import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { scanTicketAtEvent } from "@/lib/ticket-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ message: "Connexion requise." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { payload?: string; eventId?: string };
  return NextResponse.json(
    await scanTicketAtEvent({
      rawPayload: String(body.payload || ""),
      eventId: String(body.eventId || ""),
      staff: { userId: session.user.id, role: session.user.role },
      deviceNote: request.headers.get("user-agent") || "",
    })
  );
}
