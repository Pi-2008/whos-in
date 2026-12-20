"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommunityAvatar } from "./CommunityAvatar";
import { LeaveCommunityDialog, type LeaveTarget } from "./LeaveCommunityDialog";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";

type Item = { id: string; name: string; logoUrl: string | null; role: LeaveTarget["role"]; memberCount?: number; pendingCount?: number };
type Invite = { id: string; communityId: string; communityName: string; inviter: string };

export function MyCommunities() {
  const [tab, setTab] = useState<"created" | "joined" | "invites">("created");
  const [created, setCreated] = useState<Item[]>([]);
  const [joined, setJoined] = useState<Item[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState<LeaveTarget | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      call<{ communities: Item[] }>("/api/communities?scope=mine"),
      call<{ communities: Item[] }>("/api/communities?scope=joined"),
      call<{ invitations: Invite[] }>("/api/invitations"),
    ]);
    if (a.ok) setCreated(a.data.communities);
    if (b.ok) setJoined(b.data.communities);
    if (c.ok) setInvites(c.data.invitations);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function respond(id: string, action: "accept" | "decline") {
    setError("");
    const r = await call(`/api/invitations/${id}`, "POST", { action });
    if (!r.ok) setError(r.error!);
    load();
  }

  const tabs = [["created", `Created (${created.length})`], ["joined", `Joined (${joined.length})`], ["invites", `Invitations (${invites.length})`]] as const;
  const row = (c: Item, extra?: React.ReactNode) => (
    <Card key={c.id} className="flex items-center gap-3 p-3">
      <CommunityAvatar name={c.name} logoUrl={c.logoUrl} size={48} />
      <Link href={`/communities/${c.id}`} className="min-w-0 flex-1">
        <div className="truncate font-semibold">{c.name}</div>
        <div className="text-xs text-slate-400">
          {c.role === "owner" ? "Owner" : c.role === "co_owner" ? "Co-creator" : "Member"}
          {c.memberCount !== undefined && ` · ${c.memberCount} member${c.memberCount === 1 ? "" : "s"}`}
          {!!c.pendingCount && <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-white">{c.pendingCount} request{c.pendingCount === 1 ? "" : "s"}</span>}
        </div>
      </Link>
      {extra}
    </Card>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-bold">My Communities</h1>
      <div className="mb-4 flex gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("rounded-xl px-3 py-2 text-sm font-semibold", tab === k ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {loading ? <p className="text-slate-400">Loading…</p> : (
        <div className="space-y-2">
          {tab === "created" && (created.length ? created.map((c) => row(c)) : <Card>You haven&apos;t created any communities yet. <Link href="/communities/new" className="text-accent-2 hover:underline">Create one</Link>.</Card>)}
          {tab === "joined" && (joined.length ? joined.map((c) => row(c, <Button variant="ghost" onClick={() => setLeaving(c)}>Leave</Button>)) : <Card>You haven&apos;t joined any communities. <Link href="/communities/join" className="text-accent-2 hover:underline">Find one</Link>.</Card>)}
          {tab === "invites" && (invites.length ? invites.map((i) => (
            <Card key={i.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><span className="font-semibold">@{i.inviter}</span> invited you to be a co-creator of <span className="font-semibold">{i.communityName}</span></div>
              <Button onClick={() => respond(i.id, "accept")}>Accept</Button>
              <Button variant="ghost" onClick={() => respond(i.id, "decline")}>Decline</Button>
            </Card>
          )) : <Card>No pending invitations.</Card>)}
        </div>
      )}
      {leaving && <LeaveCommunityDialog community={leaving} onClose={() => setLeaving(null)} onDone={() => { setLeaving(null); load(); }} />}
    </div>
  );
}
