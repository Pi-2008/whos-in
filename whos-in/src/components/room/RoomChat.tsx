"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { call } from "@/lib/api";
import { cn } from "@/lib/cn";
import { usePolling } from "@/hooks/usePolling";

export type Msg = { id: number; body: string; createdAt: string; userId: string; username: string; displayName: string };
type Page = { messages: Msg[]; hasMore: boolean };

/** Shared by the Chat tab and the digital space (speech bubbles). Polls while `enabled`. */
export function useRoomChat(id: string, enabled: boolean) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const last = useRef(0);

  const poll = useCallback(async () => {
    const r = await call<Page>(`/api/rooms/${id}/messages${last.current ? `?after=${last.current}` : ""}`);
    if (!r.ok) return setError(r.error!);
    setError("");
    const inc = r.data.messages;
    if (!last.current) { setMsgs(inc); setHasMore(r.data.hasMore); }
    else if (inc.length) setMsgs((p) => [...p, ...inc.filter((m) => !p.some((x) => x.id === m.id))]);
    if (inc.length) last.current = Math.max(last.current, inc[inc.length - 1].id);
    setReady(true);
  }, [id]);
  usePolling(poll, 3000, enabled);

  const older = useCallback(async () => {
    const first = msgs[0]?.id;
    if (!first) return;
    const r = await call<Page>(`/api/rooms/${id}/messages?before=${first}`);
    if (r.ok) { setMsgs((p) => [...r.data.messages, ...p]); setHasMore(r.data.hasMore); }
  }, [id, msgs]);

  const send = useCallback(async (body: string) => {
    const r = await call(`/api/rooms/${id}/messages`, "POST", { body });
    if (!r.ok) return r.error;
    await poll();
  }, [id, poll]);

  return { msgs, hasMore, error, ready, older, send };
}

const clock = (d: string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function RoomChat({ chat, myId, onRead }: { chat: ReturnType<typeof useRoomChat>; myId: string; onRead: () => void }) {
  const { msgs, hasMore, error, ready, older, send } = chat;
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState("");
  const [busy, setBusy] = useState(false);
  const lastId = msgs[msgs.length - 1]?.id ?? 0;

  // Keep the view pinned to the newest message unless the user scrolled up.
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lastId, ready]);
  // The chat is on screen, so everything up to the newest message counts as read.
  useEffect(() => { if (ready && lastId) onRead(); }, [ready, lastId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setSendError("");
    const err = await send(body);
    setBusy(false);
    if (err) return setSendError(err);
    setText(""); stick.current = true;
  }

  return (
    <Card className="flex flex-col p-3">
      <div ref={box} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}
        className="h-[55vh] min-h-64 space-y-1.5 overflow-y-auto rounded-xl bg-ink/40 p-3" aria-live="polite" aria-label="Chat messages">
        {!ready ? <p className="text-sm text-slate-400">Loading messages…</p> : (
          <>
            {hasMore && <div className="text-center"><button onClick={older} className="text-xs text-accent-2 hover:underline">Load earlier messages</button></div>}
            {msgs.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No messages yet. Say hi 👋</p>}
            {msgs.map((m, i) => {
              const mine = m.userId === myId;
              const prev = msgs[i - 1];
              const newDay = !prev || day(prev.createdAt) !== day(m.createdAt);
              const grouped = !newDay && prev?.userId === m.userId;
              return (
                <div key={m.id}>
                  {newDay && <div className="my-2 text-center text-[11px] text-slate-500">{day(m.createdAt)}</div>}
                  <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[82%] rounded-2xl px-3 py-1.5 text-sm", mine ? "rounded-br-md bg-accent" : "rounded-bl-md bg-panel-2")}>
                      {!mine && !grouped && <div className="text-xs font-semibold text-accent-2">{m.displayName} <span className="font-normal text-slate-400">@{m.username}</span></div>}
                      <span className="whitespace-pre-wrap break-words">{m.body}</span>
                      <span className="ml-2 select-none text-[10px] text-white/50">{clock(m.createdAt)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
      {(error || sendError) && <p role="alert" className="mt-2 text-sm text-danger">{sendError || error}</p>}
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message the room…" maxLength={1000} aria-label="Message"
          className="min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 py-2.5 text-white placeholder:text-slate-500 focus:border-accent" />
        <Button type="submit" loading={busy} disabled={!text.trim()}>Send</Button>
      </form>
    </Card>
  );
}
