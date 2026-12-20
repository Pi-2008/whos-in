"use client";
import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { DEFAULT_ITEMS, DEFAULT_THEME, SPACE_ITEMS, SPACE_THEMES } from "@/lib/space";
import { hueOf } from "./Avatar";
import type { Msg } from "./RoomChat";

type P = { id: string; username: string; displayName: string; role: string };
type Cfg = { theme: string; items: string[] };
type Spot = { x: number; y: number; doing?: string; emoji?: string; arriveAt: number; arrived: boolean; until: number };

const MAX_AVATARS = 24;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const seed = (id: string) => { const h = hueOf(id) * 7919 + id.length * 31; return { x: 10 + (h % 80), y: 46 + ((h >> 3) % 44) }; };
const MOVE_MS = 2200;

export function RoomSpace({ id, members, myId, isOwner, messages }: { id: string; members: P[]; myId: string; isOwner: boolean; messages: Msg[] }) {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [error, setError] = useState("");
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const [feed, setFeed] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef<Record<string, Spot>>({});
  const cfgRef = useRef<Cfg>({ theme: DEFAULT_THEME, items: DEFAULT_ITEMS });

  useEffect(() => { call<Cfg>(`/api/rooms/${id}/space`).then((r) => { if (r.ok) { setCfg(r.data); cfgRef.current = r.data; } else setError(r.error!); }); }, [id]);

  // Owner first, then the rest; the floor only holds a handful of avatars.
  const shown = [...members].sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0)).slice(0, MAX_AVATARS);
  const shownKey = shown.map((m) => m.id).join(",");

  // The "game loop": once a second, anyone who finished their last action picks a new one.
  useEffect(() => {
    const t = Date.now();
    const next: Record<string, Spot> = {};
    for (const m of shown) next[m.id] = ref.current[m.id] ?? { ...seed(m.id), arriveAt: 0, arrived: true, until: t + rnd(500, 4000) };
    ref.current = next; setSpots(next);
    const tick = setInterval(() => {
      const n = Date.now(); let changed = false; const lines: string[] = [];
      const items = SPACE_ITEMS.filter((i) => cfgRef.current.items.includes(i.key));
      for (const m of shown) {
        const s = ref.current[m.id]; if (!s) continue;
        if (!s.arrived && n >= s.arriveAt) { s.arrived = true; changed = true; }
        if (n < s.until) continue;
        changed = true;
        const it = items.length && Math.random() < 0.65 ? items[Math.floor(Math.random() * items.length)] : null;
        const to = it ? { x: clamp(it.x + rnd(-6, 6), 6, 94), y: clamp(it.y + 14 + rnd(0, 4), 40, 92) } : { x: rnd(8, 92), y: rnd(42, 92) };
        ref.current[m.id] = { ...to, doing: it?.doing, emoji: it?.emoji, arriveAt: n + MOVE_MS, arrived: false, until: n + rnd(4500, 9000) };
        if (it) lines.push(`${m.displayName} is ${it.doing} ${it.emoji}`);
      }
      setNow(n);
      if (changed) setSpots({ ...ref.current });
      if (lines.length) setFeed((f) => [...lines, ...f].slice(0, 4));
    }, 1000);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  async function save(patch: Partial<Cfg>) {
    if (!cfg) return;
    const prev = cfg, nextCfg = { ...cfg, ...patch };
    setCfg(nextCfg); cfgRef.current = nextCfg; setError("");
    const r = await call<Cfg>(`/api/rooms/${id}/space`, "PATCH", patch);
    if (!r.ok) { setCfg(prev); cfgRef.current = prev; setError(r.error!); }
  }

  if (!cfg) return <p className="text-slate-400">{error || "Loading the space…"}</p>;
  const theme = SPACE_THEMES.find((t) => t.key === cfg.theme) ?? SPACE_THEMES[0];
  const bubbleFor = (uid: string) => {
    const m = [...messages].reverse().find((x) => x.userId === uid);
    return m && now - +new Date(m.createdAt) < 12000 ? m.body.slice(0, 48) : null;
  };

  return (
    <Card className="p-3">
      <div role="img" aria-label={`${theme.label} room with ${shown.length} member${shown.length === 1 ? "" : "s"}`}
        className="relative aspect-[16/11] w-full select-none overflow-hidden rounded-xl border border-line"
        style={{
          background: `linear-gradient(to bottom, ${theme.wall} 0 26%, transparent 26%), repeating-linear-gradient(45deg, ${theme.floor} 0 28px, ${theme.tile} 28px 56px)`,
        }}>
        <div aria-hidden className="absolute inset-x-0 top-[26%] h-1.5 bg-black/30" />
        {SPACE_ITEMS.filter((i) => cfg.items.includes(i.key)).map((i) => (
          <div key={i.key} title={i.label} className="absolute -translate-x-1/2 -translate-y-1/2 text-3xl drop-shadow-[0_4px_3px_rgba(0,0,0,.45)] sm:text-4xl" style={{ left: `${i.x}%`, top: `${i.y}%` }}>{i.emoji}</div>
        ))}
        {shown.map((m) => {
          const s = spots[m.id]; if (!s) return null;
          const say = bubbleFor(m.id);
          const idle = s.arrived;
          const bubble = say ?? (s.arrived && s.emoji && s.doing ? s.emoji : null);
          return (
            <div key={m.id} className="absolute transition-[left,top] duration-[2200ms] ease-in-out motion-reduce:transition-none" style={{ left: `${s.x}%`, top: `${s.y}%`, zIndex: Math.round(s.y) }} title={`${m.displayName} (@${m.username})`}>
              <div className="-translate-x-1/2 -translate-y-full">
                {bubble && <div className={cn("bubble-in absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-white px-2 py-0.5 text-[11px] font-medium text-slate-900 shadow", !say && "text-base leading-tight")}>{bubble}</div>}
                <div className={cn("relative grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-white shadow sm:h-8 sm:w-8 sm:text-sm", idle && "avatar-bob", m.id === myId && "ring-2 ring-white")}
                  style={{ background: `hsl(${hueOf(m.id)} 65% 48%)` }}>
                  {(m.displayName[0] ?? "?").toUpperCase()}
                  {m.role === "owner" && <span aria-hidden className="absolute -right-1.5 -top-2 text-[10px]">👑</span>}
                </div>
                <div aria-hidden className="mx-auto -mt-0.5 h-1.5 w-5 rounded-full bg-black/35 blur-[1px]" />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>{members.length > MAX_AVATARS ? `Showing ${MAX_AVATARS} of ${members.length} members` : `${members.length} member${members.length === 1 ? "" : "s"} hanging out`} · {theme.emoji} {theme.label}</span>
      </div>
      {feed.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-slate-400" aria-label="Recent activity">{feed.map((l, i) => <li key={`${i}-${l}`} className={i === 0 ? "text-slate-200" : ""}>{l}</li>)}</ul>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {isOwner && (
        <details className="mt-3 rounded-xl bg-panel-2 p-3">
          <summary className="cursor-pointer font-semibold">🎨 Customise your space</summary>
          <div className="mt-3 space-y-3">
            <div>
              <div className="mb-1 text-xs text-slate-400">Theme</div>
              <div className="flex flex-wrap gap-2">{SPACE_THEMES.map((t) => (
                <button key={t.key} aria-pressed={cfg.theme === t.key} onClick={() => save({ theme: t.key })}
                  className={cn("rounded-xl px-3 py-1.5 text-sm font-semibold", cfg.theme === t.key ? "bg-accent" : "bg-panel hover:bg-line")}>{t.emoji} {t.label}</button>
              ))}</div>
            </div>
            <div>
              <div className="mb-1 text-xs text-slate-400">Things in the room</div>
              <div className="flex flex-wrap gap-2">{SPACE_ITEMS.map((i) => {
                const on = cfg.items.includes(i.key);
                return (
                  <button key={i.key} aria-pressed={on} onClick={() => save({ items: on ? cfg.items.filter((k) => k !== i.key) : [...cfg.items, i.key] })}
                    className={cn("rounded-xl px-3 py-1.5 text-sm", on ? "bg-accent font-semibold" : "bg-panel hover:bg-line")}>{i.emoji} {i.label}</button>
                );
              })}</div>
            </div>
          </div>
        </details>
      )}
    </Card>
  );
}
