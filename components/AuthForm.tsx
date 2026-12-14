"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Logo } from "@/components/Logo";

const DEMOS = [
  { label: "Student", email: "student@demo.com" },
  { label: "Mentor", email: "mentor@demo.com" },
  { label: "Admin", email: "admin@demo.com" },
];

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e?: React.FormEvent, override?: { email: string; password: string }) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = override ?? (mode === "login" ? { email: form.email, password: form.password } : form);
      const user = await api<{ role: string }>(`/api/auth/${mode}`, { json: body });
      const next = params.get("next");
      router.push(mode === "signup" ? "/app/onboarding" : next ?? (user.role === "ADMIN" ? "/app/admin/batch" : user.role === "MENTOR" ? "/app/mentor" : "/app"));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="grid-bg pointer-events-none fixed inset-0 opacity-40" />
      <Card className="relative w-full max-w-md">
        <CardHeader className="items-center text-center">
          <Logo />
          <CardTitle className="pt-4 text-2xl">{mode === "login" ? "Welcome back" : "Create your account"}</CardTitle>
          <CardDescription>{mode === "login" ? "Pick up where you left off." : "Two minutes to your first skill map."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input id="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Aarav Sharma" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@college.edu" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required minLength={mode === "signup" ? 8 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            {error && <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-coral-soft">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Log in" : "Sign up"}
            </Button>
          </form>
          {mode === "login" && (
            <div className="mt-6 border-t border-white/5 pt-4">
              <p className="mb-2 text-center text-xs text-slate-500">One-click demo accounts (password demo1234)</p>
              <div className="grid grid-cols-3 gap-2">
                {DEMOS.map((d) => (
                  <Button key={d.email} variant="secondary" size="sm" disabled={busy} onClick={() => submit(undefined, { email: d.email, password: "demo1234" })}>
                    {d.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <p className="mt-6 text-center text-sm text-slate-400">
            {mode === "login" ? (
              <>New here? <Link className="text-teal hover:underline" href="/signup">Create an account</Link></>
            ) : (
              <>Already have an account? <Link className="text-teal hover:underline" href="/login">Log in</Link></>
            )}
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
