import { api, parse } from "@/server/http";
import { updateRoomSchema } from "@/lib/validators";
import * as svc from "@/server/rooms";

type P = { id: string };
export const GET = api<P>((u, _r, { id }) => svc.detail(u.id, id));
export const PATCH = api<P>(async (u, req, { id }) => svc.update(u.id, id, await parse(req, updateRoomSchema)));
export const DELETE = api<P>((u, _r, { id }) => svc.remove(u, id));
