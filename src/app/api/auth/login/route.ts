import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { createSession, verifyPassword } from "@/server/auth";
import { loginSchema } from "@/lib/validators";

export async function POST(req: Request) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
  const id = parsed.data.identifier.toLowerCase();
  const user = db.select().from(schema.users)
    .where(or(eq(schema.users.usernameLower, id), eq(schema.users.email, id))).get();
  if (!user || user.status === "deleted" || !(await verifyPassword(parsed.data.password, user.passwordHash)))
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
