"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/room/Avatar";
import { call } from "@/lib/api";
import { LevelBadge } from "./ui";
import { ReportDialog } from "./ReportDialog";

type P = {
  id: string; username: string; displayName: string; bio: string; createdAt: string; friendCount: number; contactInfo: string | null;
  relation: "self" | "friends" | "outgoing" | "incoming" | "declined" | "none"; friendshipId: string | null;
  sharedCommunities: { id: string; name: string; visibility: "public" | "private" }[];
};

export function PublicProfile({ username }: { username: string }) {
  const [p, setP] = useState<P | null>(null);
  const [error, setError] = useState("");
  const [reporting, setReporting] = useState(false);
  const load = useCallback(async () => {
    const r = await call<P>(`/api/people/${encodeURIComponent(username)}`);
    if (r.ok) { setP(r.data); setError(""); } else setError(r.error!);
  }, [username]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    const r = await fn();
    if (!r.ok) setError(r.error ?? "Something went wrong"); else await load();
  };
  if (!p) return <p className={error ? "text-danger" : "text-slate-400"}>{error || "Loading…"}</p>;
  return (
    <div className="mx-auto max-w-xl">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar id={p.id} name={p.displayName} className="h-16 w-16 text-2xl" />
          <div className="min-w-0 flex-1"><h1 className="truncate text-2xl font-bold">{p.displayName}</h1><div className="text-sm text-slate-400">@{p.username}</div></div>
          <LevelBadge friends={p.friendCount} />
        </div>
        {p.bio ? <p className="whitespace-pre-wrap text-slate-200">{p.bio}</p> : <p className="text-sm text-slate-500">No bio yet.</p>}
        {p.contactInfo && <p className="text-sm text-slate-300">📇 {p.contactInfo}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {p.relation === "self" && <Link href="/profile" className="rounded-xl bg-accent px-4 py-2 font-semibold hover:brightness-110">Edit my profile</Link>}
          {p.relation === "none" && <Button onClick={() => act(() => call("/api/friends", "POST", { userId: p.id }))}>➕ Add friend</Button>}
          {p.relation === "outgoing" && <><span className="text-sm text-slate-400">Friend request sent</span><Button variant="ghost" onClick={() => act(() => call(`/api/friends/${p.friendshipId}`, "DELETE"))}>Cancel</Button></>}
          {p.relation === "incoming" && <><Button onClick={() => act(() => call(`/api/friends/${p.friendshipId}`, "POST", { action: "accept" }))}>Accept request</Button><Button variant="ghost" onClick={() => act(() => call(`/api/friends/${p.friendshipId}`, "POST", { action: "decline" }))}>Decline</Button></>}
          {p.relation === "friends" && <><span className="text-sm text-ok">✓ Friends</span><Button variant="ghost" onClick={() => act(() => call(`/api/friends/${p.friendshipId}`, "DELETE"))}>Remove friend</Button></>}
          {p.relation === "declined" && <span className="text-sm text-slate-500">Your request was declined</span>}
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {p.relation !== "self" && <button onClick={() => setReporting(true)} className="text-xs text-slate-500 hover:text-danger hover:underline">🚩 Report this account</button>}
        {p.relation !== "friends" && p.relation !== "self" && <p className="text-xs text-slate-500">Contact info is shared with friends only.</p>}
      </Card>
      {reporting && <ReportDialog userId={p.id} username={p.username} shared={p.sharedCommunities} onClose={() => setReporting(false)} />}
    </div>
  );
}
