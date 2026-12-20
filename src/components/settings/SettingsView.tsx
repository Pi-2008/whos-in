"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { inputCls } from "@/components/profile/ui";

type S = {
  account: { username: string; email: string; isPremium: boolean; status: "active" | "deletion_requested" | "deleted"; deletionRequestedAt: string | null; createdAt: string; isAdmin: boolean };
  privacy: { contactVisibility: "friends" | "nobody"; allowFriendRequests: boolean; discoverable: boolean };
};
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-panel-2 p-3">
      <div className="min-w-0 flex-1"><div className="font-semibold">{label}</div><div className="text-xs text-slate-400">{hint}</div></div>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[var(--color-accent,#7c3aed)]" />
    </label>
  );
}

export function SettingsView() {
  const router = useRouter();
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState("");
  const [canModerate, setCanModerate] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [who, setWho] = useState("");
  const load = useCallback(async () => {
    const r = await call<S>("/api/settings");
    if (r.ok) setS(r.data); else setError(r.error!);
  }, []);
  useEffect(() => { load(); call("/api/admin/overview").then((r) => setCanModerate(r.ok)); }, [load]);

  const patch = async (body: Partial<S["privacy"]>) => {
    if (!s) return; setError("");
    setS({ ...s, privacy: { ...s.privacy, ...body } }); // optimistic
    const r = await call("/api/settings", "PATCH", body);
    if (!r.ok) { setError(r.error!); load(); }
  };
  const deletion = async (method: "POST" | "DELETE") => {
    const r = await call("/api/account/deletion", method);
    setConfirm(false); if (!r.ok) setError(r.error!); load();
  };
  if (!s) return <p className={error ? "text-danger" : "text-slate-400"}>{error || "Loading…"}</p>;
  const a = s.account, pending = a.status === "deletion_requested";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <Card>
        <h2 className="mb-2 font-bold">Account</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-400">Username</dt><dd>@{a.username}</dd>
          <dt className="text-slate-400">Email</dt><dd className="truncate">{a.email}</dd>
          <dt className="text-slate-400">Member since</dt><dd>{day(a.createdAt)}</dd>
          <dt className="text-slate-400">Plan</dt><dd>{a.isPremium ? "💎 Premium — your rooms get discovery priority" : "Free"}</dd>
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/profile" className="rounded-xl bg-panel-2 px-4 py-2 text-sm font-semibold hover:bg-line">Edit profile</Link>
          {canModerate && <Link href="/admin" className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold hover:brightness-110">🛡 Moderation dashboard</Link>}
        </div>
      </Card>

      <Card className="space-y-2">
        <h2 className="mb-1 font-bold">Privacy</h2>
        <Toggle label="Let friends see my contact info" hint="Turn off to hide it from everyone, including friends and room members." on={s.privacy.contactVisibility === "friends"} onChange={(v) => patch({ contactVisibility: v ? "friends" : "nobody" })} />
        <Toggle label="Accept friend requests" hint="When off, people can't send you new requests." on={s.privacy.allowFriendRequests} onChange={(v) => patch({ allowFriendRequests: v })} />
        <Toggle label="Appear in user search" hint="When off, people can only find you through your profile link or shared rooms." on={s.privacy.discoverable} onChange={(v) => patch({ discoverable: v })} />
      </Card>

      <Card>
        <h2 className="mb-1 font-bold">Moderation &amp; reporting</h2>
        <p className="mb-3 text-sm text-slate-300">Messages, profiles and descriptions are automatically filtered for inappropriate language. Names and titles with such language are rejected; other text is censored with ****.</p>
        <p className="mb-2 text-sm text-slate-300">To report someone, open their profile and choose <span className="font-semibold">Report this account</span>.</p>
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Username to look up…" value={who} maxLength={24} aria-label="Username" onChange={(e) => setWho(e.target.value.replace(/^@/, ""))} onKeyDown={(e) => e.key === "Enter" && who.trim() && router.push(`/people/${who.trim()}`)} />
          <Button variant="ghost" disabled={!who.trim()} onClick={() => router.push(`/people/${who.trim()}`)}>Open profile</Button>
        </div>
      </Card>

      <Card className={cn("border border-danger/40")}>
        <h2 className="mb-1 font-bold text-danger">Delete account</h2>
        {pending ? (
          <>
            <p className="mb-3 text-sm text-slate-300">Deletion requested{a.deletionRequestedAt ? ` on ${day(a.deletionRequestedAt)}` : ""}. A platform administrator will delete your account. Until then you can change your mind.</p>
            <Button variant="ghost" onClick={() => deletion("DELETE")}>Cancel deletion request</Button>
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-300">Ask an administrator to permanently delete your account, profile, messages and friendships. Rooms and communities you own are handed to their longest-standing member (or deleted if nobody else is in them). This can&apos;t be undone once processed.</p>
            {confirm ? (
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm">Request deletion?</span><Button variant="danger" onClick={() => deletion("POST")}>Yes, request deletion</Button><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button></div>
            ) : <Button variant="danger" onClick={() => setConfirm(true)}>Request account deletion</Button>}
          </>
        )}
      </Card>
    </div>
  );
}
