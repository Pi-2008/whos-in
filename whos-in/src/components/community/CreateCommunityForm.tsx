"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { CommunityAvatar } from "./CommunityAvatar";
import { call } from "@/lib/api";
import { resizeToDataUrl } from "@/lib/image";

export function CreateCommunityForm() {
  const router = useRouter();
  const [logo, setLogo] = useState<string>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const r = await call<{ id: string }>("/api/communities", "POST", { name: f.name, description: f.description, passcode: f.passcode, logoUrl: logo });
    setBusy(false);
    if (!r.ok) return setError(r.error!);
    router.push(`/communities/${r.data.id}`);
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Create Community</h1>
      <Card>
        <form onSubmit={submit} className="space-y-3">
          <div className="flex items-center gap-3">
            <CommunityAvatar name={name || "?"} logoUrl={logo} size={64} />
            <label className="cursor-pointer text-sm text-accent-2 hover:underline">
              Upload logo (optional)
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setLogo(await resizeToDataUrl(f)); }} />
            </label>
          </div>
          <Field label="Community name" name="name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <label className="block text-sm">
            <span className="mb-1 block text-slate-300">Description</span>
            <textarea name="description" maxLength={500} rows={3} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white focus:border-accent" />
          </label>
          <Field label="Passcode (people need it to request to join)" name="passcode" type="password" required minLength={4} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Create</Button>
        </form>
      </Card>
    </div>
  );
}
