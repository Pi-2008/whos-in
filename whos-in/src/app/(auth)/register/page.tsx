import { redirect } from "next/navigation";
import { AuthForm } from "@/components/layout/AuthForm";
import { getCurrentUser } from "@/server/auth";

export default async function Page() {
  if (await getCurrentUser()) redirect("/home");
  return <AuthForm mode="register" />;
}
