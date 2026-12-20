import { api, parse } from "@/server/http";
import { readScopeSchema } from "@/lib/validators";
import * as hub from "@/server/roomHub";

export const GET = api<{ id: string }>((u, _req, { id }) => hub.activity(u.id, id));
export const POST = api<{ id: string }>(async (u, req, { id }) => hub.markRead(u.id, id, (await parse(req, readScopeSchema)).scope));
