"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formString, requireAdmin, type AdminActionState } from "@/lib/admin";
import { writeEventAudit } from "@/lib/event-audit";
import { reviewJsonToFormData } from "@/lib/event-review";
import { parseEventForm, persistEvent, revalidateEvents } from "@/lib/event-save";
import { canAccessAllOrganizerEvents } from "@/lib/organizer";
import { sendOrganizerMail } from "@/lib/organizer-mail";
import { prisma } from "@/lib/prisma";
import { absoluteUrl } from "@/lib/utils";

/** Accepter un organisateur ou un événement engage KISHA BUZZ : réservé aux admins et superadmins. */
async function requireReviewer() {
  const session = await requireAdmin();
  if (!canAccessAllOrganizerEvents(session.user.role)) redirect("/admin");
  return session.user;
}

const DECISIONS = {
  APPROVE: { from: ["PENDING", "REJECTED"], to: "APPROVED", done: "Organisateur accepté." },
  REJECT: { from: ["PENDING"], to: "REJECTED", done: "Demande refusée." },
  SUSPEND: { from: ["APPROVED"], to: "SUSPENDED", done: "Organisateur suspendu." },
  RESTORE: { from: ["SUSPENDED"], to: "APPROVED", done: "Organisateur rétabli." },
} as const;

export async function reviewOrganizer(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const reviewer = await requireReviewer();
  const id = formString(formData, "id");
  const note = formString(formData, "note").slice(0, 1000);
  const key = formString(formData, "decision") as keyof typeof DECISIONS;
  const decision = DECISIONS[key];
  if (!id || !decision) return { ok: false, message: "Décision inconnue." };
  if ((key === "REJECT" || key === "SUSPEND") && note.length < 5) {
    return { ok: false, message: "Expliquez votre décision en une phrase : l’organisateur la recevra." };
  }

  const { count } = await prisma.organizerProfile.updateMany({
    where: { id, status: { in: [...decision.from] } },
    data: { status: decision.to, reviewNote: note, reviewedAt: new Date(), reviewedById: reviewer.id },
  });
  if (!count) return { ok: false, message: "Cette demande a déjà changé. Rechargez la page." };

  const profile = await prisma.organizerProfile.findUnique({
    where: { id },
    include: { user: { select: { email: true, name: true } } },
  });
  const texts = {
    APPROVE: ["Votre espace organisateur est ouvert", `Vous pouvez créer votre premier événement : ${absoluteUrl("/organisateur")}`],
    REJECT: ["Votre demande d’organisateur", `Nous ne pouvons pas accepter votre demande pour le moment.\n\n${note}\n\nVous pouvez la compléter ici : ${absoluteUrl("/organisateur/demande")}`],
    SUSPEND: ["Votre espace organisateur est suspendu", `${note}\n\nPour toute question, écrivez-nous : ${absoluteUrl("/contact")}`],
    RESTORE: ["Votre espace organisateur est rétabli", `Vous pouvez de nouveau gérer vos événements : ${absoluteUrl("/organisateur")}`],
  } as const;
  const sent = profile
    ? await sendOrganizerMail(profile.user.email, texts[key][0], `Bonjour ${profile.user.name},\n\n${texts[key][1]}`)
    : false;
  revalidatePath("/admin/organisateurs");
  revalidatePath("/organisateur", "layout");
  return { ok: true, message: `${decision.done}${sent ? "" : " L’e-mail n’a pas pu partir : prévenez la personne."}` };
}

export async function reviewEvent(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const reviewer = await requireReviewer();
  const id = formString(formData, "id");
  const accept = formString(formData, "decision") === "ACCEPT";
  const note = formString(formData, "note").slice(0, 1000);
  const stamp = formString(formData, "submittedAt");
  if (!accept && note.length < 5) {
    return { ok: false, message: "Dites à l’organisateur ce qu’il doit corriger." };
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizer: { select: { email: true, name: true } },
      ticketTypes: { select: { quantity: true, soldCount: true, reservedCount: true } },
    },
  });
  if (!event) return { ok: false, message: "Événement introuvable." };
  const creation = event.status === "PENDING_REVIEW";
  if ((!creation && !event.pendingJson) || !event.submittedAt || event.submittedAt.toISOString() !== stamp) {
    return { ok: false, message: "La demande a changé entre-temps. Rechargez la page." };
  }

  if (!accept || creation) {
    const next = accept ? "PUBLISHED" : creation ? "DRAFT" : event.status;
    const done = await prisma.$transaction(async (tx) => {
      const { count } = await tx.event.updateMany({
        where: { id, status: event.status, submittedAt: event.submittedAt },
        data: { status: next, pendingJson: "", submittedAt: null, reviewNote: note },
      });
      if (!count) return false;
      await writeEventAudit(tx, {
        eventId: id,
        actorId: reviewer.id,
        action: accept ? "REVIEW_ACCEPTED" : "REVIEW_RETURNED",
        summary: accept ? "Événement publié" : note,
      });
      return true;
    });
    if (!done) return { ok: false, message: "La demande a changé entre-temps. Rechargez la page." };
  } else {
    const requested = reviewJsonToFormData(event.pendingJson, event);
    const parsed = requested ? parseEventForm(requested, event.status) : null;
    if (!parsed?.ok) return { ok: false, message: "Ce changement n’est plus lisible. Renvoyez-le à l’organisateur." };
    const result = await persistEvent(parsed.form, {
      id,
      actorId: reviewer.id,
      checkAsPublished: true,
      extra: { pendingJson: "", reviewNote: note },
      auditAction: "REVIEW_ACCEPTED",
      expectedSubmittedAt: event.submittedAt,
    });
    if (!result.ok) return { ok: false, message: result.message };
  }

  let sent = true;
  if (event.organizer) {
    const link = absoluteUrl(`/organisateur/evenements/${id}/fiche`);
    sent = await sendOrganizerMail(
      event.organizer.email,
      accept
        ? creation
          ? `« ${event.title} » est en ligne`
          : `Changement accepté : « ${event.title} »`
        : `À corriger : « ${event.title} »`,
      accept
        ? `Bonjour ${event.organizer.name},\n\n${creation ? "Votre événement est publié" : "Votre changement est en ligne"} : ${absoluteUrl(`/evenements/${event.slug}`)}${note ? `\n\n${note}` : ""}`
        : `Bonjour ${event.organizer.name},\n\n${note}\n\nCorrigez puis renvoyez ici : ${link}`
    );
  }
  revalidateEvents(event.slug);
  redirect(
    `/admin/evenements/${id}?onglet=${accept ? "en-cours" : "fiche"}&notice=${encodeURIComponent(
      `${accept ? (creation ? "Événement publié." : "Changement mis en ligne.") : "Renvoyé à l’organisateur."}${
        sent ? "" : " L’e-mail n’a pas pu partir : prévenez l’organisateur."
      }`
    )}`
  );
}
