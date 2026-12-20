"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { call } from "@/lib/api";
import { RoomBanner } from "@/components/room/RoomBanner";
import { SharePanel } from "./SharePanel";

type RoomP =
  | { state: "member"; roomId: string; title: string; isHidden: boolean }
  | { state: "community_only"; communityId: string; communityName: string }
  | { state: "open"; pending: boolean; full: boolean; room: { id: string; title: string; description: string; category: string | null; mode: "online" | "offline"; location: string | null; urgency: "slow" | "immediate"; capacity: number; memberCount: number; bannerKey: string | null; creator: { username: string; displayName: string } | null } };
type CommP =
  | { state: "member"; role: string; community: C }
  | { state: "open"; pending: boolean; community: C };
type C = { id: string; name: string; description: string; logoUrl: string | null; memberCount: number };

/** Page opened from a shared link / QR code: preview + request to join. */
export function ShareLanding({ kind, id }: { kind: "room" | "community"; id: string }) {
  const [data, setData] = useState<RoomP | CommP | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const base = kind === "room" ? `/api/share/rooms/${id}` : `/api/share/communities/${id}`;
  const load = useCallback(async () => {
    const r = await call<RoomP | CommP>(base);
    if (r.ok) { setData(r.data); setError(""); } else setError(r.error!);
  }, [base]);
  useEffect(() => { load(); }, [load]);

  const request = async () => {
    setBusy(true); setError("");
    const r = kind === "room" ? await call(`/api/rooms/${id}/join-requests`, "POST", {}) : await call(base, "POST", {});
    setBusy(false);
    if (r.ok) { setSent(true); load(); } else setError(r.error ?? "Couldn't send your request");
  };
  if (error && !data) return <Card className="mx-auto max-w-md text-center"><p className="mb-3 text-danger">{error}</p><Link href="/" className="text-accent-2 hover:underline">Back to home</Link></Card>;
  if (!data) return <p className="text-slate-400">Loading…</p>;

  const Request = ({ pending }: { pending: boolean }) => (
    <div className="mt-4">
      {sent || pending ? <p role="status" className="rounded-xl bg-ok/20 p-3 text-sm">✓ Request sent. You&apos;ll be notified when the creator decides.</p>
        : <Button onClick={request} disabled={busy}>{busy ? "Sending…" : "Request to join"}</Button>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );

  if (kind === "room") {
    const d = data as RoomP;
    if (d.state === "member") return (
      <Card className="mx-auto max-w-md space-y-4"><p>You&apos;re already in <span className="font-semibold">{d.title}</span>.</p>
        <Link href={`/rooms/${d.roomId}`} className="inline-block rounded-xl bg-accent px-4 py-2 font-semibold hover:brightness-110">Open room</Link>
        <div className="border-t border-line pt-4"><h2 className="mb-3 font-bold">Share this room</h2><SharePanel kind="room" id={d.roomId} title={d.title} hidden={d.isHidden} /></div></Card>
    );
    if (d.state === "community_only") return (
      <Card className="mx-auto max-w-md space-y-3 text-center"><p>This room is only open to members of <span className="font-semibold">{d.communityName}</span>.</p>
        <Link href={`/share/community/${d.communityId}`} className="inline-block rounded-xl bg-accent px-4 py-2 font-semibold hover:brightness-110">View the community</Link></Card>
    );
    const r = d.room;
    return (
      <Card className="mx-auto max-w-md p-3">
        <RoomBanner bannerKey={r.bannerKey} className="h-24"><h1 className="text-2xl font-extrabold drop-shadow">{r.title}</h1></RoomBanner>
        {r.description && <p className="mt-3 text-slate-300">{r.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.memberCount}/{r.capacity} members</span>
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.mode === "online" ? "💻 Online" : `📍 ${r.location}`}</span>
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.urgency === "immediate" ? "⚡ Immediate" : "🐢 Slow"}</span>
          {r.creator && <span className="rounded-full bg-panel-2 px-2.5 py-1">👑 <Link href={`/people/${r.creator.username}`} className="hover:underline">@{r.creator.username}</Link></span>}
        </div>
        {d.full && <p className="mt-3 text-sm text-slate-400">This room is full right now. You can still request — the creator can pick you when a spot opens.</p>}
        <Request pending={d.pending} />
      </Card>
    );
  }
  const d = data as CommP;
  const c = d.community;
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <div className="flex items-center gap-3">
        {c.logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.logoUrl} alt="" className="h-14 w-14 rounded-2xl object-cover" /> : <span aria-hidden className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-2xl font-bold">{c.name[0]?.toUpperCase()}</span>}
        <div className="min-w-0"><h1 className="truncate text-2xl font-bold">{c.name}</h1><div className="text-sm text-slate-400">🌐 {c.memberCount} member{c.memberCount === 1 ? "" : "s"}</div></div>
      </div>
      {c.description && <p className="text-slate-300">{c.description}</p>}
      {d.state === "open" ? <Request pending={d.pending} /> : (
        <div className="space-y-4"><p className="text-sm text-ok">✓ You&apos;re a member of this community.</p>
          <div className="border-t border-line pt-4"><h2 className="mb-3 font-bold">Share this community</h2>
            <SharePanel kind="community" id={c.id} title={c.name} description={c.description} stats={[`${c.memberCount} member${c.memberCount === 1 ? "" : "s"}`]} /></div></div>
      )}
    </Card>
  );
}
