import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getEventAccess } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";

/** Contrôle commun aux pages d'un événement dans l'espace organisateur. */
export async function requireOrganizerEvent(id: string, need: "manage" | "owner" = "manage") {
  const session = await auth();
  if (!session?.user?.id) redirect(`/connexion?callbackUrl=/organisateur/evenements/${id}`);
  const access = await getEventAccess(session.user.id, session.user.role, id);
  if (!access[need]) redirect("/organisateur");
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) notFound();
  return { user: session.user, access, event };
}
