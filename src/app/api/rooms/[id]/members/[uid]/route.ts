import { api } from "@/server/http";
import * as svc from "@/server/rooms";

export const DELETE = api<{ id: string; uid: string }>((u, _r, { id, uid }) => svc.removeMember(u, id, uid));
