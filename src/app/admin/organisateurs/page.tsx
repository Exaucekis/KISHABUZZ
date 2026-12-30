import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminPageIntro } from "@/components/admin/AdminHint";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { OrganizerDecision } from "@/components/admin/ReviewForms";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { auth } from "@/lib/auth";
import { canAccessAllOrganizerEvents } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Organisateurs" };

const VIEWS = [
  { id: "demandes", label: "Demandes", hint: "À accepter ou refuser", status: ["PENDING"], empty: "Aucune demande en attente." },
  { id: "acceptes", label: "Acceptés", hint: "Peuvent créer des événements", status: ["APPROVED"], empty: "Aucun organisateur accepté." },
  { id: "suspendus", label: "Suspendus", hint: "Espace fermé", status: ["SUSPENDED"], empty: "Aucun organisateur suspendu." },
  {
    id: "autres",
    label: "Refusés ou incomplets",
    hint: "E-mail à confirmer, refus",
    status: ["REJECTED", "UNCONFIRMED"],
    empty: "Rien ici.",
  },
];

type Props = { searchParams: Promise<{ vue?: string }> };

export default async function AdminOrganizersPage({ searchParams }: Props) {
  const session = await auth();
  if (!canAccessAllOrganizerEvents(session?.user?.role)) redirect("/admin");
  const { vue } = await searchParams;
  const view = VIEWS.find((item) => item.id === vue) || VIEWS[0];
  const [profiles, groups] = await Promise.all([
    prisma.organizerProfile.findMany({
      where: { status: { in: view.status } },
      include: {
        user: { select: { name: true, email: true, _count: { select: { organizedEvents: true } } } },
        reviewedBy: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
    prisma.organizerProfile.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const count = (status: string[]) =>
    groups.filter((row) => status.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);

  return (
    <div>
      <AdminPageIntro
        title="Organisateurs"
        hint="Un organisateur accepté crée ses événements et gère ses invités. Chaque événement passe ensuite par « À valider » avant d’être publié."
        actions={
          <Link href="/admin/evenements?vue=a-valider" className="admin-btn admin-btn-ghost">
            Événements à valider
          </Link>
        }
      />
      <AdminTabs
        label="Listes d’organisateurs"
        items={VIEWS.map((item) => ({
          id: item.id,
          href: `/admin/organisateurs?vue=${item.id}`,
          label: `${item.label} (${count(item.status)})`,
          hint: item.hint,
          active: item.id === view.id,
        }))}
      />
      <div className="space-y-4">
        {profiles.map((profile) => (
          <article key={profile.id} className="admin-card grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{profile.name}</h2>
                <StatusBadge status={profile.status} />
              </div>
              <p className="mt-2 break-words text-sm text-[#aeb6c5]">
                {profile.user.name} · <a href={`mailto:${profile.user.email}`} className="underline">{profile.user.email}</a>
              </p>
              <p className="mt-1 text-sm text-[#aeb6c5]">
                <a href={`tel:${profile.phone}`} className="underline">{profile.phone}</a> · {profile.city} ·{" "}
                {profile.user._count.organizedEvents} événement{profile.user._count.organizedEvents > 1 ? "s" : ""}
              </p>
              <p className="mt-3 whitespace-pre-line break-words text-sm">{profile.about}</p>
              <p className="mt-3 text-xs text-[#9aa3b5]">
                Demande du {formatDate(profile.createdAt, "d MMMM yyyy")}
                {profile.reviewedAt
                  ? ` · décision du ${formatDate(profile.reviewedAt, "d MMMM yyyy")}${
                      profile.reviewedBy ? ` par ${profile.reviewedBy.name}` : ""
                    }`
                  : ""}
              </p>
              {profile.reviewNote ? (
                <p className="mt-2 whitespace-pre-line text-sm text-amber-200">{profile.reviewNote}</p>
              ) : null}
            </div>
            {/* La clé remet le formulaire à zéro quand le statut change. */}
            <OrganizerDecision key={profile.status} id={profile.id} status={profile.status} />
          </article>
        ))}
        {!profiles.length ? <p className="admin-card text-center text-sm text-[#9aa3b5]">{view.empty}</p> : null}
      </div>
    </div>
  );
}
