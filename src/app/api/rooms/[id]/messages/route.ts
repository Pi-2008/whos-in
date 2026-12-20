import { api, parse } from "@/server/http";
import { sendMessageSchema } from "@/lib/validators";
import * as hub from "@/server/roomHub";

const num = (v: string | null) => (v !== null && /^\d+$/.test(v) ? Number(v) : undefined);
export const GET = api<{ id: string }>((u, req, { id }) => {
  const p = new URL(req.url).searchParams;
  return hub.messages(u.id, id, { after: num(p.get("after")), before: num(p.get("before")) });
});
export const POST = api<{ id: string }>(async (u, req, { id }) => hub.sendMessage(u, id, (await parse(req, sendMessageSchema)).body));
