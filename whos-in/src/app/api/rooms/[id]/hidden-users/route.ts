import { api, parse } from "@/server/http";
import { hiddenUserSchema, userIdSchema } from "@/lib/validators";
import * as svc from "@/server/rooms";

type P = { id: string };
export const POST = api<P>(async (u, req, { id }) => svc.hideFromUser(u.id, id, (await parse(req, hiddenUserSchema)).identifier));
export const DELETE = api<P>(async (u, req, { id }) => svc.unhideFromUser(u.id, id, (await parse(req, userIdSchema)).userId));
