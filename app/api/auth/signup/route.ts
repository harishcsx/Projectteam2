import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, handleError, ok, parseBody } from "@/lib/api";
import { hashPassword } from "@/lib/auth/password";
import { COOKIE_NAME, cookieOptions, signToken } from "@/lib/auth/jwt";

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  try {
    const b = await parseBody(req, Body);
    if (await prisma.user.findUnique({ where: { email: b.email } })) return fail("An account with this email already exists", 409);
    const user = await prisma.user.create({ data: { name: b.name, email: b.email, passwordHash: await hashPassword(b.password), role: "STUDENT" } });
    await prisma.streak.create({ data: { userId: user.id } });
    const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
    const res = ok({ id: user.id, name: user.name, email: user.email, role: user.role }, { status: 201 });
    res.cookies.set(COOKIE_NAME, token, cookieOptions(req));
    return res;
  } catch (e) {
    return handleError(e);
  }
}
