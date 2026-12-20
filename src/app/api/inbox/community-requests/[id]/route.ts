import { api, parse } from "@/server/http";
import { decisionSchema } from "@/lib/validators";
import * as inbox from "@/server/inbox";

export const POST = api<{ id: string }>(async (u, req, { id }) => inbox.decideCommunityRequest(u, id, (await parse(req, decisionSchema)).action));
