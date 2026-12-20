"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { call } from "@/lib/api";
import { inputCls } from "./ui";

const REASONS: [string, string][] = [["harassment", "Harassment or bullying"], ["spam", "Spam or scams"], ["inappropriate_content", "Inappropriate content"], ["impersonation", "Impersonation"], ["unsafe_behavior", "Unsafe behaviour"], ["other", "Something else"]];
type Shared = { id: string; name: string; visibility: "public" | "private" };

/** Report an account. Private communities' reports go to that community's admins; everything else goes to platform administrators. */
export function ReportDialog({ userId, username, shared, onClose }: { userId: string; username: string; shared: Shared[]; onClose: () => void }) {
  const [reason, setReason] = useState("harassment");
  const [details, setDetails] = useState("");
  const [to, setTo] = useState(""); // "" = platform
  const [state, setState] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await call<{ routedTo: string }>("/api/reports", "POST", { reportedUserId: userId, reason, details, ...(to ? { communityId: to } : {}) });
    setBusy(false);
    setState(r.ok ? { ok: true, t: r.data.routedTo === "community_admin" ? "Thanks — the community admins have been notified." : "Thanks — platform administrators will review your report." } : { ok: false, t: r.error! });
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Report @${username}`} onClick={(e) => e.stopPropagation()} className="my-auto w-full max-w-md space-y-3 rounded-2xl bg-panel p-5">
        <h2 className="text-lg font-bold">Report @{username}</h2>
        {state?.ok ? <><p role="status" className="text-ok">{state.t}</p><Button onClick={onClose}>Close</Button></> : (
          <>
            <label className="block text-sm">Reason<select className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            {shared.length > 0 && (
              <label className="block text-sm">Send to<select className={`${inputCls} mt-1`} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Platform administrators</option>
                {shared.map((c) => <option key={c.id} value={c.id}>{c.name} {c.visibility === "private" ? "— community admins" : "— platform administrators"}</option>)}
              </select></label>
            )}
            <label className="block text-sm">Details <span className="text-slate-400">(optional)</span><textarea className={`${inputCls} mt-1 min-h-20`} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
            <p className="text-xs text-slate-400">Reports are reviewed by a person. Reporting never bans an account automatically.</p>
            {state && <p role="alert" className="text-sm text-danger">{state.t}</p>}
            <div className="flex gap-2"><Button variant="danger" onClick={submit} disabled={busy}>{busy ? "Sending…" : "Submit report"}</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>
          </>
        )}
      </div>
    </div>
  );
}
