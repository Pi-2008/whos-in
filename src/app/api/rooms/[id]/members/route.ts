import { api } from "@/server/http";
import * as svc from "@/server/rooms";

export const GET = api<{ id: string }>((u, req, { id }) => ({ members: svc.searchMembers(u.id, id, new URL(req.url).searchParams.get("q") ?? "") }));
