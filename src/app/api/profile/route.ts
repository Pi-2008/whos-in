import { api, parse } from "@/server/http";
import { updateProfileSchema } from "@/lib/validators";
import * as social from "@/server/social";

export const GET = api((u) => social.me(u.id));
export const PATCH = api(async (u, req) => social.updateProfile(u.id, await parse(req, updateProfileSchema)));
