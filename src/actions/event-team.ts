"use server";

import { revalidatePath } from "next/cache";
import { formString, type AdminActionState } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { getEventAccess } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";

async function teamAccess(eventId: string) {
  const session = await auth();
  if (!session?.user?.id || !eventId) return null;
  const access = await getEventAccess(session.user.id, session.user.role, eventId);
  return access.manage ? access : null;
}

/** L'organisateur nomme responsables et agents ; un responsable ne nomme que des agents. */
export async function addTeamMember(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const eventId = formString(formData, "eventId");
  const access = await teamAccess(eventId);
  if (!access) return { ok: false, message: "Vous n’avez pas accès à cet événement." };
  const role = formString(formData, "role") === "MANAGER" ? "MANAGER" : "SCANNER";
  if (role === "MANAGER" && !access.owner) {
    return { ok: false, message: "Seul l’organisateur peut nommer un responsable." };
  }
  const email = formString(formData, "email").toLowerCase();
  const user = email
    ? await prisma.user.findUnique({ where: { email }, select: { id: true, name: true } })
    : null;
  if (!user) {
    return { ok: false, message: "Aucun compte avec cet e-mail. La personne doit d’abord s’inscrire sur le site." };
  }
  const current = await prisma.eventStaff.findUnique({ where: { eventId_userId: { eventId, userId: user.id } } });
  if (current?.role === "MANAGER" && !access.owner) {
    return { ok: false, message: "Seul l’organisateur peut modifier un responsable." };
  }
  await prisma.eventStaff.upsert({
    where: { eventId_userId: { eventId, userId: user.id } },
    create: { eventId, userId: user.id, role },
    update: { role },
  });
  revalidatePath("/organisateur", "layout");
  return {
    ok: true,
    message: `${user.name} peut ${role === "MANAGER" ? "gérer les invités et l’accueil" : "accueillir les invités"}.`,
  };
}

export async function removeTeamMember(formData: FormData) {
  const eventId = formString(formData, "eventId");
  const access = await teamAccess(eventId);
  if (!access) return;
  await prisma.eventStaff.deleteMany({
    where: {
      eventId,
      userId: formString(formData, "userId"),
      ...(access.owner ? {} : { role: "SCANNER" }),
    },
  });
  revalidatePath("/organisateur", "layout");
}
