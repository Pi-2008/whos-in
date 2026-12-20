import { api } from "@/server/http";
import * as svc from "@/server/roomRequests";

export const POST = api<{ id: string }>((u, _r, { id }) => svc.requestJoin(u, id));
