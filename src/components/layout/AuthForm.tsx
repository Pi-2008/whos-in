"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const isLogin = mode === "login";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setLoading(true);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) return setError(data.error ?? "Something went wrong");
    router.replace("/home");
    router.refresh();
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-extrabold">WHO&apos;S <span className="text-accent-2">IN</span></h1>
        <p className="mb-5 text-sm text-slate-300">{isLogin ? "Welcome back." : "Create your account."}</p>
        <form onSubmit={submit} className="space-y-3">
          {isLogin ? (
            <Field label="Email or username" name="identifier" required autoComplete="username" />
          ) : (
            <>
              <Field label="Username" name="username" required autoComplete="username" />
              <Field label="Email" name="email" type="email" required autoComplete="email" />
            </>
          )}
          <Field label="Password" name="password" type="password" required autoComplete={isLogin ? "current-password" : "new-password"} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" loading={loading} className="w-full">{isLogin ? "Log in" : "Sign up"}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-300">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link href={isLogin ? "/register" : "/login"} className="text-accent-2 hover:underline">{isLogin ? "Sign up" : "Log in"}</Link>
        </p>
      </Card>
    </main>
  );
}
