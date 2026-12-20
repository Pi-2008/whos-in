import { api, parse } from "@/server/http";
import { updatePrivacySchema } from "@/lib/validators";
import * as acc from "@/server/accounts";

export const GET = api((u) => acc.getSettings(u.id));
export const PATCH = api(async (u, req) => acc.updatePrivacy(u.id, await parse(req, updatePrivacySchema)));
