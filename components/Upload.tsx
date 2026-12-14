"use client";
import { useRef, useState } from "react";
import { Loader2, Upload as UploadIcon } from "lucide-react";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";

type Sign = { enabled: false } | { enabled: true; apiKey: string; timestamp: number; folder: string; publicId: string; signature: string; uploadUrl: string };

/** Signed direct upload to Cloudinary. Hidden gracefully when Cloudinary isn't configured. */
export function CloudinaryUpload({ kind, accept, label, onUploaded }: { kind: "avatar" | "resume"; accept: string; label: string; onUploaded: (url: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "off" | "error">("idle");
  async function pick(file: File) {
    setState("busy");
    try {
      const s = await api<Sign>("/api/upload/sign", { json: { kind } });
      if (!s.enabled) return setState("off");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", s.apiKey);
      fd.append("timestamp", String(s.timestamp));
      fd.append("folder", s.folder);
      fd.append("public_id", s.publicId);
      fd.append("signature", s.signature);
      const res = await fetch(s.uploadUrl, { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error?.message ?? "upload failed");
      onUploaded(j.secure_url);
      setState("done");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="flex items-center gap-2">
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={state === "busy" || state === "off"}>
        {state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />} {label}
      </Button>
      <span className="text-xs text-slate-500">
        {state === "done" && "Uploaded"}
        {state === "off" && "Uploads are off (Cloudinary not configured)"}
        {state === "error" && "Upload failed, you can continue without it"}
      </span>
    </div>
  );
}
