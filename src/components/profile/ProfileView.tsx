"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/room/Avatar";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { FriendsPanel } from "./FriendsPanel";
import { LevelBadge, inputCls } from "./ui";

type Partner = { id: string; username: string; displayName: string };
type Me = {
  user: { id: string; username: string; email: string; isPremium: boolean; createdAt: string; displayName: string; bio: string; contactInfo: string };
  friendCount: number;
  rooms: { id: string; title: string; role: "owner" | "member"; accessType: "public" | "community"; communityName: string | null }[];
  communities: { id: string; name: string; role: "owner" | "co_owner" | "member" }[];
  history: { id: string; roomId: string | null; title: string; joinedAt: string; leftAt: string | null; roomExists: boolean; partners: Partner[] }[];
};
const TABS = [["overview", "Overview"], ["friends", "Friends"], ["spaces", "Rooms & communities"], ["history", "History"]] as const;
type Tab = (typeof TABS)[number][0];
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const ROLE = { owner: "👑 Creator", co_owner: "👑 Co-creator", member: "Member" } as const;

export function ProfileView() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const load = useCallback(async () => {
    const r = await call<Me>("/api/profile");
    if (r.ok) setMe(r.data); else setError(r.error!);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!me) return <p className="text-slate-400">{error || "Loading…"}</p>;
  const u = me.user;
  return (
    <div className="mx-auto max-w-2xl">
      <Card className="mb-4 flex flex-wrap items-center gap-4">
        <Avatar id={u.id} name={u.displayName} className="h-16 w-16 text-2xl" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold">{u.displayName} {u.isPremium && <span title="Premium" className="text-base">💎</span>}</h1>
          <div className="text-sm text-slate-400">@{u.username}</div>
        </div>
        <LevelBadge friends={me.friendCount} />
      </Card>

      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Profile sections">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
            className={cn("rounded-xl px-4 py-2 text-sm font-semibold", tab === k ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{label}</button>
        ))}
      </nav>

      {tab === "overview" && <Overview me={me} onSaved={load} />}
      {tab === "friends" && <FriendsPanel onChange={load} />}
      {tab === "spaces" && (
        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-bold">Joined rooms ({me.rooms.length})</h2>
            {me.rooms.length === 0 ? <p className="text-sm text-slate-400">No rooms yet. <Link href="/rooms/join" className="text-accent-2 hover:underline">Discover rooms</Link>.</p> : (
              <ul className="space-y-2">{me.rooms.map((r) => (
                <li key={r.id}><Link href={`/rooms/${r.id}`} className="flex items-center gap-2 rounded-xl bg-panel-2 p-3 hover:bg-line">
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.title}</span>
                  <span className="text-xs text-slate-400">{r.accessType === "community" ? `🌐 ${r.communityName ?? "community"}` : "🌍 public"}</span>
                  {r.role === "owner" && <span className="rounded-full bg-accent/30 px-2 py-0.5 text-xs text-accent-2">👑</span>}
                </Link></li>
              ))}</ul>
            )}
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">Joined communities ({me.communities.length})</h2>
            {me.communities.length === 0 ? <p className="text-sm text-slate-400">You haven&apos;t joined any communities.</p> : (
              <ul className="space-y-2">{me.communities.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-xl bg-panel-2 p-3">
                  <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span><span className="text-xs text-slate-300">{ROLE[c.role]}</span>
                  <Link href={`/share/community/${c.id}`} className="rounded-full bg-panel px-2.5 py-0.5 text-xs hover:bg-line" aria-label={`Share ${c.name}`}>🔗 Share</Link>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      )}
      {tab === "history" && (
        <Card>
          <h2 className="mb-1 font-bold">Collaboration history</h2>
          <p className="mb-3 text-xs text-slate-400">Every room you&apos;ve been part of and the people you worked with there.</p>
          {me.history.length === 0 ? <p className="text-sm text-slate-400">Nothing yet — join a room to start your history.</p> : (
            <ul className="space-y-3">{me.history.map((h) => (
              <li key={h.id} className="rounded-xl bg-panel-2 p-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  {h.roomExists ? <Link href={`/rooms/${h.roomId}`} className="font-semibold hover:underline">{h.title}</Link> : <span className="font-semibold">{h.title}</span>}
                  {!h.roomExists && <span className="text-xs text-slate-500">(deleted)</span>}
                  <span className="text-xs text-slate-400">{day(h.joinedAt)} – {h.leftAt ? day(h.leftAt) : "now"}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {h.partners.length === 0 ? <span className="text-xs text-slate-500">No one else yet</span> : h.partners.map((p) => (
                    <Link key={p.id} href={`/people/${p.username}`} className="rounded-full bg-panel px-2.5 py-0.5 text-xs hover:bg-line">@{p.username}</Link>
                  ))}
                </div>
              </li>
            ))}</ul>
          )}
        </Card>
      )}
    </div>
  );
}

function Overview({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const u = me.user;
  const [f, setF] = useState({ displayName: u.displayName, bio: u.bio, contactInfo: u.contactInfo });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = f.displayName !== u.displayName || f.bio !== u.bio || f.contactInfo !== u.contactInfo;
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await call("/api/profile", "PATCH", f);
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, t: "Profile saved" }); onSaved(); } else setMsg({ ok: false, t: r.error! });
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="font-bold">Personal information</h2>
        <label className="block text-sm">Display name<input className={cn(inputCls, "mt-1")} value={f.displayName} maxLength={40} onChange={set("displayName")} /></label>
        <label className="block text-sm">Bio<textarea className={cn(inputCls, "mt-1 min-h-20")} value={f.bio} maxLength={300} onChange={set("bio")} placeholder="Tell people what you're into" /></label>
        <label className="block text-sm">Contact info <span className="text-slate-400">(shown to friends and people in your rooms)</span>
          <input className={cn(inputCls, "mt-1")} value={f.contactInfo} maxLength={120} onChange={set("contactInfo")} placeholder="e.g. phone, Instagram, email" /></label>
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={!dirty || busy || !f.displayName.trim()}>{busy ? "Saving…" : "Save changes"}</Button>
          {msg && <span role={msg.ok ? "status" : "alert"} className={cn("text-sm", msg.ok ? "text-ok" : "text-danger")}>{msg.t}</span>}
        </div>
      </Card>
      <Card>
        <h2 className="mb-2 font-bold">Account details</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-400">Username</dt><dd>@{u.username}</dd>
          <dt className="text-slate-400">Email</dt><dd className="truncate">{u.email}</dd>
          <dt className="text-slate-400">Member since</dt><dd>{day(u.createdAt)}</dd>
          <dt className="text-slate-400">Plan</dt><dd>{u.isPremium ? "💎 Premium" : "Free"}</dd>
        </dl>
      </Card>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[["Friends", me.friendCount], ["Rooms", me.rooms.length], ["Communities", me.communities.length]].map(([l, n]) => (
          <Card key={l} className="p-3"><div className="text-2xl font-extrabold">{n}</div><div className="text-xs text-slate-400">{l}</div></Card>
        ))}
      </div>
    </div>
  );
}
