import { api, parse } from "@/server/http";
import { inviteResponseSchema } from "@/lib/validators";
import * as social from "@/server/social";

export const POST = api<{ id: string }>(async (u, req, { id }) => social.respondFriendRequest(u, id, (await parse(req, inviteResponseSchema)).action));
export const DELETE = api<{ id: string }>((u, _req, { id }) => social.removeFriendship(u.id, id));
