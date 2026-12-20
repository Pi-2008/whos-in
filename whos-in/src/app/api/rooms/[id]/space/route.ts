import { api, parse } from "@/server/http";
import { updateSpaceSchema } from "@/lib/validators";
import * as hub from "@/server/roomHub";

export const GET = api<{ id: string }>((u, _req, { id }) => hub.getSpace(u.id, id));
export const PATCH = api<{ id: string }>(async (u, req, { id }) => hub.updateSpace(u, id, await parse(req, updateSpaceSchema)));
