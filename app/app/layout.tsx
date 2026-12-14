import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AppNav } from "@/components/AppNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/Toaster";
import { Celebration } from "@/components/Celebration";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex min-h-screen">
        <AppNav user={{ name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl }} />
        <main className="min-w-0 flex-1 px-4 pb-16 pt-20 md:px-8 md:pt-8">{children}</main>
      </div>
      <Toaster />
      {user.role === "STUDENT" && <Celebration />}
    </TooltipProvider>
  );
}
