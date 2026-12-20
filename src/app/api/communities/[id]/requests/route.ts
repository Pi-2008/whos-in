import { api } from "@/server/http";
import * as svc from "@/server/communities";

export const GET = api<{ id: string }>((u, _r, { id }) => ({ requests: svc.listRequests(u.id, id) }));
