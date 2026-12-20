import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { createSession, hashPassword } from "@/server/auth";
import { registerSchema } from "@/lib/validators";

export async function POST(req: Request) {
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { username, email, password } = parsed.data;

  const taken = db.select({ u: schema.users.usernameLower, e: schema.users.email }).from(schema.users)
    .where(or(eq(schema.users.usernameLower, username.toLowerCase()), eq(schema.users.email, email))).get();
  if (taken) {
    const msg = taken.u === username.toLowerCase() ? "Username is already taken" : "Email is already registered";
    return NextResponse.json({ error: msg }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const userId = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.users).values({ id: userId, username, usernameLower: username.toLowerCase(), email, passwordHash }).run();
    tx.insert(schema.profiles).values({ userId, displayName: username }).run();
  });
  await createSession(userId);
  return NextResponse.json({ ok: true });
}
