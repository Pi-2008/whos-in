"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/ConfirmDialog";
import { PickMemberDialog } from "@/components/ui/PickMemberDialog";
import { call } from "@/lib/api";

/** Owner: choose "Leave Room" (transfer ownership) or "Leave and Delete Room". Others: simple confirm. */
export function LeaveRoomDialog({ room, isOwner, onClose, onDone }: { room: { id: string; title: string }; isOwner: boolean; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<"choose" | "pick" | "delete" | "simple">(isOwner ? "choose" : "simple");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/api/rooms/${room.id}`;

  async function run(method: string, url: string, body?: unknown) {
    setBusy(true); setError("");
    const r = await call(url, method, body);
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Failed"); return r.error; }
    onDone();
  }

  if (step === "simple")
    return <ConfirmDialog danger title="Leave room?" confirmLabel="Leave" error={error} busy={busy}
      message={`You will be removed from “${room.title}”. The room itself is not deleted.`} onCancel={onClose} onConfirm={() => run("POST", `${base}/leave`)} />;
  if (step === "pick")
    return <PickMemberDialog title="Choose the new owner" url={`${base}/members`} confirmLabel="Transfer & leave"
      description="Ownership transfers immediately. They don't need to accept and can't decline."
      onConfirm={(userId) => run("POST", `${base}/leave`, { newOwnerId: userId })} onClose={onClose} />;
  if (step === "delete")
    return <ConfirmDialog danger title="Delete room?" confirmLabel="Delete permanently" error={error} busy={busy}
      message={`“${room.title}” will be permanently deleted for everyone. This cannot be undone.`} onCancel={onClose} onConfirm={() => run("DELETE", base)} />;
  return (
    <Modal onClose={onClose}>
      <h2 className="mb-1 text-lg font-bold">Leave “{room.title}”</h2>
      <p className="mb-4 text-sm text-slate-300">You are the creator. What would you like to do?</p>
      <div className="flex flex-col gap-2">
        <Button variant="ghost" onClick={() => setStep("pick")}>Leave Room</Button>
        <Button variant="danger" onClick={() => setStep("delete")}>Leave and Delete Room</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
