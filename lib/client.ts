"use client";
/** Tiny typed fetch helper for the { data, error } envelope. */
export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  let body: { data: T; error: string | null } | null = null;
  try {
    body = await res.json();
  } catch {
    /* empty */
  }
  if (!res.ok || !body || body.error) {
    if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth")) window.location.href = "/login";
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return body.data;
}
