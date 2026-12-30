"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { formString, type AdminActionState } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { writeEventAudit } from "@/lib/event-audit";
import { describeEventChanges, reviewFieldsToJson } from "@/lib/event-review";
import { checkEvent, parseEventForm, persistEvent, revalidateEvents } from "@/lib/event-save";
import { canCreateOrganizerEvent, getEventAccess } from "@/lib/organizer";
import { sendOrganizerMail } from "@/lib/organizer-mail";
import {
  checkEmailCode,
  CODE_MINUTES,
  codeResendWait,
  hashEmailCode,
  newEmailCode,
} from "@/lib/organizer-profile";
import { isValidBuyerPhone, normalizePhoneDisplay } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { absoluteUrl } from "@/lib/utils";

async function requireUser(callbackUrl: string) {
  const session = await auth();
  if (!session?.user?.id) redirect(`/connexion?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return session.user;
}

const requestSchema = z.object({
  name: z.string().min(2, "Indiquez le nom de votre structure, ou votre nom.").max(120),
  phone: z.string().refine(isValidBuyerPhone, "Indiquez un numéro valide (9 à 15 chiffres)."),
  city: z.string().min(2, "Indiquez votre ville.").max(80),
  about: z.string().min(20, "Décrivez vos événements en une ou deux phrases.").max(1000),
});

async function sendCode(user: { id: string; email?: string | null }) {
  const code = newEmailCode();
  await prisma.organizerProfile.update({
    where: { userId: user.id },
    data: { codeHash: hashEmailCode(code, user.id), codeSentAt: new Date(), codeAttempts: 0 },
  });
  return sendOrganizerMail(
    user.email || "",
    `${code} : votre code KISHA BUZZ`,
    `Bonjour,\n\nVoici le code qui confirme votre adresse pour devenir organisateur : ${code}\n\nIl est valable ${CODE_MINUTES} minutes. Si vous n’avez rien demandé, ignorez ce message.`
  );
}

export async function requestOrganizer(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const user = await requireUser("/organisateur/demande");
  const parsed = requestSchema.safeParse({
    name: formString(formData, "name"),
    phone: formString(formData, "phone"),
    city: formString(formData, "city"),
    about: formString(formData, "about"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Veuillez corriger le formulaire.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const current = await prisma.organizerProfile.findUnique({ where: { userId: user.id } });
  if (current && current.status !== "UNCONFIRMED" && current.status !== "REJECTED") {
    return { ok: false, message: "Votre demande est déjà enregistrée." };
  }
  const data = { ...parsed.data, phone: normalizePhoneDisplay(parsed.data.phone) };

  // Adresse déjà confirmée : une nouvelle demande après un refus repart directement chez KISHA BUZZ.
  if (current?.emailVerifiedAt) {
    await prisma.organizerProfile.update({ where: { userId: user.id }, data: { ...data, status: "PENDING" } });
    await notifyRequest(data.name, data.city);
    revalidatePath("/organisateur/demande");
    return { ok: true, message: "Votre demande est envoyée." };
  }

  await prisma.organizerProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });
  if (codeResendWait(current?.codeSentAt ?? null) === 0 && !(await sendCode(user))) {
    await prisma.organizerProfile.update({ where: { userId: user.id }, data: { codeSentAt: null } });
    revalidatePath("/organisateur/demande");
    return { ok: false, message: "Le code n’a pas pu être envoyé. Réessayez dans un instant." };
  }
  revalidatePath("/organisateur/demande");
  return { ok: true, message: "Un code vient d’être envoyé à votre adresse e-mail." };
}

async function notifyRequest(name: string, city: string) {
  await prisma.adminNotice.create({
    data: {
      title: "Nouvelle demande d’organisateur",
      body: `${name} · ${city}`,
      href: "/admin/organisateurs",
    },
  });
  revalidatePath("/admin", "layout");
}

export async function resendOrganizerCode(
  _prev: AdminActionState,
  _formData: FormData
): Promise<AdminActionState> {
  void _formData;
  const user = await requireUser("/organisateur/demande");
  const profile = await prisma.organizerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "UNCONFIRMED") return { ok: false, message: "Aucun code à envoyer." };
  const wait = codeResendWait(profile.codeSentAt);
  if (wait) return { ok: false, message: `Patientez encore ${wait} secondes avant un nouvel envoi.` };
  if (!(await sendCode(user))) {
    return { ok: false, message: "Le code n’a pas pu être envoyé. Réessayez dans un instant." };
  }
  return { ok: true, message: "Nouveau code envoyé." };
}

export async function confirmOrganizerEmail(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const user = await requireUser("/organisateur/demande");
  const profile = await prisma.organizerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "UNCONFIRMED") return { ok: false, message: "Aucun code à confirmer." };

  // L'essai est compté avant la comparaison : des envois simultanés ne contournent pas la limite.
  const counted = await prisma.organizerProfile.update({
    where: { userId: user.id },
    data: { codeAttempts: { increment: 1 } },
  });
  const check = checkEmailCode(formString(formData, "code"), {
    ...counted,
    codeAttempts: counted.codeAttempts - 1,
  });
  if (check !== "OK") {
    return {
      ok: false,
      message:
        check === "WRONG"
          ? "Ce code n’est pas le bon. Vérifiez votre e-mail."
          : check === "EXPIRED"
            ? "Ce code a expiré. Demandez-en un nouveau."
            : "Trop d’essais. Demandez un nouveau code.",
    };
  }
  await prisma.organizerProfile.update({
    where: { userId: user.id },
    data: { status: "PENDING", emailVerifiedAt: new Date(), codeHash: "", codeAttempts: 0 },
  });
  await notifyRequest(profile.name, profile.city);
  revalidatePath("/organisateur/demande");
  return { ok: true, message: "Adresse confirmée. Votre demande est envoyée à KISHA BUZZ." };
}

/** Seules les images envoyées sur le site sont acceptées, ou celle déjà en place. */
function posterAllowed(poster: string, current?: string) {
  if (!poster || poster === current) return true;
  return (
    poster.startsWith(absoluteUrl("/media/events/")) ||
    (process.env.NODE_ENV === "development" && poster.startsWith("/uploads/events/"))
  );
}

export async function saveOrganizerEvent(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const user = await requireUser("/organisateur");
  const id = formString(formData, "id") || null;
  const submit = formString(formData, "intent") === "submit";

  const allowed = id
    ? (await getEventAccess(user.id, user.role, id)).owner
    : await canCreateOrganizerEvent(user.id, user.role);
  if (!allowed) return { ok: false, message: "Vous n’avez pas le droit de modifier cet événement." };

  const current = id
    ? await prisma.event.findUnique({
        where: { id },
        include: {
          sessions: true,
          ticketTypes: { orderBy: { sortOrder: "asc" }, include: { sessions: true } },
        },
      })
    : null;
  if (id && !current) return { ok: false, message: "Événement introuvable." };
  if (current && !["DRAFT", "PUBLISHED", "SOLD_OUT"].includes(current.status)) {
    return {
      ok: false,
      message:
        current.status === "PENDING_REVIEW"
          ? "Cet événement attend la réponse de KISHA BUZZ. Reprenez-le en brouillon pour le modifier."
          : "Cet événement est terminé : sa fiche ne change plus.",
    };
  }
  if (!posterAllowed(formString(formData, "poster"), current?.poster)) {
    return { ok: false, message: "Envoyez l’affiche depuis votre appareil." };
  }

  const live = current?.status === "PUBLISHED" || current?.status === "SOLD_OUT";
  formData.delete("featured");
  if (current?.featured) formData.set("featured", "1");
  const parsed = parseEventForm(formData, live ? current.status : submit ? "PENDING_REVIEW" : "DRAFT");
  if (!parsed.ok) return { ok: false, message: parsed.message, fieldErrors: parsed.fieldErrors };

  if (live && current) {
    const checked = await checkEvent(parsed.form, id, true);
    if (!checked.ok) return { ok: false, message: checked.message };
    const changes = describeEventChanges(current, parsed.form);
    const updated = await prisma.$transaction(async (tx) => {
      const { count } = await tx.event.updateMany({
        where: { id: current.id, status: { in: ["PUBLISHED", "SOLD_OUT"] } },
        data: {
          summary: parsed.form.data.summary,
          description: parsed.form.data.description,
          ...(changes.length
            ? { pendingJson: reviewFieldsToJson(formData), submittedAt: new Date(), reviewNote: "" }
            : { pendingJson: "" }),
        },
      });
      if (!count) return false;
      await writeEventAudit(tx, {
        eventId: current.id,
        actorId: user.id,
        action: changes.length ? "REVIEW_REQUESTED" : "EVENT_UPDATED",
        summary: changes.length
          ? `Changement demandé : ${changes.map((row) => row.label).join(", ")}`
          : "Textes modifiés par l’organisateur",
      });
      return true;
    });
    if (!updated) return { ok: false, message: "L’événement vient de changer. Rechargez la page." };
    if (changes.length) await notifyEvent(current.id, current.title, "Changement à valider");
    revalidateEvents(current.slug);
    redirect(`/organisateur/evenements/${current.id}/fiche?etat=${changes.length ? "changement" : "enregistre"}`);
  }

  const result = await persistEvent(parsed.form, {
    id,
    actorId: user.id,
    organizerId: current?.organizerId || user.id,
    checkAsPublished: submit,
    submitted: submit,
    extra: submit ? { reviewNote: "", pendingJson: "" } : {},
    auditAction: submit ? "REVIEW_REQUESTED" : undefined,
  });
  if (!result.ok) return { ok: false, message: result.message };
  if (submit) await notifyEvent(result.event.id, result.event.title, "Événement à valider");
  revalidateEvents();
  redirect(`/organisateur/evenements/${result.event.id}/fiche?etat=${submit ? "envoye" : "enregistre"}`);
}

async function notifyEvent(eventId: string, title: string, label: string) {
  await prisma.adminNotice.create({
    data: { title: label, body: title, href: `/admin/evenements/${eventId}?onglet=validation` },
  });
}

/** Reprend un événement envoyé, ou abandonne un changement demandé, tant que KISHA BUZZ n'a pas répondu. */
export async function withdrawOrganizerEvent(formData: FormData) {
  const user = await requireUser("/organisateur");
  const id = formString(formData, "id");
  if (!id || !(await getEventAccess(user.id, user.role, id)).owner) return;
  await prisma.event.updateMany({
    where: { id, status: "PENDING_REVIEW" },
    data: { status: "DRAFT", submittedAt: null },
  });
  await prisma.event.updateMany({
    where: { id, status: { in: ["PUBLISHED", "SOLD_OUT"] } },
    data: { pendingJson: "", submittedAt: null },
  });
  revalidateEvents();
  redirect(`/organisateur/evenements/${id}/fiche?etat=repris`);
}

export async function deleteOrganizerDraft(formData: FormData) {
  const user = await requireUser("/organisateur");
  const id = formString(formData, "id");
  if (!id || !(await getEventAccess(user.id, user.role, id)).owner) return;
  const { count } = await prisma.event.deleteMany({ where: { id, status: "DRAFT", orders: { none: {} } } });
  if (!count) return;
  revalidateEvents();
  redirect("/organisateur");
}
