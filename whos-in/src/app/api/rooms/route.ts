import { api, parse, HttpError } from "@/server/http";
import { createRoomSchema } from "@/lib/validators";
import * as svc from "@/server/rooms";
import * as disc from "@/server/discovery";

export const GET = api((u, req) => {
  const p = new URL(req.url).searchParams;
  if (p.get("scope") === "mine") return { rooms: svc.listMine(u.id) };
  if (p.has("q")) return { rooms: disc.search(u.id, p.get("q") ?? "") };
  throw new HttpError(400, "Specify scope=mine or q=");
});
export const POST = api(async (u, req) => svc.create(u, await parse(req, createRoomSchema)));
