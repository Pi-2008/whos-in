"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { RoomBanner } from "./RoomBanner";
import { BANNERS, DEFAULT_BANNER } from "@/lib/banners";
import { CATEGORIES } from "@/lib/categories";
import { MAX_AUDIO_CHARS } from "@/lib/validators";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";

export type RoomFormValues = {
  title: string; description: string; category: string; attributes: string[]; capacity: number; urgency: "slow" | "immediate"; mode: "online" | "offline"; location: string;
  creatorAbout: string; whatsappLink: string; bannerKey: string; audioUrl: string | null;
  accessType: "public" | "community"; communityId: string;
};
const EMPTY: RoomFormValues = {
  title: "", description: "", category: "", attributes: [], capacity: 4, urgency: "slow", mode: "online", location: "", creatorAbout: "", whatsappLink: "",
  bannerKey: DEFAULT_BANNER, audioUrl: null, accessType: "public", communityId: "",
};

const seg = (on: boolean) => cn("flex-1 rounded-xl px-3 py-2 text-sm font-semibold", on ? "bg-accent" : "bg-panel-2 hover:bg-line");
const area = "w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white focus:border-accent";

function readAudio(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const a = new Audio(url);
    a.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (a.duration > 30.5) return reject(new Error("Audio tag must be 30 seconds or shorter"));
      const fr = new FileReader();
      fr.onload = () => {
        const data = String(fr.result);
        data.length > MAX_AUDIO_CHARS ? reject(new Error("Audio file is too large (max ~1 MB)")) : resolve(data);
      };
      fr.onerror = () => reject(new Error("Couldn't read that file"));
      fr.readAsDataURL(file);
    };
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't a playable audio file")); };
  });
}

/** Shared by Create Room and Room settings → Edit. Access type is fixed after creation. */
export function RoomForm({ roomId, initial }: { roomId?: string; initial?: Partial<RoomFormValues> }) {
  const router = useRouter();
  const editing = !!roomId;
  const [v, setV] = useState<RoomFormValues>({ ...EMPTY, ...initial });
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof RoomFormValues>(k: K, val: RoomFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  useEffect(() => {
    call<{ communities: { id: string; name: string }[] }>("/api/communities?scope=joined").then((r) => r.ok && setCommunities(r.data.communities));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (v.accessType === "community" && !v.communityId) return setError("Select a community for this room");
    if (!v.category) return setError("Choose a category");
    setBusy(true);
    const common = {
      title: v.title, description: v.description, category: v.category, attributes: v.attributes, capacity: Number(v.capacity), urgency: v.urgency, mode: v.mode, location: v.location,
      creatorAbout: v.creatorAbout, whatsappLink: v.whatsappLink, bannerKey: v.bannerKey, audioUrl: v.audioUrl,
    };
    const r = editing
      ? await call(`/api/rooms/${roomId}`, "PATCH", common)
      : await call<{ id: string }>("/api/rooms", "POST", { ...common, accessType: v.accessType, communityId: v.accessType === "community" ? v.communityId : undefined });
    setBusy(false);
    if (!r.ok) return setError(r.error!);
    router.push(`/rooms/${editing ? roomId : (r.data as { id: string }).id}`);
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">{editing ? "Edit Room" : "Create Room"}</h1>
      <form onSubmit={submit} className="space-y-4">
        {!editing && (
          <Card>
            <h2 className="mb-2 font-bold">Who can find this room?</h2>
            <div className="flex gap-2">
              <button type="button" className={seg(v.accessType === "public")} onClick={() => set("accessType", "public")}>🌍 Public Room</button>
              <button type="button" className={seg(v.accessType === "community")} onClick={() => set("accessType", "community")}>🌐 Community Room</button>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {v.accessType === "public" ? "Open to everyone using the app and discoverable by all users." : "Discoverable only by members of the community you select."}
            </p>
            {v.accessType === "community" && (
              <label className="mt-3 block text-sm">
                <span className="mb-1 block text-slate-300">Community</span>
                <select value={v.communityId} onChange={(e) => set("communityId", e.target.value)} className={area} required>
                  <option value="">Select a community…</option>
                  {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {communities.length === 0 && <span className="mt-1 block text-xs text-slate-400">You haven&apos;t joined any communities yet.</span>}
              </label>
            )}
          </Card>
        )}

        <Card className="space-y-3">
          <Field label="Room title" value={v.title} onChange={(e) => set("title", e.target.value)} required minLength={3} maxLength={60} />
          <label className="block text-sm">
            <span className="mb-1 block text-slate-300">Description</span>
            <textarea value={v.description} onChange={(e) => set("description", e.target.value)} maxLength={1000} rows={3} className={area} />
          </label>
          <div>
            <span className="mb-1 block text-sm text-slate-300">Category</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <button key={c.key} type="button" aria-pressed={v.category === c.key} onClick={() => set("category", c.key)}
                  className={cn("rounded-xl px-3 py-2 text-left text-sm font-semibold", v.category === c.key ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{c.icon} {c.label}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm text-slate-300">Attributes / tags (up to 6, press Enter to add)</span>
            <input value={tag} maxLength={20} placeholder="e.g. beginner-friendly, weekends"
              onChange={(e) => setTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== ",") return;
                e.preventDefault();
                const x = tag.trim().replace(/,$/, "");
                if (x && v.attributes.length < 6 && !v.attributes.includes(x)) set("attributes", [...v.attributes, x]);
                setTag("");
              }} className={area} />
            {v.attributes.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {v.attributes.map((a) => (
                  <li key={a} className="flex items-center gap-1 rounded-full bg-panel-2 px-3 py-1 text-sm">{a}
                    <button type="button" aria-label={`Remove ${a}`} className="ml-1 text-slate-400 hover:text-white" onClick={() => set("attributes", v.attributes.filter((x) => x !== a))}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Field label="Required number of members (including you)" type="number" min={2} max={500} value={Number.isNaN(v.capacity) ? "" : v.capacity}
            onChange={(e) => set("capacity", e.target.value === "" ? (NaN as number) : Number(e.target.value))} required />
          <div>
            <span className="mb-1 block text-sm text-slate-300">Urgency</span>
            <div className="flex gap-2">
              <button type="button" className={seg(v.urgency === "slow")} onClick={() => set("urgency", "slow")}>🐢 Slow</button>
              <button type="button" className={seg(v.urgency === "immediate")} onClick={() => set("urgency", "immediate")}>⚡ Immediate</button>
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm text-slate-300">Room mode</span>
            <div className="flex gap-2">
              <button type="button" className={seg(v.mode === "online")} onClick={() => set("mode", "online")}>💻 Online</button>
              <button type="button" className={seg(v.mode === "offline")} onClick={() => set("mode", "offline")}>📍 Offline</button>
            </div>
          </div>
          {v.mode === "offline" && <Field label="Location" value={v.location} onChange={(e) => set("location", e.target.value)} required maxLength={120} />}
        </Card>

        <Card>
          <h2 className="mb-2 font-bold">Banner</h2>
          <RoomBanner bannerKey={v.bannerKey} className="mb-3 h-20"><div className="text-lg font-extrabold drop-shadow">{v.title || "Your room title"}</div></RoomBanner>
          <div className="grid grid-cols-4 gap-2">
            {BANNERS.map((b) => (
              <button key={b.key} type="button" onClick={() => set("bannerKey", b.key)} aria-label={b.label} aria-pressed={v.bannerKey === b.key}
                className={cn("grid h-12 place-items-center rounded-lg text-xl", v.bannerKey === b.key && "ring-2 ring-white")} style={{ background: `linear-gradient(135deg, ${b.from}, ${b.to})` }}>{b.emoji}</button>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <div>
            <span className="mb-1 block text-sm text-slate-300">30-second audio tag (optional)</span>
            <input type="file" accept="audio/*" className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-panel-2 file:px-3 file:py-2 file:text-white"
              onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                setError("");
                try { set("audioUrl", await readAudio(f)); } catch (err) { setError((err as Error).message); e.target.value = ""; }
              }} />
            {v.audioUrl && (
              <div className="mt-2 flex items-center gap-2">
                <audio controls src={v.audioUrl} className="h-10 min-w-0 flex-1" />
                <Button type="button" variant="ghost" onClick={() => set("audioUrl", null)}>Remove</Button>
              </div>
            )}
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-300">About the creator</span>
            <textarea value={v.creatorAbout} onChange={(e) => set("creatorAbout", e.target.value)} maxLength={500} rows={2} className={area} />
          </label>
          <Field label="WhatsApp group link (shown only to accepted members)" type="url" placeholder="https://chat.whatsapp.com/…" value={v.whatsappLink} onChange={(e) => set("whatsappLink", e.target.value)} />
        </Card>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" loading={busy} className="flex-1">{editing ? "Save changes" : "Create room"}</Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
