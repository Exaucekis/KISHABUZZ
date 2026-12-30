import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OrganizerCodeForm, OrganizerRequestForm } from "@/components/organizer/OrganizerRequestForm";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { auth } from "@/lib/auth";
import { canCreateOrganizerEvent } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Organiser un événement",
  robots: { index: true, follow: true },
  description:
    "Demandez un espace organisateur KISHA BUZZ : publiez votre événement, gérez vos invités, vos tables et l’accueil le jour J.",
};
export const dynamic = "force-dynamic";

const STEPS = [
  { title: "Vous faites votre demande", detail: "Quelques lignes sur vous et vos événements, puis un code pour confirmer votre e-mail." },
  { title: "KISHA BUZZ vous répond", detail: "Nous lisons chaque demande. La réponse arrive par e-mail." },
  { title: "Vous préparez l’événement", detail: "Affiche, dates, lieu, billets, invités et tables. Nous le relisons avant de le publier." },
  { title: "Vous accueillez vos invités", detail: "Le téléphone de votre équipe scanne les billets et affiche le nom, la table et l’heure d’arrivée." },
];

export default async function OrganizerRequestPage() {
  const session = await auth();
  const user = session?.user;
  if (user && (await canCreateOrganizerEvent(user.id, user.role))) redirect("/organisateur");
  const profile = user ? await prisma.organizerProfile.findUnique({ where: { userId: user.id } }) : null;

  return (
    <>
      <section className="page-head">
        <div className="mx-auto max-w-5xl px-4 md:px-6">
          <h1 className="font-display text-4xl leading-tight md:text-6xl">Organiser un événement</h1>
          <p className="mt-4 max-w-2xl text-lg text-paper-muted">
            Concert, gala, conférence, mariage : annoncez-le sur KISHA BUZZ, distribuez vos billets et accueillez vos
            invités sans liste papier.
          </p>
        </div>
      </section>
      <section className="organizer-space mx-auto grid max-w-5xl gap-10 px-4 py-14 md:grid-cols-[1fr_1.2fr] md:px-6">
        <ol className="space-y-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4">
              <span className="w-6 shrink-0 font-display text-2xl text-ember-text" aria-hidden>
                {index + 1}
              </span>
              <div>
                <h2 className="font-semibold">{step.title}</h2>
                <p className="mt-1 text-paper-muted">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div>
          {!user ? (
            <div className="admin-card">
              <h2 className="font-display text-2xl">Commencez par un compte</h2>
              <p className="mt-3 text-paper-muted">
                La demande se fait depuis un compte KISHA BUZZ. Une fois inscrit, choisissez « Organiser un événement »
                dans votre compte.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="/connexion?callbackUrl=/organisateur/demande">Se connecter</ButtonLink>
                <ButtonLink href="/inscription" variant="secondary">
                  Créer un compte
                </ButtonLink>
              </div>
            </div>
          ) : profile?.status === "PENDING" ? (
            <div className="admin-card">
              <h2 className="font-display text-2xl">Demande envoyée</h2>
              <p className="mt-3 text-paper-muted">
                KISHA BUZZ étudie la demande de « {profile.name} ». Vous recevrez la réponse à{" "}
                <strong className="break-all text-paper">{user.email}</strong>.
              </p>
            </div>
          ) : profile?.status === "SUSPENDED" ? (
            <div className="admin-card">
              <h2 className="font-display text-2xl">Espace suspendu</h2>
              <p className="mt-3 whitespace-pre-line text-paper-muted">{profile.reviewNote}</p>
              <div className="mt-6">
                <ButtonLink href="/contact" variant="secondary">
                  Nous écrire
                </ButtonLink>
              </div>
            </div>
          ) : profile?.status === "UNCONFIRMED" ? (
            <OrganizerCodeForm email={user.email || ""} />
          ) : (
            <div className="space-y-5">
              {profile?.status === "REJECTED" ? (
                <div className="admin-card">
                  <h2 className="font-semibold">Votre demande n’a pas été acceptée</h2>
                  <p className="mt-2 whitespace-pre-line text-paper-muted">{profile.reviewNote}</p>
                </div>
              ) : null}
              <OrganizerRequestForm
                values={{
                  name: profile?.name || user.name || "",
                  phone: profile?.phone || "",
                  city: profile?.city || "",
                  about: profile?.about || "",
                }}
                label={profile ? "Renvoyer ma demande" : "Envoyer ma demande"}
              />
            </div>
          )}
        </div>
      </section>
    </>
  );
}
