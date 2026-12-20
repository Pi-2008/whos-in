"use client";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { RoomBanner } from "@/components/room/RoomBanner";
import { categoryOf } from "@/lib/categories";
import { call } from "@/lib/api";

type Row = {
  id: string; title: string; description: string; category: string | null; bannerKey: string | null; mode: string; urgency: string;
  memberCount: number; capacity: number; full: boolean; invited: boolean; status: "owner" | "member" | "pending" | "declined" | "open";
};
const LABEL: Record<string, string> = { owner: "You created this", member: "You're in", pending: "Request pending", declined: "Request declined" };

export function RoomSearch() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [searched, setSearched] = useState(false);
  const [msg, setMsg] = useState("");

  const run = useCallback(async (term: string) => {
    if (!term.trim()) { setRows([]); setSearched(false); return; }
    const r = await call<{ rooms: Row[] }>(`/api/rooms?q=${encodeURIComponent(term)}`);
    if (r.ok) { setRows(r.data.rooms); setSearched(true); }
  }, []);
  useEffect(() => { const t = setTimeout(() => run(q), 250); return () => clearTimeout(t); }, [q, run]);

  async function request(row: Row) {
    setMsg("");
    const r = await call(`/api/rooms/${row.id}/join-requests`, "POST");
    setMsg(r.ok ? `Request sent to “${row.title}”.${row.full ? " The room is full, so it will wait until a spot opens." : ""}` : r.error!);
    run(q);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rooms by name" aria-label="Search rooms by name"
        className="mb-3 w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white focus:border-accent" />
      {msg && <p role="status" className="mb-3 rounded-xl bg-panel-2 p-3 text-sm">{msg}</p>}
      {searched && rows.length === 0 && <Card className="text-slate-300">No rooms match “{q}”.</Card>}
      <div className="space-y-2">
        {rows.map((r) => (
          <Card key={r.id} className="p-3">
            <RoomBanner bannerKey={r.bannerKey} className="mb-2 h-14"><div className="truncate font-extrabold drop-shadow">{r.title}</div></RoomBanner>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate text-slate-300">{r.description || "No description"}</div>
                <div className="text-xs text-slate-400">
                  {categoryOf(r.category)?.label ?? "Uncategorised"} · {r.mode} · {r.urgency} · 👥 {r.memberCount}/{r.capacity}
                  {r.full && <span className="ml-2 rounded-full bg-panel-2 px-2 py-0.5">Full</span>}
                  {r.invited && <span className="ml-2 rounded-full bg-accent/30 px-2 py-0.5">✉️ Invited</span>}
                </div>
              </div>
              {r.status === "open" ? <Button onClick={() => request(r)}>{r.full ? "Request (full)" : "Request"}</Button>
                : <span className="shrink-0 text-xs text-slate-400">{LABEL[r.status]}</span>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
