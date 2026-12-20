"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/ConfirmDialog";
import { PickMemberDialog } from "@/components/ui/PickMemberDialog";
import { call } from "@/lib/api";

export type LeaveTarget = { id: string; name: string; role: "owner" | "co_owner" | "member" };

/** Members: simple confirm. Owner: choose between "Leave" (transfer ownership) and "Leave and Delete". */
export function LeaveCommunityDialog({ community, onClose, onDone }: { community: LeaveTarget; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<"choose" | "pick" | "delete" | "simple">(community.role === "owner" ? "choose" : "simple");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/api/communities/${community.id}`;

  async function run(method: string, url: string, body?: unknown) {
    setBusy(true); setError("");
    const r = await call(url, method, body);
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Failed"); return r.error; }
    onDone();
  }

  if (step === "simple")
    return <ConfirmDialog danger title="Leave community?" confirmLabel="Leave" error={error} busy={busy}
      message={`You will be removed from “${community.name}”. The community itself is not deleted.`}
      onCancel={onClose} onConfirm={() => run("POST", `${base}/leave`)} />;

  if (step === "pick")
    return <PickMemberDialog title="Choose the new admin" url={`${base}/members`} confirmLabel="Transfer & leave"
      description="Ownership transfers immediately. They don't need to accept and can't decline."
      onConfirm={(userId) => run("POST", `${base}/leave`, { newOwnerId: userId })} onClose={onClose} />;

  if (step === "delete")
    return <ConfirmDialog danger title="Delete community?" confirmLabel="Delete permanently" error={error} busy={busy}
      message={`“${community.name}” and ALL of its rooms will be permanently deleted. This cannot be undone.`}
      onCancel={onClose} onConfirm={() => run("DELETE", base)} />;

  return (
    <Modal onClose={onClose}>
      <h2 className="mb-1 text-lg font-bold">Leave “{community.name}”</h2>
      <p className="mb-4 text-sm text-slate-300">You are the creator. What would you like to do?</p>
      <div className="flex flex-col gap-2">
        <Button variant="ghost" onClick={() => setStep("pick")}>Leave Community</Button>
        <Button variant="danger" onClick={() => setStep("delete")}>Leave and Delete Community</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
