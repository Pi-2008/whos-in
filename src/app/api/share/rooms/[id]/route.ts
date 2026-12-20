import { api } from "@/server/http";
import * as share from "@/server/share";

export const GET = api<{ id: string }>((u, _req, { id }) => share.roomPreview(u.id, id));
