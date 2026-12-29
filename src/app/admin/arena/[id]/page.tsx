import { notFound } from "next/navigation";
import { ArenaShowForm } from "@/components/admin/ArenaShowForm";
import { ArenaAdminNav } from "@/components/admin/ArenaAdminNav";
import { AdminPageIntro } from "@/components/admin/AdminHint";
import { SHOW_PHOTO_COUNT, showPhotoIssue, showPhotos } from "@/lib/arena-show";
import { calendarDayKey } from "@/lib/event-schedule";
import { prisma } from "@/lib/prisma";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ incomplet?: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const show = await prisma.arenaShow.findUnique({ where: { id } });
  return { title: show ? `Éditer · ${show.title}` : "Émission" };
}

export default async function EditArenaShowPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { incomplet } = await searchParams;
  const [show, guests, domains] = await Promise.all([
    prisma.arenaShow.findUnique({
      where: { id },
      include: { guests: true, media: { orderBy: { createdAt: "desc" } } },
    }),
    prisma.arenaGuest.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, profession: true },
    }),
    prisma.domain.findMany({
      where: { visible: true },
      orderBy: { order: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  if (!show) notFound();
  const photos = showPhotos(show.poster, [...show.media].reverse()).map((photo) => photo.url);
  const issue = incomplet ? showPhotoIssue(show.poster, photos) : "";

  return (
    <div>
      <AdminPageIntro
        title={`Éditer · ${show.title}`}
        hint="Invité, date, synthèse, affiche, trois photos et vidéo. Le prochain invité se gère dans son onglet."
      />
      <ArenaAdminNav current="/admin/arena/emissions" />
      {issue ? (
        <p className="admin-card mb-4 text-sm text-amber-200" role="alert">
          Cette émission ne peut pas encore passer en première. {issue}
        </p>
      ) : null}
      <ArenaShowForm
        today={calendarDayKey(new Date())}
        photos={photos.slice(0, SHOW_PHOTO_COUNT)}
        show={show}
        guests={guests}
        domains={domains}
        extraVideos={show.media.filter((media) => media.kind === "VIDEO" && media.url !== show.videoUrl)}
      />
    </div>
  );
}
