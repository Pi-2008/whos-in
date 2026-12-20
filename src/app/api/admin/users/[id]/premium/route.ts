import { api, parse } from "@/server/http";
import { premiumSchema } from "@/lib/validators";
import * as acc from "@/server/accounts";

export const POST = api<{ id: string }>(async (u, req, { id }) => acc.setPremium(u, id, (await parse(req, premiumSchema)).premium));
