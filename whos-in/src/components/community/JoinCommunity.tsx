"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { CommunityAvatar } from "./CommunityAvatar";
import { call } from "@/lib/api";

type Result = { id: string; name: string; description: string; logoUrl: string | null; memberCount: number; status: "member" | "pending" | null };

export function JoinCommunity() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [selected, setSelected] = useState<Result | null>(null);
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!q.trim()) return void setResults([]);
    const t = setTimeout(async () => {
      const r = await call<{ communities: Result[] }>(`/api/communities?q=${encodeURIComponent(q)}`);
      if (r.ok) setResults(r.data.communities);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function send() {
    if (!selected) return;
    setBusy(true); setError("");
    const r = await call(`/api/communities/${selected.id}/join`, "POST", { passcode });
    setBusy(false);
    if (!r.ok) return setError(r.error!);
    setSent(true);
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Join Community</h1>
      <Card className="space-y-3">
        {!selected && (
          <>
            <Field label="Search communities by name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            <ul className="space-y-2">
              {results.map((c) => (
                <li key={c.id}>
                  <button disabled={c.status !== null} onClick={() => setSelected(c)}
                    className="flex w-full items-center gap-3 rounded-xl bg-panel-2 p-3 text-left hover:bg-line disabled:opacity-60">
                    <CommunityAvatar name={c.name} logoUrl={c.logoUrl} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.name}</span>
                      <span className="block truncate text-xs text-slate-400">{c.memberCount} member{c.memberCount === 1 ? "" : "s"}{c.description && ` · ${c.description}`}</span>
                    </span>
                    {c.status && <span className="text-xs text-accent-2">{c.status === "member" ? "Joined" : "Request pending"}</span>}
                  </button>
                </li>
              ))}
              {q.trim() && results.length === 0 && <li className="text-sm text-slate-400">No communities found.</li>}
            </ul>
          </>
        )}
        {selected && !sent && (
          <>
            <div className="flex items-center gap-3"><CommunityAvatar name={selected.name} logoUrl={selected.logoUrl} size={56} /><div><div className="font-bold">{selected.name}</div><div className="text-sm text-slate-400">{selected.description}</div></div></div>
            <Field label="Passcode" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoFocus />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => { setSelected(null); setPasscode(""); setError(""); }}>Back</Button>
              <Button className="flex-1" loading={busy} disabled={!passcode} onClick={send}>Send join request</Button>
            </div>
          </>
        )}
        {sent && <p className="text-ok">Request sent to “{selected?.name}”. You&apos;ll be added once a creator approves it.</p>}
      </Card>
    </div>
  );
}
