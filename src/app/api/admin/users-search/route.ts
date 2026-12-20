import { api } from "@/server/http";
import * as acc from "@/server/accounts";

export const GET = api((u, req) => ({ users: acc.adminSearchUsers(u.id, new URL(req.url).searchParams.get("q") ?? "") }));
