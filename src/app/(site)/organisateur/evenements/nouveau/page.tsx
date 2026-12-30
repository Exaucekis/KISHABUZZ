import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventForm } from "@/components/admin/EventForm";
import { auth } from "@/lib/auth";
import { getVisibleEventCategories } from "@/lib/data";
import { canCreateOrganizerEvent } from "@/lib/organizer";

export const metadata: Metadata = { title: "Nouvel événement", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NewOrganizerEventPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/connexion?callbackUrl=/organisateur/evenements/nouveau");
  if (!(await canCreateOrganizerEvent(session.user.id, session.user.role))) redirect("/organisateur/demande");
  const categories = await getVisibleEventCategories();

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <Link href="/organisateur" className="text-sm font-semibold text-ember-text">
        ← Mes événements
      </Link>
      <h1 className="mt-4 font-display text-3xl md:text-4xl">Nouvel événement</h1>
      <p className="mb-8 mt-3 max-w-2xl text-paper-muted">
        Gardez-le en brouillon le temps de le préparer. Quand vous l’envoyez, KISHA BUZZ le relit puis le publie.
      </p>
      <EventForm categories={categories} organizers={[]} organizerMode />
    </section>
  );
}
