import { api, parse, HttpError } from "@/server/http";
import { createCommunitySchema } from "@/lib/validators";
import * as svc from "@/server/communities";

export const GET = api((u, req) => {
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope");
  if (scope === "joined" || scope === "mine") return { communities: svc.listForUser(u.id, scope) };
  if (url.searchParams.has("q")) return { communities: svc.search(u.id, url.searchParams.get("q") ?? "") };
  throw new HttpError(400, "Specify scope=joined|mine or q=");
});
export const POST = api(async (u, req) => svc.create(u, await parse(req, createCommunitySchema)));
