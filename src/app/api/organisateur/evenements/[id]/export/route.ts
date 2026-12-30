import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildEventReport, REPORTS, type ReportKind } from "@/lib/event-reports";
import { getEventAccess } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";
import { createSlug } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id || !(await getEventAccess(session.user.id, session.user.role, id)).manage) {
    return NextResponse.json({ message: "Accès refusé." }, { status: 403 });
  }
  const kind = new URL(request.url).searchParams.get("rapport") || "";
  if (!Object.hasOwn(REPORTS, kind)) {
    return NextResponse.json({ message: "Rapport inconnu." }, { status: 400 });
  }
  const event = await prisma.event.findUnique({ where: { id }, select: { title: true } });
  const csv = await buildEventReport(id, kind as ReportKind);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${createSlug(event?.title || "evenement")}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
