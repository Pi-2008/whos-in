"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { usePolling } from "@/hooks/usePolling";
import { RoomBanner } from "./RoomBanner";
import { RoomsTabs } from "./RoomsTabs";
import { LeaveRoomDialog } from "./LeaveRoomDialog";
import { call } from "@/lib/api";

type Item = {
  id: string; title: string; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; bannerKey: string | null;
  accessType: "public" | "community"; isHidden: boolean; communityName: string | null; memberCount: number; pendingCount: number;
};

export function MyRooms() {
  const [rooms, setRooms] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState<Item | null>(null);
  const [unread, setUnread] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const r = await call<{ rooms: Item[] }>("/api/rooms?scope=mine");
    if (r.ok) setRooms(r.data.rooms); else setError(r.error!);
    const j = await call<{ rooms: { id: string; unread: { total: number } }[] }>("/api/rooms/joined");
    if (j.ok) setUnread(Object.fromEntries(j.data.rooms.map((x) => [x.id, x.unread.total])));
    setLoading(false);
  }, []);
  usePolling(load, 15000);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Rooms</h1>
        <Link href="/rooms/new" className="rounded-xl bg-accent px-4 py-2.5 font-semibold hover:brightness-110">+ Create room</Link>
      </div>
      <RoomsTabs />
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {loading ? <p className="text-slate-400">Loading…</p> : rooms.length === 0 ? (
        <Card>You haven&apos;t created any rooms yet. <Link href="/rooms/new" className="text-accent-2 hover:underline">Create one</Link>.</Card>
      ) : (
        <div className="space-y-3">
          {rooms.map((r) => (
            <Card key={r.id} className="relative p-3">
              <UnreadBadge n={unread[r.id]} className="absolute right-4 top-4 z-10 h-6 min-w-6 text-xs" />
              <Link href={`/rooms/${r.id}`} className="block">
                <RoomBanner bannerKey={r.bannerKey} className="mb-2 h-16"><div className="truncate text-lg font-extrabold drop-shadow">{r.title}</div></RoomBanner>
              </Link>
              <div className="flex items-center gap-2">
                <Link href={`/rooms/${r.id}`} className="min-w-0 flex-1 text-xs text-slate-300">
                  <span className="font-semibold">{r.memberCount}/{r.capacity}</span> members · {r.urgency === "immediate" ? "⚡ immediate" : "🐢 slow"} · {r.mode}
                  {" · "}{r.accessType === "community" ? `🌐 ${r.communityName ?? "community"}` : "🌍 public"}
                  {r.isHidden && <span className="ml-2 rounded-full bg-panel-2 px-2 py-0.5">hidden</span>}
                  {r.pendingCount > 0 && <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-white">{r.pendingCount} request{r.pendingCount === 1 ? "" : "s"}</span>}
                </Link>
                <Button variant="ghost" aria-label={`Leave or delete ${r.title}`} onClick={() => setLeaving(r)}>🗑</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {leaving && <LeaveRoomDialog room={leaving} isOwner onClose={() => setLeaving(null)} onDone={() => { setLeaving(null); load(); }} />}
    </div>
  );
}
