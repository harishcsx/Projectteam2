import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      default: "border-teal/30 bg-teal/15 text-teal-soft",
      amber: "border-amber/30 bg-amber/15 text-amber-soft",
      coral: "border-coral/30 bg-coral/15 text-coral-soft",
      muted: "border-white/10 bg-white/5 text-slate-300",
      dashed: "border-dashed border-slate-500 bg-transparent text-slate-300",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
