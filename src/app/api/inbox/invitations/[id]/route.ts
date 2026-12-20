import { api, parse } from "@/server/http";
import { inviteResponseSchema } from "@/lib/validators";
import * as inbox from "@/server/inbox";

export const POST = api<{ id: string }>(async (u, req, { id }) => inbox.respondCoCreator(u, id, (await parse(req, inviteResponseSchema)).action));
