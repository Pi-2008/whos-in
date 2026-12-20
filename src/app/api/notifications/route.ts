import { api } from "@/server/http";
import * as svc from "@/server/roomRequests";

export const GET = api((u) => ({ notifications: svc.listNotifications(u.id) }));
