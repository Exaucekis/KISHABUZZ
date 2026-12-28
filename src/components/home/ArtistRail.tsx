"use client";

import { Heart, MessageCircle, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendSpotlightArtistMessage } from "@/actions/spotlight-messages";
import { toggleSpotlightArtistLike } from "@/actions/spotlight-likes";
import { PublicImage } from "@/components/media/PublicImage";
import { ShareButtons } from "@/components/content/ShareButtons";
import type { SpotlightArtistCard } from "@/lib/spotlight-artists";

export type ArtistCard = SpotlightArtistCard;

function artistKey(artist: ArtistCard, index: number) {
  return artist.id || `${artist.name}-${index}`;
}

function ArtistSlide({
  artist,
  liked,
  likes,
  onToggleLike,
  onMessage,
  liking,
}: {
  artist: ArtistCard;
  liked: boolean;
  likes: number;
  onToggleLike: () => void;
  onMessage: () => void;
  liking: boolean;
}) {
  return (
    <article className="artist-card">
      <div className="artist-card-media relative">
        <PublicImage
          src={artist.image}
          alt={artist.name}
          fill
          sizes="(max-width: 768px) 76vw, 26rem"
          className="object-cover"
        />
      </div>
      <div className="artist-card-meta">
        <p className="artist-card-name">{artist.name}</p>
        <p className="artist-card-role">{artist.role}</p>
      </div>
      <div className="artist-card-actions">
        <button type="button" className="artist-message-button" onClick={onMessage} aria-label={`Commenter ${artist.name}`} title="Commenter">
            <MessageCircle size={17} />
          </button>
        <button
            type="button"
            className={`artist-like-button ${liked ? "is-liked" : ""}`}
            onClick={onToggleLike}
            disabled={liking}
            aria-label={`${likes} J’aime · ${liked ? `retirer votre like pour ${artist.name}` : `aimer ${artist.name}`}`}
            aria-pressed={liked}
          >
            <Heart size={18} fill={liked ? "currentColor" : "none"} />
            <span>{likes}</span>
          </button>
        <ShareButtons
            title={`${artist.name} · ${artist.role} | KISHA BUZZ`}
            path={`/?spotlight=${encodeURIComponent(artist.slug)}#artistes-a-la-une`}
            compact
            compactLabel={`Partager ${artist.name}`}
            iconOnly
            className="artist-share-button"
          />
      </div>
    </article>
  );
}

export function ArtistRail({ artists, signedIn }: { artists: ArtistCard[]; signedIn: boolean }) {
  const [artistEngagement, setArtistEngagement] = useState(() =>
    Object.fromEntries(artists.map((artist, index) => [artistKey(artist, index), { liked: artist.liked, likes: artist.likes }]))
  );
  const [activeArtist, setActiveArtist] = useState<ArtistCard | null>(null);
  const [likeMessage, setLikeMessage] = useState("");
  const [isLiking, startLikeTransition] = useTransition();
  const router = useRouter();

  if (!artists.length) return null;

  function toggleLike(artist: ArtistCard, index: number) {
    if (!artist.id) return;
    const key = artistKey(artist, index);
    setLikeMessage("");
    startLikeTransition(async () => {
      const result = await toggleSpotlightArtistLike(artist.id!);
      if (!result.ok) {
        setLikeMessage(result.message);
        return;
      }
      setArtistEngagement((current) => ({
        ...current,
        [key]: { liked: result.liked, likes: result.count },
      }));
    });
  }

  function openMessage(artist: ArtistCard) {
    if (!signedIn) {
      router.push("/connexion?callbackUrl=/");
      return;
    }
    setActiveArtist(artist);
  }

  return (
    <section id="artistes-a-la-une" className="scroll-mt-20 py-14 md:py-24" aria-labelledby="artistes-titre">
      <div className="mx-auto mb-7 flex max-w-7xl items-end justify-between gap-4 px-4 md:mb-10 md:px-6">
        <h2 id="artistes-titre" className="font-display text-3xl leading-[1.08] md:text-5xl">
          Artistes à la une
        </h2>
        <ShareButtons
          title="Artistes à la une | KISHA BUZZ"
          path="/#artistes-a-la-une"
          compact
          compactLabel="Partager"
        />
      </div>

      <div className="artist-row">
            {artists.map((artist, i) => (
              <ArtistSlide
                key={artistKey(artist, i)}
                artist={artist}
                liked={artistEngagement[artistKey(artist, i)]?.liked || false}
                likes={artistEngagement[artistKey(artist, i)]?.likes || 0}
                onToggleLike={() => toggleLike(artist, i)}
                onMessage={() => openMessage(artist)}
                liking={isLiking}
              />
            ))}
      </div>

      {likeMessage ? <p className="mx-auto mt-4 max-w-7xl px-4 font-semibold text-ember-text md:px-6" role="status">{likeMessage}</p> : null}

      {activeArtist?.id ? (
        <div className="spotlight-message-modal" role="dialog" aria-modal="true" aria-labelledby="spotlight-message-title">
          <button type="button" className="spotlight-message-modal__backdrop" aria-label="Fermer" onClick={() => setActiveArtist(null)} />
          <div className="spotlight-message-modal__panel">
            <button type="button" className="spotlight-message-modal__close" aria-label="Fermer" onClick={() => setActiveArtist(null)}>
              <X size={18} />
            </button>
            <div className="spotlight-message-modal__artist">
              <span className="spotlight-message-modal__portrait relative">
                <PublicImage src={activeArtist.image} alt="" fill sizes="56px" className="object-cover" />
              </span>
              <div>
                <p>Commentaire privé</p>
                <h3 id="spotlight-message-title">{activeArtist.name}</h3>
              </div>
            </div>
            <p className="spotlight-message-modal__intro">Envoyez votre commentaire à l’équipe KISHA BUZZ. Il ne sera pas affiché publiquement.</p>
            <form action={sendSpotlightArtistMessage} className="spotlight-message-modal__form">
              <input type="hidden" name="artistId" value={activeArtist.id} />
              <label htmlFor="spotlight-private-message">Votre commentaire</label>
              <textarea id="spotlight-private-message" name="body" required minLength={2} maxLength={1000} placeholder="Écrivez votre commentaire…" rows={4} />
              <button type="submit"><Send size={16} /> Envoyer le commentaire</button>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
