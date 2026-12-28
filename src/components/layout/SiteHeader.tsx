"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, LogIn, Menu, Search, X } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { UserAccountMenu } from "@/components/layout/UserAccountMenu";
import { useIsClient } from "@/lib/use-is-client";
import { SITE_ARENA, SITE_NAV_HEADER, SITE_NAV_MOBILE, SITE_SEARCH } from "@/lib/site-structure";
import { cn } from "@/lib/utils";

type HeaderUser = { name: string | null; role: string } | null;

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/publications" && pathname.startsWith("/chroniques")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({
  user = null,
  phone = "",
}: {
  user?: HeaderUser;
  phone?: string;
} = {}) {
  const pathname = usePathname();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const mounted = useIsClient();
  const menuId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const open = openForPath === pathname;
  const setOpen = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof value === "function" ? value(openForPath === pathname) : value;
      setOpenForPath(next ? pathname : null);
    },
    [openForPath, pathname]
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    const opener = openerRef.current;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenForPath(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);

  const mobileMenu =
    mounted &&
    createPortal(
      <div
        id={menuId}
        className={cn("mobile-menu lg:!hidden", open && "is-open")}
        role="dialog"
        aria-modal="true"
        aria-label="Menu de navigation"
        aria-hidden={!open}
      >
        <div className="flex h-[4.25rem] shrink-0 items-center justify-between px-4 sm:px-6">
          <BrandLogo size="sm" />
          <button
            ref={closeRef}
            type="button"
            className="site-icon-btn"
            onClick={close}
            aria-label="Fermer le menu"
          >
            <X className="h-6 w-6" aria-hidden />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-8 sm:px-6">
          <nav aria-label="Menu mobile">
            <ul>
              {SITE_NAV_MOBILE.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={close}
                    aria-current={isActivePath(pathname, link.href) ? "page" : undefined}
                    className={cn(
                      "mobile-menu__link",
                      link.href === SITE_ARENA.href && "mobile-menu__link--arena",
                      isActivePath(pathname, link.href) && "is-active"
                    )}
                  >
                    {link.label}
                    <ArrowUpRight className="h-5 w-5 opacity-50" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={SITE_SEARCH.href} onClick={close} className="chip gap-2">
              <Search className="h-4 w-4" aria-hidden />
              {SITE_SEARCH.label}
            </Link>
            {!user ? (
              <Link href="/connexion" onClick={close} className="chip gap-2">
                <LogIn className="h-4 w-4" aria-hidden />
                Connexion
              </Link>
            ) : null}
            <ThemeToggle labelled />
          </div>

          {user ? (
            <div className="mt-6">
              <UserAccountMenu user={user} variant="mobile" onNavigate={close} />
            </div>
          ) : null}

          {phone ? (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="mt-8 inline-flex min-h-11 items-center text-lg font-bold">
              {phone}
            </a>
          ) : null}
        </div>
      </div>,
      document.body
    );

  return (
    <>
      <header className={cn("site-header fixed inset-x-0 top-0 z-[100]", scrolled && "is-raised")}>
        <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-5">
            <BrandLogo size="sm" priority />
            <nav className="hidden items-center lg:flex" aria-label="Navigation principale">
              {SITE_NAV_HEADER.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActivePath(pathname, link.href) ? "page" : undefined}
                  className={cn(
                    "site-nav-link",
                    link.href === SITE_ARENA.href && "site-nav-link--arena",
                    isActivePath(pathname, link.href) && "is-active"
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1">
            <Link href={SITE_SEARCH.href} className="site-icon-btn" aria-label="Rechercher">
              <Search className="h-5 w-5" aria-hidden />
            </Link>
            <ThemeToggle className="!hidden lg:!inline-grid" />
            <div className="hidden lg:block">
              {user ? (
                <UserAccountMenu user={user} />
              ) : (
                <Link href="/connexion" className="site-nav-link">
                  Connexion
                </Link>
              )}
            </div>
            <Link href="/contact" className="site-cta ml-1">
              Collaborer
            </Link>
            <button
              ref={openerRef}
              type="button"
              className="site-icon-btn lg:!hidden"
              aria-expanded={open}
              aria-controls={menuId}
              aria-label="Ouvrir le menu"
              onClick={() => setOpen(true)}
            >
              <Menu className="h-6 w-6" aria-hidden />
            </button>
          </div>
        </div>
      </header>
      {mobileMenu}
    </>
  );
}
