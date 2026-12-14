import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
export const rangeLabel = (r: { low: number; high: number }) => `${Math.round(r.low * 100)}–${Math.round(r.high * 100)}%`;
