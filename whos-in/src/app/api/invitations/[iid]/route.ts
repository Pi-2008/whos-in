import { api, parse } from "@/server/http";
import { inviteResponseSchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const POST = api<{ iid: string }>(async (u, req, { iid }) => svc.respondInvitation(u.id, iid, (await parse(req, inviteResponseSchema)).action));
