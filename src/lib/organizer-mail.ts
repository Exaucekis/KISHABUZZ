import { buildCampaignHtml, buildCampaignText } from "@/lib/mail-template";
import { isMailerConfigured, resolveMailFrom, sendMails } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

/** Message court à un organisateur. Rend `false` si l'envoi n'a pas abouti. */
export async function sendOrganizerMail(to: string, subject: string, body: string) {
  if (!isMailerConfigured()) {
    if (process.env.NODE_ENV === "development") console.info(`[mail local] ${subject}\n${body}`);
    return process.env.NODE_ENV === "development";
  }
  try {
    const settings = await prisma.siteSetting.findUnique({ where: { id: "main" } });
    const siteTitle = settings?.siteTitle || "KISHA BUZZ";
    const from = resolveMailFrom(settings?.email || "", siteTitle);
    const result = await sendMails(from, [
      {
        to,
        subject,
        html: buildCampaignHtml({ siteTitle, kind: "NOTICE", subject, body }),
        text: buildCampaignText(body),
      },
    ]);
    if (result.failed.length) console.error("[organisateur] e-mail", result.failed[0].error);
    return result.sent > 0;
  } catch (error) {
    console.error("[organisateur] e-mail", error instanceof Error ? error.message : error);
    return false;
  }
}
