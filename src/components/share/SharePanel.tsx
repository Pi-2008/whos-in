"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { hueOf } from "@/components/room/Avatar";
import { drawPoster, downloadCanvas, qrCanvas } from "@/lib/poster";

export type ShareProps = { kind: "room" | "community"; id: string; title: string; description?: string; stats?: string[]; hidden?: boolean };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "whos-in";

/** Link, WhatsApp, native share, QR code and a downloadable poster for a room or community. */
export function SharePanel({ kind, id, title, description, stats = [], hidden }: ShareProps) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [canNative, setCanNative] = useState(false);
  const poster = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setLink(`${location.origin}/share/${kind}/${id}`); setCanNative(typeof navigator.share === "function"); }, [kind, id]);
  useEffect(() => {
    if (link && poster.current) drawPoster(poster.current, { kind, title, description, stats, link, hue: hueOf(id) });
  }, [link, kind, id, title, description, stats.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const text = `${kind === "room" ? "Join my room" : "Join our community"} “${title}” on WHO'S IN`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { input.current?.select(); }
  };
  return (
    <div className="space-y-4">
      {hidden && <p role="alert" className="rounded-xl bg-danger/20 p-3 text-sm">This room is hidden, so people who open the link won&apos;t be able to find or join it. Unhide it in room settings first.</p>}
      <div className="flex gap-2">
        <input ref={input} readOnly value={link} aria-label="Share link" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-xl bg-panel-2 px-3 py-2 text-sm" />
        <Button onClick={copy}>{copied ? "Copied ✓" : "Copy link"}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text}: ${link}`)}`} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-ok px-4 py-2 font-semibold text-white hover:brightness-110">💬 Share on WhatsApp</a>
        {canNative && <Button variant="ghost" onClick={() => navigator.share({ title, text, url: link }).catch(() => {})}>📤 More…</Button>}
        <Button variant="ghost" onClick={() => downloadCanvas(qrCanvas(link), `${slug(title)}-qr.png`)}>⬇ QR code</Button>
        <Button variant="ghost" onClick={() => poster.current && downloadCanvas(poster.current, `${slug(title)}-poster.png`)}>🖼 Download poster</Button>
      </div>
      <canvas ref={poster} role="img" aria-label={`Poster for ${title}`} className="mx-auto block h-auto w-full max-w-xs rounded-2xl shadow-lg" />
    </div>
  );
}

export function ShareDialog({ onClose, ...p }: ShareProps & { onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Share ${p.title}`} onClick={(e) => e.stopPropagation()} className="my-auto w-full max-w-md rounded-2xl bg-panel p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Share {p.kind}</h2><Button variant="ghost" className="px-3 py-1" aria-label="Close" onClick={onClose}>✕</Button></div>
        <SharePanel {...p} />
      </div>
    </div>
  );
}
