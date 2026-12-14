import { Loader2 } from "lucide-react";

export function Loading() {
  return (
    <div className="grid h-[60vh] place-items-center text-slate-400">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  );
}
