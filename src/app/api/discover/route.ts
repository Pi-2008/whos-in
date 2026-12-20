import { api } from "@/server/http";
import * as disc from "@/server/discovery";

export const GET = api((u, req) => {
  const ex = new URL(req.url).searchParams.get("exclude") ?? "";
  return { rooms: disc.discover(u.id, ex.split(",").filter(Boolean)) };
});
