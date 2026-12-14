"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";

type Toast = { id: number; title: string; lines?: string[] };
let push: ((t: Omit<Toast, "id">) => void) | null = null;
export const toast = (title: string, lines?: string[]) => push?.({ title, lines });

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = Date.now() + Math.random();
      setItems((s) => [...s, { ...t, id }]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 7000);
    };
    return () => {
      push = null;
    };
  }, []);
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40 }}
            className="rounded-xl border border-teal/30 bg-surface/95 p-4 shadow-2xl backdrop-blur"
          >
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.lines?.length ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-400">
                    {t.lines.slice(0, 5).map((l, i) => (
                      <li key={i}>• {l}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <button onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))} className="text-slate-500 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
