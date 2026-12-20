"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/ConfirmDialog";
import { RoomCard, type DiscoverRoom } from "./RoomCard";
import { call } from "@/lib/api";

const KEY = "whosin.skipped";
const THRESHOLD = 110;
const readSkips = (): string[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const writeSkips = (ids: string[]) => { try { sessionStorage.setItem(KEY, JSON.stringify(ids.slice(-200))); } catch { /* private mode */ } };

export function DiscoverDeck() {
  const [queue, setQueue] = useState<DiscoverRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [open, setOpen] = useState(false);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  const busy = useRef(false);
  const top = queue[0];

  const load = useCallback(async (resetSkips = false) => {
    setLoading(true); setError("");
    if (resetSkips) writeSkips([]);
    const r = await call<{ rooms: DiscoverRoom[] }>(`/api/discover?exclude=${encodeURIComponent(readSkips().join(","))}`);
    if (r.ok) setQueue(r.data.rooms); else setError(r.error!);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const decide = useCallback(async (dir: "left" | "right") => {
    if (!top || busy.current) return;
    busy.current = true; setOpen(false); setDragging(false);
    setDx(dir === "right" ? 700 : -700);
    const room = top;
    if (dir === "left") writeSkips([...readSkips(), room.id]);
    const req = dir === "right" ? call(`/api/rooms/${room.id}/join-requests`, "POST") : null;
    await new Promise((res) => setTimeout(res, 220));
    const r = await req;
    if (r) setToast(r.ok ? `Request sent to join “${room.title}”. Waiting for the creator.` : r.error!);
    setQueue((q) => q.slice(1)); setDx(0); busy.current = false;
    if (queue.length <= 1) load(); // refill
  }, [top, queue.length, load]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  function down(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("audio,button,a,input")) return;
    start.current = e.clientX; moved.current = false; setDragging(true); e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (start.current === null) return;
    const d = e.clientX - start.current;
    if (Math.abs(d) > 6) moved.current = true;
    setDx(d);
  }
  function up() {
    if (start.current === null) return;
    start.current = null; setDragging(false);
    if (dx > THRESHOLD) decide("right");
    else if (dx < -THRESHOLD) decide("left");
    else { setDx(0); if (!moved.current) setOpen(true); }
  }

  if (loading && !top) return <p className="py-10 text-center text-slate-400">Finding rooms…</p>;
  if (error && !top) return <Card className="text-danger">{error}</Card>;
  if (!top) return (
    <Card className="py-10 text-center">
      <div className="mb-2 text-4xl">🎉</div>
      <p className="mb-4 text-slate-300">You&apos;re all caught up. No more rooms to show right now.</p>
      <div className="flex justify-center gap-2">
        <Button onClick={() => load()}>Refresh</Button>
        <Button variant="ghost" onClick={() => load(true)}>Show skipped rooms again</Button>
      </div>
    </Card>
  );

  const tint = dx > 30 ? "ring-2 ring-ok" : dx < -30 ? "ring-2 ring-danger" : "";
  return (
    <div className="mx-auto max-w-md">
      <div className="relative select-none">
        <Card onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "pan-y", transform: `translateX(${dx}px) rotate(${dx / 25}deg)`, transition: dragging ? "none" : "transform .22s ease" }}
          className={`cursor-grab p-4 ${tint}`}>
          {dx > 30 && <span className="absolute right-4 top-4 z-10 rounded-lg border-2 border-ok px-2 py-1 font-extrabold text-ok">REQUEST</span>}
          {dx < -30 && <span className="absolute left-4 top-4 z-10 rounded-lg border-2 border-danger px-2 py-1 font-extrabold text-danger">SKIP</span>}
          <RoomCard room={top} />
          <p className="mt-3 text-center text-xs text-slate-500">Swipe right to request · left to skip · tap for details</p>
        </Card>
      </div>
      <div className="mt-4 flex justify-center gap-6">
        <button onClick={() => decide("left")} aria-label="Skip room" className="grid h-14 w-14 place-items-center rounded-full bg-panel-2 text-2xl hover:bg-line">✕</button>
        <button onClick={() => decide("right")} aria-label="Request to join" className="grid h-14 w-14 place-items-center rounded-full bg-ok text-2xl text-white hover:brightness-110">♥</button>
      </div>
      {toast && <p role="status" className="mt-4 rounded-xl bg-panel-2 p-3 text-center text-sm">{toast}</p>}
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="max-h-[75vh] overflow-auto"><RoomCard room={top} expanded /></div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <Button variant="ghost" onClick={() => decide("left")}>Skip</Button>
            <Button onClick={() => decide("right")}>Request to join</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
