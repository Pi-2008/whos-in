"use client";
import { useEffect, useState } from "react";
import { Button } from "./Button";
import { Modal } from "./ConfirmDialog";
import { call } from "@/lib/api";

export type Person = { id: string; username: string; displayName: string; role?: string };

/** Search-and-select dialog. `url` must accept ?q= and return { members: Person[] }. Reusable for rooms. */
export function PickMemberDialog({ title, description, url, confirmLabel, danger, onConfirm, onClose }: {
  title: string; description?: string; url: string; confirmLabel: string; danger?: boolean;
  onConfirm: (userId: string) => Promise<string | void>; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [picked, setPicked] = useState<Person | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      const sep = url.includes("?") ? "&" : "?";
      const r = await call<{ members: Person[] }>(`${url}${sep}q=${encodeURIComponent(q)}`);
      if (r.ok) setResults(r.data.members);
    }, 200);
    return () => clearTimeout(t);
  }, [q, url]);

  async function confirm() {
    if (!picked) return;
    setBusy(true); setError("");
    const err = await onConfirm(picked.id);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <Modal onClose={onClose}>
      <h2 className="mb-1 text-lg font-bold">{title}</h2>
      {description && <p className="mb-3 text-sm text-slate-300">{description}</p>}
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members by username"
        className="mb-2 w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white focus:border-accent" />
      <ul className="mb-3 max-h-48 space-y-1 overflow-auto">
        {results.map((m) => (
          <li key={m.id}>
            <button onClick={() => setPicked(m)} className={`w-full rounded-lg px-3 py-2 text-left hover:bg-line ${picked?.id === m.id ? "bg-accent/30 ring-1 ring-accent" : "bg-panel-2"}`}>
              <span className="font-semibold">{m.displayName}</span> <span className="text-sm text-slate-400">@{m.username}</span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="px-1 text-sm text-slate-400">No members found.</li>}
      </ul>
      {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? "danger" : "primary"} disabled={!picked} loading={busy} onClick={confirm}>
          {picked ? `${confirmLabel} (@${picked.username})` : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
