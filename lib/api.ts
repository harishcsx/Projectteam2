/** Route-handler helpers: consistent { data, error } JSON, zod validation, auth guard. */
import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import type { AppRole } from "@/lib/auth/jwt";

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json({ data, error: null }, init);
export const fail = (error: string, status = 400, details?: unknown) => NextResponse.json({ data: null, error, details }, { status });

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function parseBody<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  return schema.parse(body);
}

type Handler<C> = (req: Request, ctx: C & { user: CurrentUser }) => Promise<Response>;

/** Wraps a handler with auth (+ optional role check) and uniform error handling. */
export function withAuth<C extends { params?: Record<string, string> }>(handler: Handler<C>, roles?: AppRole[]) {
  return async (req: Request, ctx: C) => {
    try {
      const user = await getCurrentUser();
      if (!user) return fail("Not signed in", 401);
      if (roles && !roles.includes(user.role)) return fail("Forbidden", 403);
      return await handler(req, { ...ctx, user });
    } catch (e) {
      return handleError(e);
    }
  };
}

export function handleError(e: unknown) {
  if (e instanceof ZodError) return fail("Validation failed", 422, e.flatten());
  if (e instanceof HttpError) return fail(e.message, e.status);
  console.error(e);
  return fail("Something went wrong", 500);
}
