import type { Prisma } from "@prisma/client";
import { SHOW_PHOTO_COUNT, showPhotoIssue, showPhotos } from "@/lib/arena-show";
import { prisma } from "@/lib/prisma";

/**
 * Enregistre les photos du déroulement, dans l'ordre du formulaire. La catégorie EMISSIONS les
 * garde à l'écart des visuels d'archives, que snapshotArenaMedia détache de leur émission.
 */
export async function saveShowPhotos(
  tx: Prisma.TransactionClient,
  show: { id: string; title: string; poster: string },
  urls: string[]
) {
  const media = await tx.mediaAsset.findMany({
    where: { arenaShowId: show.id, kind: "IMAGE" },
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, url: true },
  });
  // Une ligne qui répète l'affiche ou une autre photo n'est pas affichée : on la réutilise en dernier.
  const visible = showPhotos(show.poster, media);
  const rows = [...visible, ...media.filter((row) => !visible.includes(row))];
  const start = Date.now();
  for (let index = 0; index < SHOW_PHOTO_COUNT; index++) {
    const data = {
      title: `${show.title} · photo ${index + 1}`,
      alt: `${show.title}, photo ${index + 1} de l’émission`,
      url: urls[index],
      thumbnail: urls[index],
      kind: "IMAGE",
      category: "EMISSIONS",
      visible: true,
      arenaShowId: show.id,
      // L'ordre d'affichage suit createdAt.
      createdAt: new Date(start + index),
    };
    if (rows[index]) await tx.mediaAsset.update({ where: { id: rows[index].id }, data });
    else await tx.mediaAsset.create({ data });
  }
}

/** Ce qui manque à une émission pour être publiée, ou une chaîne vide. */
export async function findShowPhotoIssue(showId: string) {
  const show = await prisma.arenaShow.findUnique({
    where: { id: showId },
    select: { poster: true, media: { where: { kind: "IMAGE", visible: true }, select: { url: true } } },
  });
  if (!show) return "";
  return showPhotoIssue(show.poster, show.media.map((item) => item.url));
}
