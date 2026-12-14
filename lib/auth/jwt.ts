/** HS256 JWT via jose (edge-compatible, used by middleware and route handlers). */
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_NAME = "ss_token";
export const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export type AppRole = "STUDENT" | "MENTOR" | "ADMIN";
export interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  role: AppRole;
}

const DEV_FALLBACK_SECRET = "skillscope-dev-only-secret-not-for-production";

function secret() {
  let s = process.env.JWT_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET is missing or too short (min 16 chars). Set it in .env");
    s = DEV_FALLBACK_SECRET; // development only, so a missing .env value doesn't break login
  }
  return new TextEncoder().encode(s);
}

/**
 * Skip-login mode: visitors are signed in automatically as the demo student.
 * On by default in development; set SKIP_LOGIN="false" to turn it off.
 * In production it is off unless SKIP_LOGIN="true".
 */
export function skipLoginEnabled(): boolean {
  const v = process.env.SKIP_LOGIN?.toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export async function signToken(p: TokenPayload): Promise<string> {
  return new SignJWT({ email: p.email, name: p.name, role: p.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}

export async function verifyToken(token: string | undefined): Promise<TokenPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return { sub: payload.sub as string, email: payload.email as string, name: payload.name as string, role: payload.role as AppRole };
  } catch {
    return null;
  }
}

/**
 * The cookie is `secure` whenever the request arrived over HTTPS (directly or
 * behind a proxy). Browsers drop secure cookies on plain http://localhost, so a
 * production build served locally over HTTP must not set the flag.
 */
export function cookieOptions(req: Request) {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? new URL(req.url).protocol.replace(":", "");
  return {
    httpOnly: true,
    secure: proto === "https",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE,
  };
}
