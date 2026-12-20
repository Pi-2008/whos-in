import "server-only";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { requireApiUser, type SessionUser } from "./auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Parse + validate a JSON body (a missing body is treated as {}). */
export async function parse<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const r = schema.safeParse(await req.json().catch(() => ({})));
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message ?? "Invalid input");
  return r.data;
}

/** Wraps a route handler: auth, params, JSON response, uniform error handling. */
export function api<P = Record<string, string>>(fn: (user: SessionUser, req: Request, params: P) => unknown) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      const user = await requireApiUser();
      if (!user) throw new HttpError(401, "Unauthorized");
      return NextResponse.json((await fn(user, req, await ctx.params)) ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
  };
}
