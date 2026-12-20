import { api, parse } from "@/server/http";
import { decisionSchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const POST = api<{ rid: string }>(async (u, req, { rid }) => svc.decideRequest(u.id, rid, (await parse(req, decisionSchema)).action));
