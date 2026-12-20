"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/Card";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { Button } from "@/components/ui/Button";
import { call } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { RoomBanner } from "./RoomBanner";
import { LeaveRoomDialog } from "./LeaveRoomDialog";
import { RoomsTabs } from "./RoomsTabs";

export type JoinedItem = {
  id: string; title: string; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; location: string | null; bannerKey: string | null;
  accessType: "public" | "community"; communityName: string | null; whatsappLink: string | null; role: "owner" | "member"; memberCount: number;
  unread: { messages: number; meetings: number; members: number; total: number };
  lastMessage: { body: string; username: string } | null; nextMeeting: { title: string; startsAt: string } | null;
};
const when = (d: string) => new Date(d).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function JoinedRooms() {
  const [rooms, setRooms] = useState<JoinedItem[] | null>(null);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState<JoinedItem | null>(null);

  const load = useCallback(async () => {
    const r = await call<{ rooms: JoinedItem[] }>("/api/rooms/joined");
    if (r.ok) setRooms(r.data.rooms.filter((x) => x.role === "member")); else setError(r.error!);
  }, []);
  usePolling(load, 15000);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Joined Rooms</h1>
        <Link href="/rooms/join" className="rounded-xl bg-accent px-4 py-2.5 font-semibold hover:brightness-110">Find rooms</Link>
      </div>
      <RoomsTabs />
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {!rooms ? <p className="text-slate-400">Loading…</p> : rooms.length === 0 ? (
        <Card>You haven&apos;t joined any rooms yet. <Link href="/rooms/join" className="text-accent-2 hover:underline">Discover rooms</Link>.</Card>
      ) : (
        <div className="space-y-3">
          {rooms.map((r) => (
            <Card key={r.id} className="relative p-3">
              <UnreadBadge n={r.unread.total} className="absolute right-4 top-4 z-10 h-6 min-w-6 text-xs" />
              <Link href={`/rooms/${r.id}`} className="block">
                <RoomBanner bannerKey={r.bannerKey} className="mb-2 h-16"><div className="truncate pr-8 text-lg font-extrabold drop-shadow">{r.title}</div></RoomBanner>
                <div className="text-xs text-slate-300">
                  <span className="font-semibold">{r.memberCount}/{r.capacity}</span> members · {r.mode === "online" ? "💻 online" : `📍 ${r.location}`}
                  {" · "}{r.accessType === "community" ? `🌐 ${r.communityName ?? "community"}` : "🌍 public"}
                </div>
                {r.lastMessage && <div className="mt-1 truncate text-sm text-slate-400">💬 <span className="text-slate-300">@{r.lastMessage.username}:</span> {r.lastMessage.body}</div>}
                {r.nextMeeting && <div className="mt-0.5 truncate text-sm text-accent-2">📅 {r.nextMeeting.title} · {when(r.nextMeeting.startsAt)}</div>}
              </Link>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link href={`/rooms/${r.id}`} className="rounded-xl bg-accent px-3 py-1.5 text-sm font-semibold hover:brightness-110">Open</Link>
                {r.whatsappLink && <a href={r.whatsappLink} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-ok px-3 py-1.5 text-sm font-semibold text-white hover:brightness-110">💬 WhatsApp</a>}
                <Button variant="ghost" className="ml-auto px-3 py-1.5 text-sm" aria-label={`Leave ${r.title}`} onClick={() => setLeaving(r)}>Leave</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {leaving && <LeaveRoomDialog room={leaving} isOwner={false} onClose={() => setLeaving(null)} onDone={() => { setLeaving(null); load(); }} />}
    </div>
  );
}
