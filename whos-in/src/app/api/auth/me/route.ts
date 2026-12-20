import { NextResponse } from "next/server";
import { requireApiUser } from "@/server/auth";

export async function GET() {
  const user = await requireApiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ user });
}
