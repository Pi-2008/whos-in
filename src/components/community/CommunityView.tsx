"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PickMemberDialog } from "@/components/ui/PickMemberDialog";
import { CommunityAvatar } from "./CommunityAvatar";
import { LeaveCommunityDialog } from "./LeaveCommunityDialog";
import { call } from "@/lib/api";

type Role = "owner" | "co_owner" | "member";
type Detail = {
  community: { id: string; name: string; description: string; logoUrl: string | null; memberCount: number };
  myRole: Role; pendingCount: number;
  members: { id: string; username: string; displayName: string; role: Role }[];
};
type Req = { id: string; username: string; displayName: string; createdAt: string };
const ROLE_LABEL: Record<Role, string> = { owner: "Owner", co_owner: "Co-creator", member: "Member" };

export function CommunityView({ id }: { id: string }) {
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<null | "cocreator" | "transfer" | "stepdown" | "delete" | "leave">(null);
  const base = `/api/communities/${id}`;
  const isAdmin = d?.myRole === "owner" || d?.myRole === "co_owner";

  const load = useCallback(async () => {
    const r = await call<Detail>(base);
    if (!r.ok) return setError(r.error!);
    setD(r.data);
    if (r.data.myRole !== "member") {
      const q = await call<{ requests: Req[] }>(`${base}/requests`);
      if (q.ok) setReqs(q.data.requests);
    }
  }, [base]);
  useEffect(() => { load(); }, [load]);

  async function decide(rid: string, action: "approve" | "reject") {
    const r = await call(`/api/community-requests/${rid}`, "POST", { action });
    if (!r.ok) setError(r.error!);
    load();
  }
  const act = (path: string, body: unknown) => async (): Promise<string | void> => {
    const r = await call(`${base}/${path}`, "POST", body);
    if (!r.ok) return r.error;
    setDialog(null); load();
  };

  if (error && !d) return <Card className="mx-auto max-w-md text-danger">{error}</Card>;
  if (!d) return <p className="text-slate-400">Loading…</p>;
  const { community: c } = d;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card className="flex items-center gap-4">
        <CommunityAvatar name={c.name} logoUrl={c.logoUrl} size={72} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{c.name}</h1>
          <p className="text-sm text-slate-400">{c.memberCount} member{c.memberCount === 1 ? "" : "s"} · you are {ROLE_LABEL[d.myRole].toLowerCase()}</p>
          {c.description && <p className="mt-1 text-slate-300">{c.description}</p>}
        </div>
      </Card>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {isAdmin && (
        <Card>
          <h2 className="mb-3 font-bold">Membership requests {reqs.length > 0 && <span className="ml-1 rounded-full bg-ok px-2 py-0.5 text-xs text-white">{reqs.length}</span>}</h2>
          {reqs.length === 0 ? <p className="text-sm text-slate-400">No pending requests.</p> : (
            <ul className="space-y-2">
              {reqs.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-xl bg-panel-2 p-3">
                  <div className="min-w-0 flex-1"><span className="font-semibold">{r.displayName}</span> <span className="text-sm text-slate-400">@{r.username}</span></div>
                  <Button onClick={() => decide(r.id, "approve")}>Accept</Button>
                  <Button variant="ghost" onClick={() => decide(r.id, "reject")}>Reject</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-bold">Members ({d.members.length})</h2>
        <ul className="space-y-1">
          {d.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-lg bg-panel-2 px-3 py-2">
              <span><span className="font-semibold">{m.displayName}</span> <span className="text-sm text-slate-400">@{m.username}</span></span>
              <span className="text-xs text-accent-2">{m.role !== "member" && ROLE_LABEL[m.role]}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-3 font-bold">Community settings</h2>
        <div className="flex flex-wrap gap-2">
          {isAdmin && <Button variant="ghost" onClick={() => setDialog("cocreator")}>Add co-creator</Button>}
          {d.myRole === "owner" && <Button variant="ghost" onClick={() => setDialog("transfer")}>Change Ownership</Button>}
          {d.myRole === "co_owner" && <Button variant="ghost" onClick={() => setDialog("stepdown")}>Step down as creator</Button>}
          <Button variant="ghost" onClick={() => setDialog("leave")}>Leave</Button>
          {d.myRole === "owner" && <Button variant="danger" onClick={() => setDialog("delete")}>Delete community</Button>}
        </div>
      </Card>

      {dialog === "cocreator" && <PickMemberDialog title="Add co-creator" description="They'll receive an invitation and must accept." url={`${base}/members?roles=member`}
        confirmLabel="Send invitation" onConfirm={(userId) => act("co-creator", { userId })()} onClose={() => setDialog(null)} />}
      {dialog === "transfer" && <PickMemberDialog title="Change ownership" danger description="Ownership transfers immediately. They can't decline, and you become a regular member."
        url={`${base}/members`} confirmLabel="Transfer" onConfirm={(userId) => act("transfer", { userId })()} onClose={() => setDialog(null)} />}
      {dialog === "stepdown" && <ConfirmDialog title="Step down as creator?" message="You'll become a regular member." confirmLabel="Step down"
        onCancel={() => setDialog(null)} onConfirm={() => act("step-down", {})()} />}
      {dialog === "delete" && <ConfirmDialog danger title="Delete community?" confirmLabel="Delete permanently"
        message={`“${c.name}” and ALL of its rooms will be permanently deleted. This cannot be undone.`} onCancel={() => setDialog(null)}
        onConfirm={async () => { const r = await call(base, "DELETE"); if (r.ok) router.push("/communities"); else setError(r.error!), setDialog(null); }} />}
      {dialog === "leave" && <LeaveCommunityDialog community={{ id, name: c.name, role: d.myRole }} onClose={() => setDialog(null)} onDone={() => router.push("/communities")} />}
    </div>
  );
}
