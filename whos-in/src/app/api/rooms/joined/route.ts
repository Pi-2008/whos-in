import { api } from "@/server/http";
import * as hub from "@/server/roomHub";

export const GET = api((u) => ({ rooms: hub.listJoined(u.id) }));
