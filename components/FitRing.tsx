"use client";
import { motion } from "framer-motion";

type Range = { low: number; point: number; high: number };

/** Animated ring: solid arc = proven (low), bright arc to point, faint arc up to the optimistic high bound. */
export function FitRing({ fit, size = 168, stroke = 14, label = "fit", compact = false }: { fit: Range; size?: number; stroke?: number; label?: string; compact?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const arc = (v: number) => c * Math.max(0, Math.min(1, v));
  const pct = (v: number) => Math.round(v * 100);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#14B8A6" strokeOpacity={0.18} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - arc(fit.high) }} transition={{ duration: 1.1, ease: "easeOut" }}
        />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#5EEAD4" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - arc(fit.point) }} transition={{ duration: 1.1, ease: "easeOut", delay: 0.1 }}
        />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#14B8A6" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - arc(fit.low) }} transition={{ duration: 1.1, ease: "easeOut", delay: 0.2 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={compact ? "num text-xl font-bold" : "num text-4xl font-bold"}>{pct(fit.point)}%</span>
        <span className="num text-[11px] text-slate-400">
          {pct(fit.low)}–{pct(fit.high)}% {label}
        </span>
      </div>
    </div>
  );
}

/** Horizontal range bar: solid to low, bright to point, faint to high. */
export function RangeBar({ value, label, hint }: { value: Range; label?: string; hint?: string }) {
  const w = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
  return (
    <div>
      {label && (
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="text-slate-300">{label}</span>
          <span className="num text-xs text-slate-400">
            {Math.round(value.low * 100)}–{Math.round(value.high * 100)}% <span className="text-slate-200">· {Math.round(value.point * 100)}%</span>
          </span>
        </div>
      )}
      <div className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-teal/20" initial={{ width: 0 }} animate={{ width: w(value.high) }} transition={{ duration: 0.8 }} />
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-teal-soft/70" initial={{ width: 0 }} animate={{ width: w(value.point) }} transition={{ duration: 0.8, delay: 0.05 }} />
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-teal" initial={{ width: 0 }} animate={{ width: w(value.low) }} transition={{ duration: 0.8, delay: 0.1 }} />
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
