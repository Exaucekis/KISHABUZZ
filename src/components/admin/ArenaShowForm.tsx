"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import Link from "next/link";
import { archiveArenaShow, deleteArenaShow, saveArenaShow } from "@/actions/admin/arena";
import { AdminConfirmForm } from "@/components/admin/AdminConfirmForm";
import { ArenaAdditionalVideos } from "@/components/admin/ArenaAdditionalVideos";
import { MediaField } from "@/components/admin/MediaField";
import { AdminHint } from "@/components/admin/AdminHint";
import { SubmitButton } from "@/components/admin/SubmitButton";
import type { AdminActionState } from "@/lib/admin";
import { SHOW_PHOTO_COUNT, SHOW_SUMMARY_MAX } from "@/lib/arena-show";

type Guest = { id: string; name: string; profession: string };
type DomainOption = { id: string; name: string };
type Show = {
  id: string;
  title: string;
  theme: string;
  poster: string;
  videoUrl: string;
  videoThumbnail: string;
  status: string;
  number: number;
  seasonId: string | null;
  venueName: string;
  eventId: string | null;
  description: string;
  airDate: Date | null;
  guests: { guestId: string }[];
};
type ExtraVideo = { id: string; title: string; url: string; thumbnail: string; description: string };

const initial: AdminActionState = { ok: false, message: "" };

export function ArenaShowForm({
  show,
  guests,
  domains = [],
  extraVideos = [],
  photos = [],
  today,
}: {
  show?: Show;
  guests: Guest[];
  domains?: DomainOption[];
  extraVideos?: ExtraVideo[];
  photos?: string[];
  /** Jour en cours (AAAA-MM-JJ) : une émission à venir s’annonce dans Prochain invité. */
  today: string;
}) {
  const [state, action, pending] = useActionState(saveArenaShow, initial);
  const primary = guests.find((guest) => guest.id === show?.guests[0]?.guestId);
  const guestName = primary?.name || "";
  const domain = show?.theme || primary?.profession || "";

  // Envoi sans `action` : React viderait le formulaire, et les fichiers déjà envoyés, à la moindre erreur.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="admin-card space-y-1">
        {show?.id ? <input type="hidden" name="id" value={show.id} /> : null}
        <input type="hidden" name="status" value={show?.status === "ARCHIVED" ? "ARCHIVED" : "PUBLISHED"} />
        {show?.number ? <input type="hidden" name="number" value={show.number} /> : null}
        {show?.seasonId ? <input type="hidden" name="seasonId" value={show.seasonId} /> : null}
        <input type="hidden" name="venueName" value={show?.venueName || ""} />
        {show?.eventId ? <input type="hidden" name="eventId" value={show.eventId} /> : null}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
              {show?.id ? "Modifier l’émission" : "Nouvelle émission"}
            </p>
            <p className="mt-1 text-sm text-[#9aa3b5]">
              Pour une émission déjà passée : invité, date, synthèse, affiche, trois photos et
              vidéo. La plus récente prend la une ; une plus ancienne rejoint directement les
              émissions précédentes. Un invité à venir s’annonce dans l’onglet Prochain invité.
            </p>
          </div>

          <div className="admin-field">
            <label htmlFor="guestName">Nom de l’invité</label>
            <input
              id="guestName"
              name="guestName"
              required
              list="arena-show-guests"
              defaultValue={guestName}
              placeholder="Ex. Fally Ipupa"
            />
            <datalist id="arena-show-guests">
              {guests.map((guest) => (
                <option key={guest.id} value={guest.name} />
              ))}
            </datalist>
            <AdminHint>
              Tapez le nom, ou choisissez un invité déjà créé. Un nouveau nom crée la fiche
              automatiquement.{" "}
              <Link href="/admin/arena/guests" className="text-amber-200 underline">
                Voir les invités
              </Link>
            </AdminHint>
          </div>

          <div className="admin-field">
            <label htmlFor="theme">Thème de l’émission</label>
            <input
              id="theme"
              name="theme"
              required
              list="arena-show-domains"
              defaultValue={domain}
              placeholder="Ex. Musique, humour, cinéma"
            />
            <datalist id="arena-show-domains">
              {domains.map((item) => (
                <option key={item.id} value={item.name} />
              ))}
              {guests
                .map((guest) => guest.profession)
                .filter(Boolean)
                .filter((value, index, all) => all.indexOf(value) === index)
                .map((value) => (
                  <option key={value} value={value} />
                ))}
            </datalist>
            <AdminHint>Le thème s’affiche sous le nom, sur la fiche de l’émission.</AdminHint>
          </div>

          <div className="admin-field">
            <label htmlFor="airDate">Date de diffusion</label>
            <input
              id="airDate"
              name="airDate"
              type="date"
              required
              max={today}
              defaultValue={show?.airDate ? show.airDate.toISOString().slice(0, 10) : ""}
            />
            <AdminHint>Le jour du passage de l’invité. Le public peut chercher par date.</AdminHint>
          </div>

          <div className="admin-field md:col-span-2">
            <label htmlFor="description">Courte synthèse</label>
            <textarea
              id="description"
              name="description"
              required
              rows={4}
              maxLength={SHOW_SUMMARY_MAX}
              defaultValue={show?.description || ""}
              placeholder="En quelques phrases : le parcours de l’invité, les sujets abordés, le moment fort…"
            />
            <AdminHint>Deux à cinq phrases suffisent.</AdminHint>
          </div>

          <div className="admin-card md:col-span-2 space-y-4 border-amber-400/25 bg-amber-400/5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
                Les 4 images de l’émission
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#c5ccd8]">
                L’affiche officielle et {SHOW_PHOTO_COUNT} photos du déroulement, toutes différentes.
                Elles sont obligatoires pour publier.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <MediaField
                name="poster"
                label="1. Affiche officielle"
                defaultValue={show?.poster || ""}
                kind="image"
                folder="media"
                className="admin-field"
                required
                hint="Elle illustre l’émission dans la liste."
              />
              {Array.from({ length: SHOW_PHOTO_COUNT }, (_, index) => (
                <MediaField
                  key={index}
                  name={`photo${index + 1}`}
                  label={`${index + 2}. Photo du déroulement`}
                  defaultValue={photos[index] || ""}
                  kind="image"
                  folder="media"
                  className="admin-field"
                  required
                  hint="Une photo prise pendant l’émission."
                />
              ))}
            </div>
          </div>

          <div className="admin-card md:col-span-2 space-y-4 border-amber-400/25 bg-amber-400/5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
                Vidéo de l’émission
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#c5ccd8]">
                Téléversez directement la vidéo, puis sa miniature. Un pourcentage s’affiche pendant
                l’envoi : la page ne se bloque plus. Les deux apparaissent sur la page publique
                Émissions.
              </p>
            </div>
            <MediaField
              name="videoUrl"
              label="Vidéo de l’émission"
              defaultValue={show?.videoUrl || ""}
              kind="video"
              folder="media"
              dropzone
              required
              hint="Fichier MP4 / WebM, ou lien YouTube / Facebook / Instagram / TikTok."
              persist={show?.id ? { target: "arenaShow", id: show.id, field: "videoUrl" } : undefined}
            />
            <MediaField
              name="videoThumbnail"
              label="Miniature"
              defaultValue={show?.videoThumbnail || ""}
              kind="image"
              folder="media"
              dropzone
              hint="Image avant lecture. Laissez vide pour un lien YouTube : la sienne est reprise."
              persist={
                show?.id ? { target: "arenaShow", id: show.id, field: "videoThumbnail" } : undefined
              }
            />
          </div>
        </div>

        {!state.ok && state.message ? (
          <p className="text-sm text-red-300" role="alert">{state.message}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-3">
          <SubmitButton busy={pending}>{show ? "Mettre à jour" : "Publier l’émission"}</SubmitButton>
          {show ? (
            <Link href="/admin/arena/emissions" className="admin-btn admin-btn-ghost">
              Toutes les émissions
            </Link>
          ) : null}
        </div>
      </form>
      {show?.id ? <ArenaAdditionalVideos showId={show.id} videos={extraVideos} /> : null}
      {show?.id ? (
        <div className="admin-card flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#9aa3b5]">
            {show.status === "ARCHIVED"
              ? "Cette émission est déjà aux archives. Supprimer la retire définitivement du site public."
              : "Supprimer l’envoie aux archives. Le public la verra encore là-bas, jusqu’à un retrait définitif."}
          </p>
          {show.status === "ARCHIVED" ? (
            <AdminConfirmForm
              action={deleteArenaShow}
              label="Supprimer"
              title="Retirer définitivement des archives ?"
              description="Le public ne verra plus cet épisode dans les archives. Cette action est irréversible."
              confirmLabel="Oui, retirer"
            >
              <input type="hidden" name="id" value={show.id} />
              <input type="hidden" name="next" value="/admin/arena/archives" />
            </AdminConfirmForm>
          ) : (
            <AdminConfirmForm
              action={archiveArenaShow}
              label="Supprimer"
              title="Envoyer aux archives ?"
              description="L’émission quitte l’accueil et Arena. Elle reste visible dans Archives jusqu’à ce que vous la retiriez."
              confirmLabel="Oui, archiver"
            >
              <input type="hidden" name="id" value={show.id} />
              <input type="hidden" name="next" value="/admin/arena/archives" />
            </AdminConfirmForm>
          )}
        </div>
      ) : null}
    </div>
  );
}
