import { api } from "@/server/http";
import * as social from "@/server/social";

export const GET = api((u, req) => ({ users: social.searchUsers(u.id, new URL(req.url).searchParams.get("q") ?? "") }));
