"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/room/Avatar";
import { call } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { inputCls } from "./ui";

type F = { friendshipId: string; id: string; username: string; displayName: string; friendCount: number; level: number };
type Data = { friends: F[]; incoming: F[]; outgoing: F[] };
type Hit = { id: string; username: string; displayName: string; relation: string; friendshipId: string | null };

function Person({ p, children }: { p: { id: string; username: string; displayName: string }; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-panel-2 p-3">
      <Avatar id={p.id} name={p.displayName} />
      <Link href={`/people/${p.username}`} className="min-w-0 flex-1 truncate hover:underline">
        <span className="font-semibold">{p.displayName}</span> <span className="text-sm text-slate-400">@{p.username}</span>
      </Link>
      {children}
    </li>
  );
}

export function FriendsPanel({ onChange }: { onChange?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await call<Data>("/api/friends");
    if (r.ok) setD(r.data); else setError(r.error!);
  }, []);
  usePolling(load, 20000);

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError("");
    const r = await fn();
    if (!r.ok) setError(r.error ?? "Something went wrong");
    setConfirm(null); await load(); if (q.trim().length >= 2) search(); onChange?.();
  };
  const search = async () => {
    const r = await call<{ users: Hit[] }>(`/api/people?q=${encodeURIComponent(q.trim())}`);
    if (r.ok) setHits(r.data.users); else setError(r.error!);
  };
  const add = (id: string) => act(() => call("/api/friends", "POST", { userId: id }));
  const respond = (id: string, action: "accept" | "decline") => act(() => call(`/api/friends/${id}`, "POST", { action }));
  const remove = (id: string) => act(() => call(`/api/friends/${id}`, "DELETE"));

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Card>
        <h2 className="mb-2 font-bold">Add friends</h2>
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Search by username…" value={q} maxLength={24} aria-label="Search users"
            onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setHits(null); }} onKeyDown={(e) => e.key === "Enter" && q.trim().length >= 2 && search()} />
          <Button onClick={search} disabled={q.trim().length < 2}>Search</Button>
        </div>
        {hits && (hits.length === 0 ? <p className="mt-3 text-sm text-slate-400">No users found.</p> : (
          <ul className="mt-3 space-y-2">
            {hits.map((h) => (
              <Person key={h.id} p={h}>
                {h.relation === "none" && <Button className="px-3 py-1 text-sm" onClick={() => add(h.id)}>Add</Button>}
                {h.relation === "incoming" && <Button className="px-3 py-1 text-sm" onClick={() => respond(h.friendshipId!, "accept")}>Accept</Button>}
                {h.relation === "outgoing" && <span className="text-xs text-slate-400">Request sent</span>}
                {h.relation === "friends" && <span className="text-xs text-ok">✓ Friends</span>}
                {h.relation === "declined" && <span className="text-xs text-slate-500">Declined</span>}
              </Person>
            ))}
          </ul>
        ))}
      </Card>

      {d && d.incoming.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Friend requests ({d.incoming.length})</h2>
          <ul className="space-y-2">
            {d.incoming.map((p) => (
              <Person key={p.friendshipId} p={p}>
                <Button className="px-3 py-1 text-sm" onClick={() => respond(p.friendshipId, "accept")}>Accept</Button>
                <Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => respond(p.friendshipId, "decline")}>Decline</Button>
              </Person>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-bold">Your friends {d && `(${d.friends.length})`}</h2>
        {!d ? <p className="text-slate-400">Loading…</p> : d.friends.length === 0 ? <p className="text-sm text-slate-400">No friends yet — search above to add some. Every friend raises your level.</p> : (
          <ul className="space-y-2">
            {d.friends.map((p) => (
              <Person key={p.friendshipId} p={p}>
                <span className="text-xs text-slate-400">⭐ L{p.level} · 👥 {p.friendCount}</span>
                {confirm === p.friendshipId ? (
                  <>
                    <Button variant="danger" className="px-3 py-1 text-sm" onClick={() => remove(p.friendshipId)}>Confirm</Button>
                    <Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => setConfirm(null)}>Cancel</Button>
                  </>
                ) : <Button variant="ghost" className="px-3 py-1 text-sm" aria-label={`Remove ${p.username}`} onClick={() => setConfirm(p.friendshipId)}>Remove</Button>}
              </Person>
            ))}
          </ul>
        )}
      </Card>

      {d && d.outgoing.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Sent requests</h2>
          <ul className="space-y-2">
            {d.outgoing.map((p) => (
              <Person key={p.friendshipId} p={p}><Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => remove(p.friendshipId)}>Cancel</Button></Person>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
