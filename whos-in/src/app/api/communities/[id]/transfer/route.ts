import { api, parse } from "@/server/http";
import { userIdSchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const POST = api<{ id: string }>(async (u, req, { id }) => svc.transferOwnership(u, id, (await parse(req, userIdSchema)).userId));
