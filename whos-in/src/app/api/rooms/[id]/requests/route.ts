import { api } from "@/server/http";
import * as svc from "@/server/rooms";

export const GET = api<{ id: string }>((u, _r, { id }) => svc.listRequests(u.id, id));
