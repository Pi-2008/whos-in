import { api } from "@/server/http";
import * as acc from "@/server/accounts";

/** Deletes an account that has requested deletion. */
export const DELETE = api<{ id: string }>((u, _req, { id }) => acc.deleteAccount(u, id));
