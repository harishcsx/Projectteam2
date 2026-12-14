"use client";
import { useState } from "react";
import { BadgeCheck, Loader2 } from "lucide-react";
import { api } from "@/lib/client";
import { emitProgress } from "@/lib/useApi";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { toast } from "./Toaster";

const TYPES = [
  { v: "PROJECT_OUTCOME", l: "Project with a result" },
  { v: "CERTIFICATION", l: "Certificate" },
  { v: "COURSE_COMPLETED", l: "Completed course" },
  { v: "INTERNSHIP", l: "Internship / job" },
  { v: "SELF_CLAIM", l: "I just know it" },
];

export function AddProofButton({ skillId, skillName, onAdded, size = "sm" }: { skillId: string; skillName: string; onAdded?: () => void; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("PROJECT_OUTCOME");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const r = await api<{ xp: number; milestones: string[] }>("/api/evidence", { json: { skillId, type, sourceText: text || `I have used ${skillName}` } });
      toast(`Proof added for ${skillName}`, [`+${r.xp} XP`, ...r.milestones.map((m) => `Milestone unlocked: ${m}`)]);
      setOpen(false);
      setText("");
      emitProgress();
      onAdded?.();
    } catch (e) {
      toast("Could not save proof", [(e as Error).message]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" size={size} onClick={() => setOpen(true)}>
        <BadgeCheck className="h-4 w-4 text-teal" /> I have this, add proof
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Add proof for {skillName}</DialogTitle>
          <DialogDescription>Stronger proof counts more. A project with a result counts almost as much as an internship.</DialogDescription>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {TYPES.map((t) => (
              <button
                key={t.v}
                onClick={() => setType(t.v)}
                className={`rounded-lg border px-3 py-2 text-left text-sm ${type === t.v ? "border-teal bg-teal/10 text-teal-soft" : "border-white/10 text-slate-300 hover:bg-white/5"}`}
              >
                {t.l}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="proof">What did you do? (link or one line)</Label>
            <Input id="proof" value={text} onChange={(e) => setText(e.target.value)} placeholder={`e.g. Built a placement tracker using ${skillName}, used by 120 students`} />
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save proof</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
