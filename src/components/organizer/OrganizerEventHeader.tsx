import Link from "next/link";
import { eventPlace, eventStatusLabel } from "@/lib/events";
import { formatDate } from "@/lib/utils";

export type OrganizerTab = "ventes" | "invites" | "tables" | "equipe" | "fiche";

type Props = {
  event: {
    id: string;
    title: string;
    status: string;
    startsAt: Date;
    venueName: string;
    city: string;
    pendingJson: string;
  };
  current: OrganizerTab;
  owner: boolean;
};

const TABS: { id: OrganizerTab; label: string; path: string; ownerOnly?: boolean }[] = [
  { id: "ventes", label: "Ventes et rapports", path: "" },
  { id: "invites", label: "Invités", path: "/invites" },
  { id: "tables", label: "Tables", path: "/tables" },
  { id: "equipe", label: "Équipe d’accueil", path: "/equipe" },
  { id: "fiche", label: "Fiche", path: "/fiche", ownerOnly: true },
];

export function OrganizerEventHeader({ event, current, owner }: Props) {
  const open = event.status === "PUBLISHED" || event.status === "SOLD_OUT";
  return (
    <header>
      <Link href="/organisateur" className="text-sm font-semibold text-ember-text">
        ← Mes événements
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight md:text-4xl">{event.title}</h1>
          <p className="mt-2 text-paper-muted">
            {formatDate(event.startsAt, "EEEE d MMMM yyyy · HH:mm")}
            {eventPlace(event) ? ` · ${eventPlace(event)}` : ""}
          </p>
          <p className="mt-2 text-sm font-semibold text-ember-text">
            {eventStatusLabel(event.status)}
            {event.pendingJson ? " · changement à valider" : ""}
          </p>
        </div>
        {open ? (
          <Link href={`/scan?event=${event.id}`} className="admin-btn admin-btn-primary">
            Accueil et scan
          </Link>
        ) : null}
      </div>
      <nav className="organizer-nav mt-6" aria-label="Rubriques de l’événement">
        {TABS.filter((tab) => owner || !tab.ownerOnly).map((tab) => (
          <Link
            key={tab.id}
            href={`/organisateur/evenements/${event.id}${tab.path}`}
            className={`chip${tab.id === current ? " is-active" : ""}`}
            aria-current={tab.id === current ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
