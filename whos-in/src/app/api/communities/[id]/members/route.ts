import { api } from "@/server/http";
import * as svc from "@/server/communities";

export const GET = api<{ id: string }>((u, req, { id }) => {
  const sp = new URL(req.url).searchParams;
  const roles = sp.get("roles")?.split(",").filter((r) => ["owner", "co_owner", "member"].includes(r)) as ("owner" | "co_owner" | "member")[] | undefined;
  return { members: svc.searchMembers(u.id, id, sp.get("q") ?? "", roles) };
});
