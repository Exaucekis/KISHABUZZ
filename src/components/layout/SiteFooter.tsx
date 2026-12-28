import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { NewsletterForm } from "@/components/newsletter/NewsletterForm";
import { getSettings } from "@/lib/data";
import { SITE_NAV_MOBILE } from "@/lib/site-structure";

export async function SiteFooter() {
  const settings = await getSettings();
  const socials = [
    { label: "Facebook", href: settings.socialFacebook },
    { label: "Instagram", href: settings.socialInstagram },
    { label: "YouTube", href: settings.socialYoutube },
    { label: "X", href: settings.socialX },
    { label: "TikTok", href: settings.socialTiktok },
  ].filter((s) => s.href);

  return (
    <footer className="border-t border-line bg-ink-2 text-paper-muted">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-14 md:px-6 md:pt-20">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.4fr]">
          <div>
            <BrandLogo size="lg" />
            <p className="mt-5 max-w-sm leading-relaxed">
              {settings.aboutShort || settings.tagline || "La révolution culturelle et marketing."}
            </p>
            <div className="mt-6 grid justify-items-start">
              {settings.phone ? (
                <a
                  href={`tel:${settings.phone.replace(/\s/g, "")}`}
                  className="inline-flex min-h-11 items-center text-lg font-bold text-paper hover:text-ember-text"
                >
                  {settings.phone}
                </a>
              ) : null}
              {settings.email ? (
                <a
                  href={`mailto:${settings.email}`}
                  className="inline-flex min-h-11 items-center text-paper hover:text-ember-text"
                >
                  {settings.email}
                </a>
              ) : null}
            </div>
          </div>

          <nav aria-label="Navigation secondaire">
            <p className="font-bold text-paper">Explorer</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-6">
              {SITE_NAV_MOBILE.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center transition hover:text-paper"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-2 lg:col-span-1">
            <p className="font-bold text-paper">Newsletter KISHA BUZZ</p>
            <div className="mt-4">
              <NewsletterForm source="footer" compact allowWhatsApp />
            </div>
            {socials.length ? (
              <ul className="mt-6 flex flex-wrap gap-x-5">
                {socials.map((s) => (
                  <li key={s.label}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-semibold text-paper hover:text-ember-text"
                    >
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-sm md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {settings.siteTitle}. Tous droits réservés.
          </p>
          <div className="flex flex-wrap gap-x-6">
            <Link href="/politique-de-confidentialite" className="inline-flex min-h-11 items-center hover:text-paper">
              Politique de confidentialité
            </Link>
            <Link href="/mentions-legales" className="inline-flex min-h-11 items-center hover:text-paper">
              Mentions légales
            </Link>
            <Link href="/conditions-d-utilisation" className="inline-flex min-h-11 items-center hover:text-paper">
              Conditions d&apos;utilisation
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
