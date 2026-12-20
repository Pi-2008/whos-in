"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { usePolling } from "@/hooks/usePolling";
import { RoomBanner } from "./RoomBanner";
import { RoomChat, useRoomChat } from "./RoomChat";
import { RoomMeetings } from "./RoomMeetings";
import { RoomMembers, type Member } from "./RoomMembers";
import { RoomSpace } from "./RoomSpace";
import { RoomView } from "./RoomView";
import { ShareDialog } from "@/components/share/SharePanel";

type Detail = {
  room: { title: string; description: string; capacity: number; mode: "online" | "offline"; location: string | null; creatorAbout: string; whatsappLink: string | null; bannerKey: string | null; memberCount: number; isHidden?: boolean };
  myId: string; myRole: "owner" | "member"; members: Member[];
};
type Counts = { messages: number; meetings: number; members: number; total: number };
type Tab = "space" | "chat" | "meetings" | "members" | "manage";

/** The member-facing room page: conventional interface (chat, meetings, members) plus the digital space. */
export function RoomHub({ id }: { id: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [tab, setTab] = useState<Tab>("space");
  const [counts, setCounts] = useState<Counts>({ messages: 0, meetings: 0, members: 0, total: 0 });
  const [sharing, setSharing] = useState(false);
  const [gone, setGone] = useState(""); // only ever set for a real 404 (removed / room deleted)
  const [loadError, setLoadError] = useState("");
  const base = `/api/rooms/${id}`;

  const load = useCallback(async () => {
    const r = await call<Detail>(base);
    if (r.ok) { setD(r.data); setLoadError(""); } else if (r.error === "Room not found") setGone(r.error); else setLoadError(r.error!);
  }, [base]);
  useEffect(() => { load(); }, [load, tab]); // refresh header/members whenever the user switches tabs

  const refreshCounts = useCallback(async () => {
    const r = await call<Counts>(`${base}/activity`);
    if (r.ok) setCounts(r.data); else if (r.error === "Room not found") setGone(r.error); // ignore transient errors
  }, [base]);
  usePolling(refreshCounts, 8000, !gone);

  const markRead = useCallback(async (scope: "chat" | "meetings" | "members") => {
    await call(`${base}/activity`, "POST", { scope });
    refreshCounts();
  }, [base, refreshCounts]);
  // Looking at a tab clears its "new" badge.
  useEffect(() => { if ((tab === "meetings" || tab === "members") && counts[tab] > 0) markRead(tab); }, [tab, counts, markRead]);

  const chat = useRoomChat(id, !gone && (tab === "chat" || tab === "space"));

  if (gone) return (
    <Card className="mx-auto max-w-md text-center">
      <p className="mb-3 text-danger">This room no longer exists, or you&apos;re no longer a member.</p>
      <Link href="/rooms/joined" className="text-accent-2 hover:underline">Back to your rooms</Link>
    </Card>
  );
  if (!d) return <p className={loadError ? "text-danger" : "text-slate-400"}>{loadError || "Loading…"}</p>;
  const { room: r } = d;
  const owner = d.members.find((m) => m.role === "owner");
  const isOwner = d.myRole === "owner";
  const tabs: { key: Tab; label: string; n?: number }[] = [
    { key: "space", label: "🏠 Space" }, { key: "chat", label: "💬 Chat", n: counts.messages },
    { key: "meetings", label: "📅 Meetings", n: counts.meetings }, { key: "members", label: "👥 Members", n: counts.members },
    { key: "manage", label: isOwner ? "⚙️ Manage" : "ℹ️ Details" },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card className="p-3">
        <RoomBanner bannerKey={r.bannerKey} className="h-24"><h1 className="text-2xl font-extrabold drop-shadow">{r.title}</h1></RoomBanner>
        {r.description && <p className="mt-3 line-clamp-3 text-slate-300">{r.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {owner && <span className="rounded-full bg-panel-2 px-2.5 py-1">👑 Created by <span className="font-semibold">@{owner.username}</span></span>}
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.memberCount}/{r.capacity} members</span>
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.mode === "online" ? "💻 Online" : `📍 ${r.location}`}</span>
          <button onClick={() => setSharing(true)} className="rounded-full bg-accent px-3 py-1 font-semibold hover:brightness-110">🔗 Share</button>
          {r.whatsappLink && <a href={r.whatsappLink} target="_blank" rel="noopener noreferrer" className="rounded-full bg-ok px-3 py-1 font-semibold text-white hover:brightness-110">💬 WhatsApp group</a>}
        </div>
        {r.creatorAbout && <p className="mt-2 text-sm text-slate-400"><span className="font-semibold text-slate-300">About the creator:</span> {r.creatorAbout}</p>}
      </Card>

      {sharing && <ShareDialog kind="room" id={id} title={r.title} description={r.description} hidden={r.isHidden}
        stats={[`${r.memberCount}/${r.capacity} members`, r.mode === "online" ? "💻 Online" : `📍 ${r.location}`]} onClose={() => setSharing(false)} />}

      <div role="tablist" aria-label="Room sections" className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold", tab === t.key ? "bg-accent" : "bg-panel-2 hover:bg-line")}>
            {t.label}<UnreadBadge n={tab === t.key ? 0 : t.n} />
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "space" && <RoomSpace id={id} members={d.members} myId={d.myId} isOwner={isOwner} messages={chat.msgs} />}
        {tab === "chat" && <RoomChat chat={chat} myId={d.myId} onRead={() => markRead("chat")} />}
        {tab === "meetings" && <RoomMeetings id={id} />}
        {tab === "members" && <RoomMembers members={d.members} capacity={r.capacity} myId={d.myId} />}
        {tab === "manage" && <RoomView id={id} />}
      </div>
    </div>
  );
}
