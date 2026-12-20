import { api } from "@/server/http";
import * as svc from "@/server/communities";

type P = { id: string };
export const GET = api<P>((u, _r, { id }) => svc.detail(u.id, id));
export const DELETE = api<P>((u, _r, { id }) => svc.remove(u, id));
