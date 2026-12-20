import { api } from "@/server/http";
import * as hub from "@/server/roomHub";

export const DELETE = api<{ id: string; mid: string }>((u, _req, { id, mid }) => hub.deleteMeeting(u, id, mid));
