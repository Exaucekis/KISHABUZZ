import { createHash, randomInt, timingSafeEqual } from "node:crypto";

export const ORGANIZER_STATUSES = ["UNCONFIRMED", "PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
export type OrganizerStatus = (typeof ORGANIZER_STATUSES)[number];

export const CODE_MINUTES = 30;
export const CODE_RESEND_SECONDS = 60;
export const CODE_MAX_ATTEMPTS = 5;

export function newEmailCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Le code est lié au compte : la même valeur ne sert pas à quelqu'un d'autre. */
export function hashEmailCode(code: string, userId: string) {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

export type CodeCheck = "OK" | "WRONG" | "EXPIRED" | "TOO_MANY";

export function checkEmailCode(
  input: string,
  stored: { userId: string; codeHash: string; codeSentAt: Date | null; codeAttempts: number },
  now = new Date()
): CodeCheck {
  if (stored.codeAttempts >= CODE_MAX_ATTEMPTS) return "TOO_MANY";
  if (!stored.codeHash || !stored.codeSentAt) return "EXPIRED";
  if (now.getTime() - stored.codeSentAt.getTime() > CODE_MINUTES * 60_000) return "EXPIRED";
  const given = Buffer.from(hashEmailCode(input.replace(/\D/g, ""), stored.userId), "hex");
  const expected = Buffer.from(stored.codeHash, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected) ? "OK" : "WRONG";
}

/** Secondes à attendre avant un nouvel envoi, ou 0. */
export function codeResendWait(codeSentAt: Date | null, now = new Date()) {
  if (!codeSentAt) return 0;
  const elapsed = (now.getTime() - codeSentAt.getTime()) / 1000;
  return Math.max(0, Math.ceil(CODE_RESEND_SECONDS - elapsed));
}
