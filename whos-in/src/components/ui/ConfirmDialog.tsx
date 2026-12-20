"use client";
import { Button } from "./Button";
import { Card } from "./Card";

export function Modal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose} role="dialog" aria-modal="true">
      <Card className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>{children}</Card>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = "Confirm", danger, error, busy, onConfirm, onCancel }: {
  title: string; message: string; confirmLabel?: string; danger?: boolean; error?: string; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal onClose={onCancel}>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <p className="mb-4 text-sm text-slate-300">{message}</p>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
