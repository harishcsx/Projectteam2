"use client";
import { useCallback, useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MilestoneIcon } from "./MilestoneIcon";

type M = { id: string; code: string; title: string; description: string; icon: string; xp: number; earned: boolean; seen: boolean; category: string };

const MEANING: Record<string, string> = {
  STREAK: "Consistency beats intensity. Small daily steps compound.",
  SKILL: "Mastery is now on record and counts toward every role that needs it.",
  ROLE: "Your evidence-backed fit crossed a new threshold.",
  EVIDENCE: "More proof means narrower, more honest ranges.",
  PATH: "Your plan is adapting to how you actually learn.",
};

/** Global: shows a confetti modal for each earned-but-unseen milestone. */
export function Celebration() {
  const [queue, setQueue] = useState<M[]>([]);
  const check = useCallback(async () => {
    try {
      const p = await api<{ milestones: M[] }>("/api/progress");
      setQueue(p.milestones.filter((m) => m.earned && !m.seen));
    } catch {
      /* not a student or not signed in */
    }
  }, []);
  useEffect(() => {
    check();
    window.addEventListener("ss:progress", check);
    return () => window.removeEventListener("ss:progress", check);
  }, [check]);
  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const colors = ["#14B8A6", "#5EEAD4", "#F59E0B", "#FCD34D"];
    confetti({ particleCount: 120, spread: 75, origin: { y: 0.6 }, colors, zIndex: 100 });
    setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 55, origin: { x: 0 }, colors, zIndex: 100 }), 250);
    setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 55, origin: { x: 1 }, colors, zIndex: 100 }), 400);
  }, [current]);
  async function close() {
    if (!current) return;
    await api(`/api/milestones/${current.id}/seen`, { method: "POST", json: {} }).catch(() => undefined);
    setQueue((q) => q.slice(1));
  }
  return (
    <Dialog open={!!current} onOpenChange={(o) => !o && close()}>
      {current && (
        <DialogContent className="text-center">
          <motion.div initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-teal to-amber shadow-lg shadow-teal/30">
            <MilestoneIcon name={current.icon} className="h-11 w-11 text-ink" />
          </motion.div>
          <p className="mt-4 text-xs uppercase tracking-widest text-teal-soft">Milestone unlocked</p>
          <DialogTitle className="mt-1 text-2xl">{current.title}</DialogTitle>
          <DialogDescription className="mt-2">{current.description}</DialogDescription>
          <p className="num mt-4 text-3xl font-bold text-amber">+{current.xp} XP</p>
          <p className="mt-3 text-sm text-slate-400">{MEANING[current.category]}</p>
          <Button className="mt-6 w-full" onClick={close}>Keep going</Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
