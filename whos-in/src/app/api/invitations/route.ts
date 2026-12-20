import { api } from "@/server/http";
import * as svc from "@/server/communities";

export const GET = api((u) => ({ invitations: svc.listInvitations(u.id) }));
