import { api, parse } from "@/server/http";
import { decisionSchema } from "@/lib/validators";
import * as svc from "@/server/roomRequests";

export const POST = api<{ rid: string }>(async (u, req, { rid }) => svc.decide(u.id, rid, (await parse(req, decisionSchema)).action));
