import { api, parse } from "@/server/http";
import { userIdSchema } from "@/lib/validators";
import * as social from "@/server/social";

export const GET = api((u) => social.listFriends(u.id));
export const POST = api(async (u, req) => social.sendFriendRequest(u, (await parse(req, userIdSchema)).userId));
