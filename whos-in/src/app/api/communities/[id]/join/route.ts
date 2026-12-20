import { api, parse } from "@/server/http";
import { joinSchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const POST = api<{ id: string }>(async (u, req, { id }) => svc.requestJoin(u, id, (await parse(req, joinSchema)).passcode));
