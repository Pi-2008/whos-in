"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { call } from "@/lib/api";

type N = { id: string; type: string; payload: Record<string, string>; createdAt: string; requestStatus?: string; full?: boolean };

/** Minimal feed so room requests can be handled from Notifications. The full experience arrives in Phase 7. */
function text(n: N): React.ReactNode {
  const p = n.payload, room = <b>{p.roomTitle}</b>;
  switch (n.type) {
    case "room_join_request": return <><b>@{p.requesterName}</b> wants to join {room}</>;
    case "room_join_accepted": return <>You&apos;re in {room} 🎉</>;
    case "room_join_rejected": return <>You&apos;re not in {room}</>;
    case "room_request_expired": return <>{room} filled up before your request was approved</>;
    case "room_invite": return <><b>@{p.inviterName}</b> invited you to join {room}</>;
    case "room_reopened": return <>A room you previously requested to join has opened up again: {room}</>;
    case "room_removed": return <>You were removed from {room}</>;
    case "room_deleted": return <>{room} was deleted</>;
    case "room_ownership_transferred": return <><b>@{p.fromName}</b> made you the owner of {room}</>;
    case "community_join_request": return <><b>@{p.requesterName}</b> wants to join the community <b>{p.communityName}</b></>;
    case "community_join_accepted": return <>You&apos;re in <b>{p.communityName}</b></>;
    case "community_join_rejected": return <>You&apos;re not in <b>{p.communityName}</b></>;
    case "community_deleted": return <><b>{p.communityName}</b> was deleted</>;
    case "co_creator_invite": return <><b>@{p.inviterName}</b> wants you to be co-creator of <b>{p.communityName}</b></>;
    case "community_ownership_transferred": return <><b>@{p.fromName}</b> made you the owner of <b>{p.communityName}</b></>;
    default: return <>{n.type.replace(/_/g, " ")}</>;
  }
}

export function NotificationsList() {
  const [items, setItems] = useState<N[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await call<{ notifications: N[] }>("/api/notifications");
    if (r.ok) setItems(r.data.notifications); else setError(r.error!);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function decide(requestId: string, action: "approve" | "reject") {
    setError("");
    const r = await call(`/api/room-requests/${requestId}`, "POST", { action });
    if (!r.ok) setError(r.error!);
    load();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-bold">Notifications</h1>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {!items ? <p className="text-slate-400">Loading…</p> : items.length === 0 ? <Card>No notifications yet.</Card> : (
        <ul className="space-y-2">
          {items.map((n) => (
            <li key={n.id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1 text-sm">
                  {text(n)}
                  <div className="text-xs text-slate-500">{new Date(n.createdAt).toLocaleString()}</div>
                </div>
                {n.type === "room_join_request" && (n.requestStatus === "pending" ? (
                  <>
                    <Button disabled={n.full} title={n.full ? "Room is full" : undefined} onClick={() => decide(n.payload.requestId, "approve")}>Accept</Button>
                    <Button variant="ghost" disabled={n.full} onClick={() => decide(n.payload.requestId, "reject")}>Reject</Button>
                    <Link href={`/rooms/${n.payload.roomId}`} className="text-xs text-accent-2 hover:underline">View room</Link>
                  </>
                ) : <span className="text-xs capitalize text-slate-400">{n.requestStatus === "gone" ? "room deleted" : n.requestStatus}</span>)}
                {["room_join_accepted", "room_ownership_transferred"].includes(n.type) && <Link href={`/rooms/${n.payload.roomId}`} className="text-xs text-accent-2 hover:underline">Open room</Link>}
                {["room_invite", "room_reopened"].includes(n.type) && <Link href="/rooms/join" className="text-xs text-accent-2 hover:underline">Find it in Discover</Link>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
