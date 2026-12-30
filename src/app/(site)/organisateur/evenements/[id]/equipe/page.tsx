import type { Metadata } from "next";
import { addTeamMember, removeTeamMember } from "@/actions/event-team";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { ActionForm } from "@/components/organizer/ActionForm";
import { OrganizerEventHeader } from "@/components/organizer/OrganizerEventHeader";
import { requireOrganizerEvent } from "@/lib/organizer-page";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Équipe d’accueil" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function OrganizerTeamPage({ params }: Props) {
  const { id } = await params;
  const { access, event } = await requireOrganizerEvent(id);
  const staff = await prisma.eventStaff.findMany({
    where: { eventId: id },
    include: { user: { select: { name: true, email: true } } },
    orderBy: [{ role: "asc" }, { user: { name: "asc" } }],
  });

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <OrganizerEventHeader event={event} current="equipe" owner={access.owner} />
      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <div className="admin-card">
          <h2 className="font-display text-xl">Ajouter une personne</h2>
          <p className="mt-2 text-paper-muted">
            Elle doit avoir un compte sur KISHA BUZZ. Elle ouvre « Contrôle d’entrée » dans son compte et ne voit que cet
            événement.
          </p>
          <ActionForm action={addTeamMember} fields={{ eventId: id }} submit="Ajouter" resetOnSuccess className="mt-5 space-y-4">
            <div>
              <label htmlFor="email">E-mail de son compte</label>
              <input id="email" name="email" type="email" required />
            </div>
            <div>
              <label htmlFor="role">Rôle</label>
              <select id="role" name="role" defaultValue="SCANNER">
                <option value="SCANNER">Agent d’accueil : scanne et cherche un nom</option>
                {access.owner ? (
                  <option value="MANAGER">Responsable : gère aussi invités, tables et rapports</option>
                ) : null}
              </select>
            </div>
          </ActionForm>
        </div>
        <div>
          <h2 className="font-display text-xl">Équipe ({staff.length})</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {staff.map((row) => (
              <li key={row.userId} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{row.user.name}</span>
                  <span className="block break-all text-sm text-paper-muted">
                    {row.role === "MANAGER" ? "Responsable" : "Agent d’accueil"} · {row.user.email}
                  </span>
                </span>
                {access.owner || row.role === "SCANNER" ? (
                  <form action={removeTeamMember}>
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="userId" value={row.userId} />
                    <SubmitButton variant="ghost" pendingLabel="…">
                      Retirer
                    </SubmitButton>
                  </form>
                ) : null}
              </li>
            ))}
            {!staff.length ? (
              <li className="py-8 text-paper-muted">Personne pour l’instant. Vous pouvez déjà scanner vous-même.</li>
            ) : null}
          </ul>
        </div>
      </div>
    </section>
  );
}
