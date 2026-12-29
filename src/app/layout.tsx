import type { Metadata } from "next";
import { Syne, Inter } from "next/font/google";
import { getSettings } from "@/lib/data";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const syne = Syne({
  variable: "--nf-syne",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
  preload: true,
});

const inter = Inter({
  variable: "--nf-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: true,
});





export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.kisha-buzz.com"),
    title: {
      default: settings.metaTitle || settings.siteTitle,
      template: `%s · ${settings.siteTitle}`,
    },
    description: settings.metaDescription,
    icons: {
      icon: "/brand/kisha-buzz-icon.png",
      apple: "/brand/kisha-buzz-icon.png",
    },
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: settings.siteTitle,
      title: settings.metaTitle || settings.siteTitle,
      description: settings.metaDescription,
      images: [{ url: "/brand/kisha-buzz-logo.png", width: 512, height: 512, alt: "KISHA BUZZ" }],
    },
    twitter: {
      card: "summary",
      title: settings.metaTitle || settings.siteTitle,
      description: settings.metaDescription,
      images: ["/brand/kisha-buzz-logo.png"],
    },
    robots: { index: true, follow: true },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${syne.variable} ${inter.variable} dark h-full antialiased`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-ink text-paper">{children}</body>
    </html>
  );
}
