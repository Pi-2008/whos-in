"use client";
import { useState } from "react";
import { DiscoverDeck } from "./DiscoverDeck";
import { RoomSearch } from "./RoomSearch";
import { cn } from "@/lib/cn";

export function DiscoverPage() {
  const [tab, setTab] = useState<"swipe" | "search">("swipe");
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Join Room</h1>
      <div className="mx-auto mb-5 flex max-w-md gap-2">
        {([["swipe", "🔥 Discover"], ["search", "🔎 Search"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("flex-1 rounded-xl px-3 py-2 text-sm font-semibold", tab === k ? "bg-accent" : "bg-panel-2 hover:bg-line")}>{label}</button>
        ))}
      </div>
      {tab === "swipe" ? <DiscoverDeck /> : <RoomSearch />}
    </div>
  );
}
