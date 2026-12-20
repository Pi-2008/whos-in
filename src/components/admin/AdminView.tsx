"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { call } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { timeAgo } from "@/lib/timeago";
import { inputCls } from "@/components/profile/ui";

type Report = { id: string; reason: string; details: string; status: "open" | "reviewed" | "dismissed" | "actioned"; routedTo: "platform" | "community_admin"; createdAt: string; reporter: string; reported: string; communityName: string | null };
type Data = { isPlatformAdmin: boolean; reports: Report[]; deletions: { id: string; username: string; email: string; requestedAt: string | null }[] };
type U = { id: string; username: string; isPremium: boolean; status: string };

export function AdminView() {
  const [d, setD] = useState<Data | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<U[] | null>(null);

  const load = useCallback(async () => {
    const r = await call<Data>("/api/admin/overview");
    if (r.ok) setD(r.data); else if (r.error === "Administrators only") setDenied(true); else setError(r.error!);
  }, []);
  usePolling(load, 20000);
  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>) => { setError(""); const r = await fn(); if (!r.ok) setError(r.error ?? "Something went wrong"); setConfirm(null); load(); if (users) search(); };
  const search = async () => { const r = await call<{ users: U[] }>(`/api/admin/users-search?q=${encodeURIComponent(q.trim())}`); if (r.ok) setUsers(r.data.users); else setError(r.error!); };

  if (denied) return <Card className="mx-auto max-w-md text-center"><p className="mb-2">You don&apos;t have access to this page.</p><Link href="/settings" className="text-accent-2 hover:underline">Back to settings</Link></Card>;
  if (!d) return <p className="text-slate-400">{error || "Loading…"}</p>;
  const reports = d.reports.filter((r) => showAll || r.status === "open");

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Moderation</h1>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Reports ({d.reports.filter((r) => r.status === "open").length} open)</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show handled</label>
        </div>
        <p className="mb-3 text-xs text-slate-400">Reports never ban accounts automatically — review each one yourself.</p>
        {reports.length === 0 ? <p className="text-sm text-slate-400">Nothing to review 🎉</p> : (
          <ul className="space-y-2">{reports.map((r) => (
            <li key={r.id} className="rounded-xl bg-panel-2 p-3 text-sm">
              <div><Link href={`/people/${r.reporter}`} className="font-semibold hover:underline">@{r.reporter}</Link> reported <Link href={`/people/${r.reported}`} className="font-semibold hover:underline">@{r.reported}</Link></div>
              <div className="text-xs text-slate-400">{r.reason.replace(/_/g, " ")} · {r.communityName ? `🌐 ${r.communityName}` : "platform"} · {timeAgo(r.createdAt)} · <span className="font-semibold">{r.status}</span></div>
              {r.details && <p className="mt-1 whitespace-pre-wrap text-slate-300">{r.details}</p>}
              {r.status === "open" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {([["reviewed", "Mark reviewed"], ["actioned", "Action taken"], ["dismissed", "Dismiss"]] as const).map(([st, l]) => (
                    <Button key={st} variant="ghost" className="px-3 py-1 text-sm" onClick={() => run(() => call(`/api/admin/reports/${r.id}`, "PATCH", { status: st }))}>{l}</Button>
                  ))}
                </div>
              )}
            </li>
          ))}</ul>
        )}
      </Card>

      {d.isPlatformAdmin && (
        <>
          <Card>
            <h2 className="mb-2 font-bold">Account deletion requests ({d.deletions.length})</h2>
            {d.deletions.length === 0 ? <p className="text-sm text-slate-400">No pending requests.</p> : (
              <ul className="space-y-2">{d.deletions.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-panel-2 p-3 text-sm">
                  <div className="min-w-0 flex-1"><div className="font-semibold">@{u.username}</div><div className="truncate text-xs text-slate-400">{u.email}{u.requestedAt && ` · requested ${timeAgo(u.requestedAt)}`}</div></div>
                  {confirm === u.id ? (
                    <><Button variant="danger" className="px-3 py-1 text-sm" onClick={() => run(() => call(`/api/admin/users/${u.id}`, "DELETE"))}>Delete permanently</Button><Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => setConfirm(null)}>Cancel</Button></>
                  ) : <Button variant="danger" className="px-3 py-1 text-sm" onClick={() => setConfirm(u.id)}>Delete account</Button>}
                </li>
              ))}</ul>
            )}
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">Premium accounts</h2>
            <div className="flex gap-2">
              <input className={inputCls} placeholder="Search username…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && q.trim().length >= 2 && search()} aria-label="Search users" />
              <Button onClick={search} disabled={q.trim().length < 2}>Search</Button>
            </div>
            {users && (users.length === 0 ? <p className="mt-3 text-sm text-slate-400">No users found.</p> : (
              <ul className="mt-3 space-y-2">{users.map((u) => (
                <li key={u.id} className="flex items-center gap-3 rounded-xl bg-panel-2 p-3 text-sm">
                  <span className="min-w-0 flex-1 truncate font-semibold">@{u.username} {u.isPremium && "💎"}</span>
                  <Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => run(() => call(`/api/admin/users/${u.id}/premium`, "POST", { premium: !u.isPremium }))}>{u.isPremium ? "Remove premium" : "Make premium"}</Button>
                </li>
              ))}</ul>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}
