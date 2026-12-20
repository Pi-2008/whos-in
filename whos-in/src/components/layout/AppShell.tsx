"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/cn";

export function AppShell({ username, children }: { username: string; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const active = (href: string) => path === href || path.startsWith(href + "/");

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-panel/60 p-4 md:flex">
        <div className="mb-6 text-xl font-extrabold tracking-wide">WHO&apos;S <span className="text-accent-2">IN</span></div>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((n) => (
            <Link key={n.href} href={n.href}
              className={cn("rounded-xl px-3 py-2.5 hover:bg-panel-2", active(n.href) && "bg-panel-2 font-semibold text-accent-2")}>
              <span className="mr-2">{n.icon}</span>{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line pt-3 text-sm text-slate-300">
          <div className="mb-2 truncate">@{username}</div>
          <button onClick={logout} className="text-danger hover:underline">Log out</button>
        </div>
      </aside>

      <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8">{children}</main>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-line bg-panel/95 py-2 backdrop-blur md:hidden">
        {NAV_ITEMS.map((n) => (
          <Link key={n.href} href={n.href} aria-label={n.label}
            className={cn("flex flex-col items-center px-2 text-xs", active(n.href) ? "text-accent-2" : "text-slate-300")}>
            <span className="text-xl">{n.icon}</span>{n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
