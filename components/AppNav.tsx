"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BarChart3, BookOpenText, Gauge, GitFork, LogOut, Menu, Route, ShieldCheck, Trophy, UserRoundPen, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";

type Role = "STUDENT" | "MENTOR" | "ADMIN";
const items: { href: string; label: string; icon: typeof Gauge; roles?: Role[] }[] = [
  { href: "/app", label: "Cockpit", icon: Gauge },
  { href: "/app/onboarding", label: "My profile", icon: UserRoundPen },
  { href: "/app/tree", label: "Skill tree", icon: GitFork },
  { href: "/app/path", label: "Learning path", icon: Route },
  { href: "/app/progress", label: "Progress", icon: Trophy },
  { href: "/app/mentor", label: "Mentor view", icon: Users, roles: ["MENTOR", "ADMIN"] },
  { href: "/app/admin/batch", label: "Batch eval", icon: BarChart3, roles: ["ADMIN"] },
  { href: "/app/about-data", label: "About the data", icon: BookOpenText },
];

export function AppNav({ user }: { user: { name: string; email: string; role: Role; avatarUrl: string | null } }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  const nav = (
    <nav className="flex h-full flex-col gap-1 p-4">
      <div className="mb-6 px-2">
        <Logo href="/app" />
      </div>
      {items
        .filter((i) => !i.roles || i.roles.includes(user.role))
        .map((i) => {
          const active = i.href === "/app" ? path === "/app" : path.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100",
                active && "bg-teal/10 text-teal-soft",
              )}
            >
              <i.icon className="h-4 w-4" />
              {i.label}
            </Link>
          );
        })}
      <div className="mt-auto rounded-xl border border-white/5 bg-ink/50 p-3">
        <div className="flex items-center gap-3">
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="grid h-9 w-9 place-items-center rounded-full bg-teal/20 font-display text-sm text-teal-soft">{user.name.slice(0, 1)}</div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              {user.role !== "STUDENT" && <ShieldCheck className="h-3 w-3" />}
              {user.role.toLowerCase()}
            </p>
          </div>
        </div>
        <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200">
          <LogOut className="h-3.5 w-3.5" /> Log out
        </button>
      </div>
    </nav>
  );
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-white/5 bg-surface/40 md:block">{nav}</aside>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-white/5 bg-ink/90 px-4 backdrop-blur md:hidden">
        <Logo href="/app" />
        <button onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
      </div>
      {open && <div className="fixed inset-0 top-14 z-30 bg-surface md:hidden">{nav}</div>}
    </>
  );
}
