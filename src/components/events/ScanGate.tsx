"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Search, X, XCircle } from "lucide-react";
import type { LiveState, ScanMatch, ScanOutcome } from "@/lib/ticket-scan-core";
import { scanResultLabel } from "@/lib/ticket-scan-core";

type EventOption = { id: string; title: string; date: string };

const LIVE_EVERY_MS = 10_000;
/** Un QR resté devant la caméra n'est pas envoyé une deuxième fois. */
const SAME_CODE_MS = 4_000;

const failed = (message: string): ScanOutcome => ({
  result: "INVALID",
  message,
  person: null,
  time: "",
  presence: null,
});

async function post(url: string, body: Record<string, string>): Promise<ScanOutcome> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 401) return failed("Votre session a expiré. Reconnectez-vous.");
    if (!response.ok) return failed("Le site n’a pas répondu : l’entrée n’est pas enregistrée. Réessayez.");
    return (await response.json()) as ScanOutcome;
  } catch {
    return failed("Pas de connexion : l’entrée n’est pas enregistrée. Réessayez.");
  }
}

export function ScanGate({
  events,
  initialEventId,
  initialLive,
}: {
  events: EventOption[];
  initialEventId: string;
  initialLive: LiveState;
}) {
  const [eventId, setEventId] = useState(initialEventId);
  const [live, setLive] = useState<LiveState | null>(initialLive);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [camError, setCamError] = useState("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ScanMatch[] | null>(null);
  const busyRef = useRef(false);
  const seenRef = useRef({ code: "", at: 0 });

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/scan/live?eventId=${encodeURIComponent(eventId)}`);
      if (response.ok) setLive((await response.json()) as LiveState);
    } catch {
      // Le compteur reprendra au prochain passage.
    }
  }, [eventId]);

  const search = useCallback(
    async (text: string) => {
      const response = await fetch(
        `/api/scan/search?eventId=${encodeURIComponent(eventId)}&q=${encodeURIComponent(text)}`
      ).catch(() => null);
      return response?.ok ? ((await response.json()) as { matches: ScanMatch[] }).matches : null;
    },
    [eventId]
  );

  const enter = useCallback(
    async (send: () => Promise<ScanOutcome>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      const next = await send();
      setOutcome(next);
      navigator.vibrate?.(next.result === "OK" ? 80 : [160, 80, 160]);
      busyRef.current = false;
      setBusy(false);
      if (next.presence) void refresh();
      else seenRef.current = { code: "", at: 0 };
    },
    [refresh]
  );

  const scan = useCallback(
    (payload: string) => {
      const code = payload.trim();
      const now = Date.now();
      const seen = seenRef.current;
      const same = seen.code === code && now - seen.at < SAME_CODE_MS;
      if (!code || (busyRef.current && !same)) return;
      seenRef.current = { code, at: now };
      if (!same) void enter(() => post("/api/scan/ticket", { payload: code, eventId }));
    },
    [enter, eventId]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, LIVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (query.trim().length < 2) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const found = await search(query);
      if (!stale && found) setMatches(found);
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [query, search]);

  useEffect(() => {
    let scanner: { stop: () => Promise<void>; clear: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const instance = new Html5Qrcode("scan-reader");
        await instance.start(
          { facingMode: "environment" },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          (decoded) => scan(decoded),
          () => undefined
        );
        if (cancelled) await instance.stop().then(() => instance.clear());
        else {
          scanner = instance;
          setCamError("");
        }
      } catch {
        if (!cancelled) setCamError("Caméra indisponible. Cherchez la personne par son nom, ou tapez le code du billet.");
      }
    })();
    return () => {
      cancelled = true;
      scanner
        ?.stop()
        .then(() => scanner?.clear())
        .catch(() => undefined);
    };
  }, [scan]);

  const typesCode = /^KB-/i.test(query.trim());
  const shown = query.trim().length >= 2 && !typesCode ? matches : null;
  const ok = outcome?.result === "OK";
  const percent = live?.presence.expected
    ? Math.min(100, Math.round((live.presence.present / live.presence.expected) * 100))
    : 0;

  return (
    <div className="space-y-8 pb-56">
      {events.length > 1 ? (
        <div>
          <label htmlFor="scan-event">Événement</label>
          <select
            id="scan-event"
            value={eventId}
            onChange={(event) => {
              setEventId(event.target.value);
              setLive(null);
              setOutcome(null);
              setQuery("");
              setMatches(null);
            }}
          >
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title} · {event.date}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="font-semibold">{events[0]?.title}</p>
      )}

      <div>
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-semibold text-paper-muted">Présents</span>
          <span className="font-display text-4xl tabular-nums">
            {live ? live.presence.present : "–"}
            <span className="text-2xl text-paper-muted"> / {live ? live.presence.expected : "–"}</span>
          </span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-3" aria-hidden>
          <div className="h-full bg-ember" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div>
        <div id="scan-reader" className="overflow-hidden rounded-lg bg-black" />
        <p className={`mt-2 text-sm ${camError ? "text-danger" : "text-paper-muted"}`}>
          {camError || "Cadrez le QR du billet."}
        </p>
      </div>

      <div>
        <label htmlFor="scan-search">Sans billet : cherchez le nom, ou tapez le code</label>
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (typesCode) scan(query);
          }}
        >
          <input
            id="scan-search"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setMatches(null);
            }}
          />
          <button type="submit" className="admin-btn admin-btn-ghost" aria-label="Chercher">
            <Search className="h-5 w-5" aria-hidden />
          </button>
        </form>
        {shown ? (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {shown.map((match) => (
              <li key={match.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{match.person.name}</span>
                  <span className="block text-sm text-paper-muted">
                    {[match.person.origin, match.person.accessType, match.person.table].filter(Boolean).join(" · ")}
                  </span>
                  {match.enteredAt ? (
                    <span className="block text-sm font-semibold text-danger">Déjà entré à {match.enteredAt}</span>
                  ) : null}
                </span>
                {match.enteredAt ? null : (
                  <button
                    type="button"
                    disabled={busy}
                    className="admin-btn admin-btn-primary shrink-0 disabled:opacity-60"
                    onClick={() =>
                      void enter(() =>
                        match.kind === "guest"
                          ? post("/api/scan/guest", { guestId: match.id, eventId })
                          : post("/api/scan/ticket", { payload: match.person.code, eventId })
                      ).then(async () => {
                        const found = await search(query);
                        if (found) setMatches(found);
                      })
                    }
                  >
                    Faire entrer
                  </button>
                )}
              </li>
            ))}
            {!shown.length ? <li className="py-6 text-paper-muted">Personne à ce nom sur la liste.</li> : null}
          </ul>
        ) : null}
      </div>

      {live?.recent.length ? (
        <div>
          <h2 className="font-display text-xl">Derniers passages</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {live.recent.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-3 py-3">
                <span className="min-w-0 break-words">{entry.name}</span>
                <span className={`shrink-0 text-right text-sm ${entry.ok ? "text-paper-muted" : "text-danger"}`}>
                  {entry.ok ? "" : `${entry.label} · `}
                  {entry.time}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div aria-live="assertive">
        {outcome ? (
          <div
            className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-white ${
              ok ? "bg-emerald-700" : "bg-red-700"
            }`}
          >
            <div className="mx-auto flex max-w-lg items-start gap-4">
              {ok ? (
                <CheckCircle2 className="mt-1 h-8 w-8 shrink-0" aria-hidden />
              ) : (
                <XCircle className="mt-1 h-8 w-8 shrink-0" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {outcome.result === "ALREADY_USED" && outcome.time
                    ? `Déjà entré à ${outcome.time}`
                    : outcome.message || scanResultLabel(outcome.result)}
                  {ok && outcome.time ? ` · ${outcome.time}` : ""}
                </p>
                {outcome.person ? (
                  <>
                    <p className="mt-1 break-words font-display text-3xl leading-tight">{outcome.person.name}</p>
                    <p className="mt-1">
                      {[outcome.person.origin, outcome.person.accessType].filter(Boolean).join(" · ")}
                    </p>
                    {outcome.person.table ? (
                      <p className="mt-1 text-xl font-bold">{outcome.person.table}</p>
                    ) : null}
                    {outcome.person.note ? <p className="mt-1">{outcome.person.note}</p> : null}
                  </>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Fermer le résultat"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/25"
                onClick={() => setOutcome(null)}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
