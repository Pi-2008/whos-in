"use client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { usePolling } from "@/hooks/usePolling";

type Kind = "zoom" | "meet" | "physical";
type Meeting = { id: string; kind: Kind; title: string; description: string; link: string | null; location: string | null; startsAt: string; past: boolean };
const KINDS: { key: Kind; label: string; icon: string }[] = [{ key: "zoom", label: "Zoom", icon: "🎥" }, { key: "meet", label: "Google Meet", icon: "📹" }, { key: "physical", label: "In person", icon: "📍" }];
const when = (d: string) => new Date(d).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const localNow = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const blank = { kind: "zoom" as Kind, title: "", startsAt: "", link: "", location: "", description: "" };

function Item({ m, canManage, onDelete }: { m: Meeting; canManage: boolean; onDelete: () => void }) {
  const k = KINDS.find((x) => x.key === m.kind)!;
  return (
    <li className={cn("rounded-xl bg-panel-2 p-3", m.past && "opacity-60")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{k.icon} {m.title}</div>
          <div className="text-sm text-accent-2">{when(m.startsAt)}</div>
        </div>
        {canManage && <button onClick={onDelete} aria-label={`Delete ${m.title}`} className="text-slate-400 hover:text-danger">🗑</button>}
      </div>
      {m.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{m.description}</p>}
      <div className="mt-2 text-sm">
        {m.kind === "physical" ? (
          <span>📍 {m.location} · <a className="text-accent-2 hover:underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.location ?? "")}`}>Open in Maps</a></span>
        ) : m.link && !m.past ? (
          <a href={m.link} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg bg-accent px-3 py-1.5 font-semibold hover:brightness-110">Join {k.label}</a>
        ) : null}
      </div>
    </li>
  );
}

export function RoomMeetings({ id }: { id: string }) {
  const [data, setData] = useState<{ canManage: boolean; meetings: Meeting[] } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Meeting | null>(null);
  const base = `/api/rooms/${id}/meetings`;

  const load = useCallback(async () => {
    const r = await call<{ canManage: boolean; meetings: Meeting[] }>(base);
    if (r.ok) setData(r.data); else setError(r.error!);
  }, [base]);
  usePolling(load, 30000);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!f.startsAt) return setError("Choose a date and time");
    setBusy(true);
    const r = await call(base, "POST", {
      kind: f.kind, title: f.title, description: f.description, startsAt: new Date(f.startsAt).toISOString(),
      ...(f.kind === "physical" ? { location: f.location } : { link: f.link }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error!);
    setF(blank); setOpen(false); load();
  }

  if (!data) return <p className="text-slate-400">{error || "Loading…"}</p>;
  const upcoming = data.meetings.filter((m) => !m.past);
  const past = data.meetings.filter((m) => m.past).reverse();

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">Planned meetings</h2>
          {data.canManage && <Button variant={open ? "ghost" : "primary"} className="px-3 py-1.5 text-sm" onClick={() => setOpen(!open)}>{open ? "Close" : "+ Plan a meeting"}</Button>}
        </div>
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        {open && (
          <form onSubmit={create} className="mb-4 space-y-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Meeting type">
              {KINDS.map((k) => (
                <button key={k.key} type="button" aria-pressed={f.kind === k.key} onClick={() => setF({ ...f, kind: k.key })}
                  className={cn("rounded-xl px-3 py-1.5 text-sm font-semibold", f.kind === k.key ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{k.icon} {k.label}</button>
              ))}
            </div>
            <Field label="Title" value={f.title} maxLength={80} required onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Weekly sync" />
            <Field label="Date & time" type="datetime-local" min={localNow()} value={f.startsAt} required onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
            {f.kind === "physical"
              ? <Field label="Location" value={f.location} maxLength={160} required onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Library, 2nd floor study room" />
              : <Field label={f.kind === "zoom" ? "Zoom link" : "Google Meet link"} type="url" value={f.link} maxLength={300} required onChange={(e) => setF({ ...f, link: e.target.value })} placeholder={f.kind === "zoom" ? "https://zoom.us/j/…" : "https://meet.google.com/…"} />}
            <label className="block text-sm"><span className="mb-1 block text-slate-300">Description (optional)</span>
              <textarea value={f.description} maxLength={500} rows={3} onChange={(e) => setF({ ...f, description: e.target.value })}
                className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white focus:border-accent" /></label>
            <Button type="submit" loading={busy}>Add meeting</Button>
          </form>
        )}
        {upcoming.length === 0 ? <p className="text-sm text-slate-400">No upcoming meetings.{data.canManage && " Plan one for the room."}</p> : (
          <ul className="space-y-2">{upcoming.map((m) => <Item key={m.id} m={m} canManage={data.canManage} onDelete={() => setDel(m)} />)}</ul>
        )}
      </Card>
      {past.length > 0 && (
        <Card>
          <details><summary className="cursor-pointer font-bold">Past meetings ({past.length})</summary>
            <ul className="mt-3 space-y-2">{past.map((m) => <Item key={m.id} m={m} canManage={data.canManage} onDelete={() => setDel(m)} />)}</ul>
          </details>
        </Card>
      )}
      {del && <ConfirmDialog danger title="Delete meeting?" confirmLabel="Delete" message={`“${del.title}” will be removed for everyone in the room.`} onCancel={() => setDel(null)}
        onConfirm={async () => { const r = await call(`${base}/${del.id}`, "DELETE"); if (!r.ok) setError(r.error!); setDel(null); load(); }} />}
    </div>
  );
}
