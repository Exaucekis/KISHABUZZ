"use client";

import { useId, useState } from "react";

const MAX_BYTES = 4 * 1024 * 1024;

/** Affiche envoyée par un organisateur : une image de son appareil, sans accès à la bibliothèque du site. */
export function PosterField({ name, defaultValue = "" }: { name: string; defaultValue?: string }) {
  const [url, setUrl] = useState(defaultValue);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputId = useId();

  async function send(file: File | undefined) {
    if (!file) return;
    setMessage("");
    if (file.size > MAX_BYTES) {
      setMessage("Image trop lourde (4 Mo maximum).");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/organisateur/affiche", { method: "POST", body });
      const data = (await response.json().catch(() => ({}))) as { url?: string; message?: string };
      if (response.ok && data.url) setUrl(data.url);
      else setMessage(data.message || "L’image n’a pas pu être envoyée. Réessayez.");
    } catch {
      setMessage("Connexion interrompue. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-field md:col-span-2">
      <span className="admin-field-title">Affiche</span>
      <input type="hidden" name={name} value={url} />
      <div className="flex flex-wrap items-start gap-4">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Affiche de l’événement" className="max-h-48 rounded-md object-contain" />
        ) : null}
        <div>
          <label htmlFor={inputId} className="admin-btn admin-btn-ghost cursor-pointer">
            {busy ? "Envoi…" : url ? "Changer l’affiche" : "Choisir une image"}
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              void send(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <p className="admin-hint">JPG, PNG ou WebP, 4 Mo maximum.</p>
          {message ? (
            <p role="alert" className="mt-1 text-sm text-red-300">
              {message}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
