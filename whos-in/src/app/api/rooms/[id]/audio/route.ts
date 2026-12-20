import { requireApiUser } from "@/server/auth";
import { audioFor } from "@/server/discovery";
import { HttpError } from "@/server/http";

/** Streams a room's audio tag with Range support (Safari/iOS need it). Access follows room visibility. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const u = await requireApiUser();
    if (!u) throw new HttpError(401, "Unauthorized");
    const { type, data } = audioFor(u.id, (await ctx.params).id);
    const h: Record<string, string> = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=300" };
    const m = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = Math.min(m[2] ? Number(m[2]) : data.length - 1, data.length - 1);
      if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${data.length}` } });
      return new Response(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers: { ...h, "Content-Range": `bytes ${start}-${end}/${data.length}`, "Content-Length": String(end - start + 1) } });
    }
    return new Response(new Uint8Array(data), { headers: { ...h, "Content-Length": String(data.length) } });
  } catch (e) {
    return new Response(null, { status: e instanceof HttpError ? e.status : 500 });
  }
}
