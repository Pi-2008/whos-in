import { api } from "@/server/http";
import * as share from "@/server/share";

export const GET = api<{ id: string }>((u, _req, { id }) => share.communityPreview(u.id, id));
export const POST = api<{ id: string }>((u, _req, { id }) => share.requestCommunity(u, id));
