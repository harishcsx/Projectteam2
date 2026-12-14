import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, skipLoginEnabled, verifyToken } from "@/lib/auth/jwt";

/** Protects /app/* and /api/* (except /api/auth/*). Role gates for mentor/admin areas. */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/auth/")) return NextResponse.next();
  const isApi = pathname.startsWith("/api/");
  // The landing page goes straight to the dashboard (via auto sign-in when needed).
  if (pathname === "/" && skipLoginEnabled()) return NextResponse.redirect(new URL("/app", req.url));
  const session = await verifyToken(req.cookies.get(COOKIE_NAME)?.value);

  if (!session) {
    // Skip-login mode: pages (not APIs) go through the auto sign-in route.
    if (!isApi && skipLoginEnabled()) {
      const url = new URL("/api/auth/auto", req.url);
      url.searchParams.set("next", pathname === "/" ? "/app" : pathname);
      return NextResponse.redirect(url);
    }
    if (isApi) return NextResponse.json({ data: null, error: "Not signed in" }, { status: 401 });
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  const forbidden =
    ((pathname.startsWith("/app/mentor") || pathname.startsWith("/api/mentor")) && session.role === "STUDENT") ||
    ((pathname.startsWith("/app/admin") || pathname.startsWith("/api/admin")) && session.role !== "ADMIN");
  if (forbidden) {
    if (isApi) return NextResponse.json({ data: null, error: "Forbidden" }, { status: 403 });
    return NextResponse.redirect(new URL("/app", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/", "/app/:path*", "/api/:path*"] };
