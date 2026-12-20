import { api, parse } from "@/server/http";
import { inboxReadSchema } from "@/lib/validators";
import * as inbox from "@/server/inbox";

export const GET = api((u) => inbox.inbox(u.id));
export const POST = api(async (u, req) => inbox.markRead(u.id, await parse(req, inboxReadSchema)));
