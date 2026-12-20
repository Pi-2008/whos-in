"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PickMemberDialog } from "@/components/ui/PickMemberDialog";
import { RoomBanner } from "./RoomBanner";
import { LeaveRoomDialog } from "./LeaveRoomDialog";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { categoryOf } from "@/lib/categories";

type Person = { id: string; username: string; displayName: string; role: "owner" | "member" };
type Detail = {
  room: {
    id: string; title: string; description: string; category: string | null; attributes: string[]; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; location: string | null;
    creatorAbout: string; whatsappLink: string | null; bannerKey: string | null; audioUrl: string | null; accessType: "public" | "community";
    communityName: string | null; isHidden: boolean; showMembers: boolean; memberCount: number;
  };
  myRole: "owner" | "member"; members: Person[]; hiddenUsers: { id: string; username: string }[]; pendingCount: number;
};
type Req = { id: string; status: string; createdAt: string; decidedAt: string | null; username: string; displayName: string };
type Reqs = { full: boolean; pending: Req[]; history: Req[] };
const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Toggle({ on, label, hint, onChange }: { on: boolean; label: string; hint: string; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-panel-2 p-3">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
      <span><span className="block font-semibold">{label}</span><span className="text-xs text-slate-400">{hint}</span></span>
    </label>
  );
}

export function RoomView({ id }: { id: string }) {
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [reqs, setReqs] = useState<Reqs | null>(null);
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [error, setError] = useState("");
  const [hideInput, setHideInput] = useState("");
  const [dialog, setDialog] = useState<null | "transfer" | "leave" | "invite">(null);
  const [removing, setRemoving] = useState<Person | null>(null);
  const base = `/api/rooms/${id}`;
  const isOwner = d?.myRole === "owner";

  const load = useCallback(async () => {
    const r = await call<Detail>(base);
    if (!r.ok) return setError(r.error!);
    setD(r.data);
    if (r.data.myRole === "owner") {
      const q = await call<Reqs>(`${base}/requests`);
      if (q.ok) setReqs(q.data);
    }
  }, [base]);
  useEffect(() => { load(); }, [load]);

  async function patch(body: Record<string, unknown>) {
    setError("");
    const r = await call(base, "PATCH", body);
    if (!r.ok) setError(r.error!);
    load();
  }
  async function decide(rid: string, action: "approve" | "reject") {
    setError("");
    const r = await call(`/api/room-requests/${rid}`, "POST", { action });
    if (!r.ok) setError(r.error!);
    load();
  }
  async function hide(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const r = await call(`${base}/hidden-users`, "POST", { identifier: hideInput });
    if (!r.ok) return setError(r.error!);
    setHideInput(""); load();
  }
  async function unhide(userId: string) { await call(`${base}/hidden-users`, "DELETE", { userId }); load(); }

  if (error && !d) return <Card className="mx-auto max-w-md text-danger">{error}</Card>;
  if (!d) return <p className="text-slate-400">Loading…</p>;
  const { room: r } = d;
  const list = tab === "pending" ? reqs?.pending : reqs?.history;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card className="p-3">
        <RoomBanner bannerKey={r.bannerKey} className="h-28"><h1 className="text-2xl font-extrabold drop-shadow">{r.title}</h1></RoomBanner>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {categoryOf(r.category) && <span className="rounded-full bg-accent/30 px-2.5 py-1">{categoryOf(r.category)!.icon} {categoryOf(r.category)!.label}</span>}
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.memberCount}/{r.capacity} members</span>
          {r.attributes.map((a) => <span key={a} className="rounded-full bg-panel-2 px-2.5 py-1 text-slate-300">#{a}</span>)}
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.urgency === "immediate" ? "⚡ Immediate" : "🐢 Slow"}</span>
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.mode === "online" ? "💻 Online" : `📍 ${r.location}`}</span>
          <span className="rounded-full bg-panel-2 px-2.5 py-1">{r.accessType === "community" ? `🌐 ${r.communityName ?? "Community"} only` : "🌍 Public"}</span>
          {r.isHidden && <span className="rounded-full bg-accent/30 px-2.5 py-1">Hidden from discovery</span>}
        </div>
        {r.description && <p className="mt-3 text-slate-300">{r.description}</p>}
        {r.creatorAbout && <p className="mt-2 text-sm text-slate-400"><span className="font-semibold text-slate-300">About the creator:</span> {r.creatorAbout}</p>}
        {r.audioUrl && <audio controls src={r.audioUrl} className="mt-3 h-10 w-full" />}
        {r.whatsappLink && <a href={r.whatsappLink} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-xl bg-ok px-4 py-2 text-sm font-semibold text-white hover:brightness-110">💬 WhatsApp group</a>}
      </Card>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <Card>
        <h2 className="mb-3 font-bold">Members ({d.members.length}/{r.capacity})</h2>
        <ul className="space-y-1">
          {d.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-panel-2 px-3 py-2">
              <span className="min-w-0 truncate"><span className="font-semibold">{m.displayName}</span> <span className="text-sm text-slate-400">@{m.username}</span></span>
              {m.role === "owner" ? <span className="text-xs text-accent-2">Creator</span>
                : isOwner && <Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => setRemoving(m)}>Remove</Button>}
            </li>
          ))}
        </ul>
      </Card>

      {isOwner && (
        <>
          <Card>
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-bold">Join requests</h2>
              {d.pendingCount > 0 && <span className="rounded-full bg-ok px-2 py-0.5 text-xs text-white">{d.pendingCount}</span>}
            </div>
            <div className="mb-3 flex gap-2">
              {(["pending", "history"] as const).map((k) => (
                <button key={k} onClick={() => setTab(k)} className={cn("rounded-xl px-3 py-1.5 text-sm font-semibold", tab === k ? "bg-accent" : "bg-panel-2 hover:bg-line")}>
                  {k === "pending" ? `Pending (${reqs?.pending.length ?? 0})` : `Previous & expired (${reqs?.history.length ?? 0})`}
                </button>
              ))}
            </div>
            {!list?.length ? <p className="text-sm text-slate-400">{tab === "pending" ? "No pending requests." : "No previous or expired requests."}</p> : (
              <ul className="space-y-2">
                {list.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-2 rounded-xl bg-panel-2 p-3 text-sm">
                    <span className="min-w-0 truncate"><span className="font-semibold">{q.displayName}</span> <span className="text-slate-400">@{q.username}</span></span>
                    {q.status === "pending" ? (
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="hidden text-xs text-slate-400 sm:inline">{fmt(q.createdAt)}</span>
                        <Button className="px-3 py-1 text-sm" disabled={reqs?.full} title={reqs?.full ? "Room is full. Free up a spot first." : undefined} onClick={() => decide(q.id, "approve")}>Accept</Button>
                        <Button variant="ghost" className="px-3 py-1 text-sm" disabled={reqs?.full} onClick={() => decide(q.id, "reject")}>Reject</Button>
                      </span>
                    ) : <span className="shrink-0 text-xs text-slate-400">{`${q.status} · ${fmt(q.createdAt)}`}</span>}
                  </li>
                ))}
              </ul>
            )}
            {reqs?.full && tab === "pending" && !!reqs.pending.length && <p className="mt-3 text-xs text-slate-400">The room is full, so Accept/Reject are disabled. When a spot opens, any applicant can be chosen (oldest requests are listed first).</p>}
            <div className="mt-3"><Button variant="ghost" onClick={() => setDialog("invite")} disabled={reqs?.full}>✉️ Invite users</Button></div>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-bold">Visibility</h2>
            <Toggle on={r.isHidden} label="Hide Room" hint="Prevents this room from appearing in discovery." onChange={(v) => patch({ isHidden: v })} />
            <Toggle on={r.showMembers} label="Show members to prospective joiners" hint="When off, discovery cards say “Members hidden”." onChange={(v) => patch({ showMembers: v })} />
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="font-semibold">Hide From Specific Users</div>
              <p className="mb-2 text-xs text-slate-400">These users won&apos;t discover this room. Enter a username or user ID.</p>
              <form onSubmit={hide} className="mb-2 flex gap-2">
                <input value={hideInput} onChange={(e) => setHideInput(e.target.value)} placeholder="@username or user ID" maxLength={80}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 py-2 text-white focus:border-accent" />
                <Button type="submit" disabled={!hideInput.trim()}>Add</Button>
              </form>
              {d.hiddenUsers.length === 0 ? <p className="text-xs text-slate-400">Not hidden from anyone.</p> : (
                <ul className="flex flex-wrap gap-2">
                  {d.hiddenUsers.map((u) => (
                    <li key={u.id} className="flex items-center gap-1 rounded-full bg-panel px-3 py-1 text-sm">@{u.username}
                      <button onClick={() => unhide(u.id)} aria-label={`Stop hiding from ${u.username}`} className="ml-1 text-slate-400 hover:text-white">✕</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </>
      )}

      <Card>
        <h2 className="mb-3 font-bold">Room settings</h2>
        <div className="flex flex-wrap gap-2">
          {isOwner && <Link href={`/rooms/${id}/edit`} className="rounded-xl bg-panel-2 px-4 py-2.5 font-semibold hover:bg-line">Edit room</Link>}
          {isOwner && <Button variant="ghost" onClick={() => setDialog("transfer")}>Change Ownership</Button>}
          <Button variant={isOwner ? "danger" : "ghost"} onClick={() => setDialog("leave")}>🗑 {isOwner ? "Leave / Delete" : "Leave"}</Button>
        </div>
      </Card>

      {removing && <ConfirmDialog danger title="Remove member?" confirmLabel="Remove" message={`@${removing.username} will be removed from “${r.title}” and notified.`}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => { const x = await call(`${base}/members/${removing.id}`, "DELETE"); if (!x.ok) setError(x.error!); setRemoving(null); load(); }} />}
      {dialog === "transfer" && <PickMemberDialog title="Change ownership" danger url={`${base}/members`} confirmLabel="Transfer"
        description="Ownership transfers immediately. They can't decline, and you become a regular member."
        onConfirm={async (userId) => { const x = await call(`${base}/transfer`, "POST", { userId }); if (!x.ok) return x.error; setDialog(null); load(); }} onClose={() => setDialog(null)} />}
      {dialog === "invite" && <PickMemberDialog title="Invite users" url={`${base}/invite-candidates`} confirmLabel="Send invite"
        description="Search by username. With no search, people who previously requested this room are shown. They'll be notified and the room reappears in their feed; normal approval still applies."
        onConfirm={async (userId) => { const x = await call(`${base}/invitations`, "POST", { userId }); if (!x.ok) return x.error; setDialog(null); load(); }} onClose={() => setDialog(null)} />}
      {dialog === "leave" && <LeaveRoomDialog room={{ id, title: r.title }} isOwner={!!isOwner} onClose={() => setDialog(null)} onDone={() => router.push(isOwner ? "/rooms/mine" : "/rooms/joined")} />}
    </div>
  );
}
