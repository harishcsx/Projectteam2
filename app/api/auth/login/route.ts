import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, handleError, ok, parseBody } from "@/lib/api";
import { verifyPassword } from "@/lib/auth/password";
import { COOKIE_NAME, cookieOptions, signToken } from "@/lib/auth/jwt";

const Body = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const b = await parseBody(req, Body);
    const user = await prisma.user.findUnique({ where: { email: b.email } });
    if (!user || !(await verifyPassword(b.password, user.passwordHash))) return fail("Email or password is incorrect", 401);
    const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
    const res = ok({ id: user.id, name: user.name, email: user.email, role: user.role });
    res.cookies.set(COOKIE_NAME, token, cookieOptions(req));
    return res;
  } catch (e) {
    return handleError(e);
  }
}
