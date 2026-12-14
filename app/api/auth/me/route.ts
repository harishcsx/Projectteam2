import { fail, ok } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  return user ? ok(user) : fail("Not signed in", 401);
}
