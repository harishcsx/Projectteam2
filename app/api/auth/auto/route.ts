import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { COOKIE_NAME, cookieOptions, signToken, skipLoginEnabled } from "@/lib/auth/jwt";

export const dynamic = "force-dynamic";

const DEMO_EMAIL = "student@demo.com";

function page(title: string, body: string, status: number) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="background:#0F172A;color:#E2E8F0;font-family:system-ui,sans-serif;padding:48px;max-width:720px;margin:auto">
<h1 style="color:#F59E0B">${title}</h1>${body}</body></html>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

/** Skip-login mode: signs the visitor in as the demo student and redirects to the dashboard. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const nextParam = url.searchParams.get("next") ?? "/app";
  const next = nextParam.startsWith("/app") ? nextParam : "/app";
  if (!skipLoginEnabled()) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, req.url));

  let user;
  try {
    user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  } catch (e) {
    console.error("[auto-login] database error", e);
    return page(
      "Can't reach the database",
      `<p>Check <code>DATABASE_URL</code> and <code>DIRECT_URL</code> in <code>.env</code>, then run:</p>
<pre style="background:#1E293B;padding:12px;border-radius:8px">npx prisma migrate dev
npx prisma db seed</pre><p>and restart <code>npm run dev</code>.</p>`,
      503,
    );
  }
  if (!user) {
    return page(
      "Demo data not loaded yet",
      `<p>The database is reachable but empty. Run:</p>
<pre style="background:#1E293B;padding:12px;border-radius:8px">npx prisma db seed</pre><p>then reload this page.</p>`,
      503,
    );
  }

  const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  const res = NextResponse.redirect(new URL(next, req.url));
  res.cookies.set(COOKIE_NAME, token, cookieOptions(req));
  return res;
}
