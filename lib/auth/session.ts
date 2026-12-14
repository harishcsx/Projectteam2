import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { COOKIE_NAME, verifyToken, type AppRole } from "./jwt";

export async function getSession() {
  return verifyToken(cookies().get(COOKIE_NAME)?.value);
}

export async function getCurrentUser() {
  const s = await getSession();
  if (!s) return null;
  return prisma.user.findUnique({
    where: { id: s.sub },
    select: { id: true, email: true, name: true, role: true, avatarUrl: true, xp: true, level: true, createdAt: true },
  });
}
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export const hasRole = (role: AppRole, allowed: AppRole[]) => allowed.includes(role);
