import { api, parse } from "@/server/http";
import { userIdSchema } from "@/lib/validators";
import * as svc from "@/server/roomRequests";

export const POST = api<{ id: string }>(async (u, req, { id }) => svc.invite(u, id, (await parse(req, userIdSchema)).userId));
