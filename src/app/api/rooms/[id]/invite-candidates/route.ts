import { api } from "@/server/http";
import * as svc from "@/server/roomRequests";

export const GET = api<{ id: string }>((u, req, { id }) => ({ members: svc.inviteCandidates(u.id, id, new URL(req.url).searchParams.get("q") ?? "") }));
