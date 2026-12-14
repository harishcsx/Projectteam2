import { ok } from "@/lib/api";
import { COOKIE_NAME, cookieOptions } from "@/lib/auth/jwt";

export async function POST(req: Request) {
  const res = ok({ loggedOut: true });
  res.cookies.set(COOKIE_NAME, "", { ...cookieOptions(req), maxAge: 0 });
  return res;
}
