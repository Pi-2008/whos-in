import { api } from "@/server/http";
import * as svc from "@/server/communities";

export const POST = api<{ id: string }>((u, _r, { id }) => svc.stepDown(u.id, id));
