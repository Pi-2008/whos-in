"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function RoomsTabs() {
  const path = usePathname();
  const tabs = [["/rooms/mine", "Created by me"], ["/rooms/joined", "Joined"]] as const;
  return (
    <nav className="mb-4 flex gap-2" aria-label="Rooms">
      {tabs.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className={cn("rounded-xl px-4 py-2 text-sm font-semibold", path === href ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{label}</Link>
      ))}
    </nav>
  );
}
