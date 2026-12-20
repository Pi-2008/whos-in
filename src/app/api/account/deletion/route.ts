import { api } from "@/server/http";
import * as acc from "@/server/accounts";

export const POST = api((u) => acc.requestDeletion(u.id));
export const DELETE = api((u) => acc.cancelDeletion(u.id));
