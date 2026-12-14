import Link from "next/link";
import { ScanSearch } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal/15 text-teal">
        <ScanSearch className="h-5 w-5" />
      </span>
      Skill<span className="text-teal">Scope</span>
    </Link>
  );
}
