import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import { canAccessAdmin, canManageUsers } from "@/lib/roles";

// `middleware.ts` (Edge) et non `proxy.ts` (Node) : OpenNext ne gère le second qu'à titre expérimental.
const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const { pathname } = request.nextUrl;
  const role = typeof request.auth?.user?.role === "string" ? request.auth.user.role : null;

  // La page de demande explique la démarche avant la connexion.
  if (pathname.startsWith("/organisateur") && pathname !== "/organisateur/demande") {
    if (!request.auth?.user) {
      const loginUrl = new URL("/connexion", request.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/scan")) {
    if (!request.auth?.user) {
      const loginUrl = new URL("/connexion", request.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/compte")) {
    if (!request.auth?.user) {
      const loginUrl = new URL("/connexion", request.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) {
    if (!request.auth?.user) {
      const loginUrl = new URL("/connexion", request.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (!canAccessAdmin(role)) {
      return NextResponse.redirect(new URL("/compte", request.nextUrl.origin));
    }
    if (pathname.startsWith("/admin/users") && !canManageUsers(role)) {
      return NextResponse.redirect(new URL("/admin", request.nextUrl.origin));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/compte",
    "/compte/:path*",
    "/scan",
    "/scan/:path*",
    "/organisateur",
    "/organisateur/:path*",
  ],
};
