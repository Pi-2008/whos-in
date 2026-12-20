"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { call } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { timeAgo } from "@/lib/timeago";

type Who = { userId: string; username: string; displayName: string; createdAt: string };
type Data = {
  actions: {
    roomRequests: (Who & { id: string; roomId: string; roomTitle: string; full: boolean })[];
    communityRequests: (Who & { id: string; communityName: string })[];
    coCreatorInvites: { id: string; communityName: string; fromName: string; createdAt: string }[];
    friendRequests: (Who & { id: string })[];
    reports: { id: string; reason: string; reporter: string; reported: string; routedTo: string; createdAt: string }[];
  };
  activity: { roomId: string; title: string; messages: number; meetings: number; members: number; total: number; lastMessage: { username: string; body: string } | null }[];
  items: { id: string; icon: string; text: string; href: string | null; unread: boolean; createdAt: string }[];
  unreadCount: number;
};

export function NotificationsList() {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await call<Data>("/api/inbox");
    if (r.ok) setD(r.data); else setError(r.error!);
  }, []);
  usePolling(load, 10000);

  const run = async (key: string, url: string, action: string) => {
    setBusy(key); setError("");
    const r = await call(url, "POST", { action });
    if (!r.ok) setError(r.error ?? "Something went wrong");
    setBusy(null); load();
  };
  const markRead = async (body: { all?: boolean; ids?: string[] }) => { await call("/api/inbox", "POST", body); load(); };

  if (!d) return <p className="text-slate-400">{error || "Loading…"}</p>;
  const a = d.actions;
  const nActions = a.roomRequests.length + a.communityRequests.length + a.coCreatorInvites.length + a.friendRequests.length + a.reports.length;
  const unreadItems = d.items.filter((i) => i.unread).length;
  const Btns = ({ k, url, yes, no, disabled }: { k: string; url: string; yes: [string, string]; no: [string, string]; disabled?: boolean }) => (
    <div className="flex shrink-0 gap-2">
      <Button className="px-3 py-1 text-sm" disabled={disabled || busy === k} onClick={() => run(k, url, yes[0])}>{yes[1]}</Button>
      <Button variant="ghost" className="px-3 py-1 text-sm" disabled={disabled || busy === k} onClick={() => run(k, url, no[0])}>{no[1]}</Button>
    </div>
  );
  const Row = ({ children }: { children: React.ReactNode }) => <li className="flex flex-wrap items-center gap-3 rounded-xl bg-panel-2 p-3">{children}</li>;
  const User = ({ w }: { w: Who }) => <Link href={`/people/${w.username}`} className="font-semibold hover:underline">{w.displayName} <span className="font-normal text-slate-400">@{w.username}</span></Link>;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">Notifications <UnreadBadge n={d.unreadCount} className="h-6 min-w-6 text-xs" /></h1>
        {unreadItems > 0 && <Button variant="ghost" className="px-3 py-1.5 text-sm" onClick={() => markRead({ all: true })}>Mark all read</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {nActions > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Needs your action ({nActions})</h2>
          <ul className="space-y-2">
            {a.roomRequests.map((r) => (
              <Row key={r.id}>
                <div className="min-w-0 flex-1 text-sm">
                  <div><User w={r} /> wants to join <Link href={`/rooms/${r.roomId}`} className="font-semibold text-accent-2 hover:underline">“{r.roomTitle}”</Link></div>
                  <div className="text-xs text-slate-400">{timeAgo(r.createdAt)}{r.full && " · Room is full — you can decide once a spot opens up"}</div>
                </div>
                <Btns k={r.id} url={`/api/room-requests/${r.id}`} yes={["approve", "Accept"]} no={["reject", "Reject"]} disabled={r.full} />
              </Row>
            ))}
            {a.communityRequests.map((r) => (
              <Row key={r.id}>
                <div className="min-w-0 flex-1 text-sm"><div><User w={r} /> wants to join <span className="font-semibold">🌐 {r.communityName}</span></div><div className="text-xs text-slate-400">{timeAgo(r.createdAt)}</div></div>
                <Btns k={r.id} url={`/api/inbox/community-requests/${r.id}`} yes={["approve", "Accept"]} no={["reject", "Reject"]} />
              </Row>
            ))}
            {a.coCreatorInvites.map((i) => (
              <Row key={i.id}>
                <div className="min-w-0 flex-1 text-sm"><div><span className="font-semibold">@{i.fromName}</span> wants you to be co-creator of <span className="font-semibold">🌐 {i.communityName}</span></div><div className="text-xs text-slate-400">{timeAgo(i.createdAt)}</div></div>
                <Btns k={i.id} url={`/api/inbox/invitations/${i.id}`} yes={["accept", "Accept"]} no={["decline", "Decline"]} />
              </Row>
            ))}
            {a.friendRequests.map((f) => (
              <Row key={f.id}>
                <div className="min-w-0 flex-1 text-sm"><div><User w={f} /> sent you a friend request</div><div className="text-xs text-slate-400">{timeAgo(f.createdAt)}</div></div>
                <Btns k={f.id} url={`/api/friends/${f.id}`} yes={["accept", "Accept"]} no={["decline", "Decline"]} />
              </Row>
            ))}
            {a.reports.map((r) => (
              <Row key={r.id}>
                <div className="min-w-0 flex-1 text-sm"><div>🚩 <span className="font-semibold">@{r.reporter}</span> reported <span className="font-semibold">@{r.reported}</span></div>
                  <div className="text-xs text-slate-400">{r.reason} · {r.routedTo === "platform" ? "platform review" : "community report"} · {timeAgo(r.createdAt)}</div></div>
              </Row>
            ))}
          </ul>
        </Card>
      )}

      {d.activity.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Room activity</h2>
          <ul className="space-y-2">
            {d.activity.map((r) => (
              <li key={r.roomId}>
                <Link href={`/rooms/${r.roomId}`} className="flex items-center gap-3 rounded-xl bg-panel-2 p-3 hover:bg-line">
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-semibold">{r.title}</div>
                    <div className="truncate text-xs text-slate-300">
                      {[r.messages && `💬 ${r.messages} new message${r.messages > 1 ? "s" : ""}`, r.meetings && `📅 ${r.meetings} new meeting${r.meetings > 1 ? "s" : ""}`, r.members && `👋 ${r.members} new member${r.members > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <UnreadBadge n={r.total} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-bold">Updates</h2>
        {d.items.length === 0 ? <p className="text-sm text-slate-400">{nActions + d.activity.length === 0 ? "You're all caught up 🎉" : "No other updates."}</p> : (
          <ul className="space-y-2">
            {d.items.map((n) => {
              const body = (
                <>
                  <span aria-hidden className="text-lg">{n.icon}</span>
                  <div className="min-w-0 flex-1 text-sm"><div className={n.unread ? "font-semibold" : "text-slate-300"}>{n.text}</div><div className="text-xs text-slate-400">{timeAgo(n.createdAt)}</div></div>
                  {n.unread && <span aria-label="unread" className="h-2.5 w-2.5 shrink-0 rounded-full bg-ok" />}
                </>
              );
              const cls = "flex items-center gap-3 rounded-xl bg-panel-2 p-3";
              return <li key={n.id}>{n.href
                ? <Link href={n.href} onClick={() => n.unread && markRead({ ids: [n.id] })} className={`${cls} hover:bg-line`}>{body}</Link>
                : <button type="button" onClick={() => n.unread && markRead({ ids: [n.id] })} className={`${cls} w-full text-left`}>{body}</button>}</li>;
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
