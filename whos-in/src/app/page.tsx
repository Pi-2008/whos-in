import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";

export default async function Index() {
  redirect((await getCurrentUser()) ? "/home" : "/login");
}
