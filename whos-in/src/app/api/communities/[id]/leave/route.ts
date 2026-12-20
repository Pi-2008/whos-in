import { api, parse } from "@/server/http";
import { leaveSchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const POST = api<{ id: string }>(async (u, req, { id }) => svc.leave(u, id, (await parse(req, leaveSchema)).newOwnerId));
