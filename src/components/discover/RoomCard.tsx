"use client";
import { RoomBanner } from "@/components/room/RoomBanner";
import { categoryOf } from "@/lib/categories";
import { cn } from "@/lib/cn";

export type DiscoverRoom = {
  id: string; title: string; description: string; category: string | null; attributes: string[]; bannerKey: string | null;
  mode: "online" | "offline"; location: string | null; urgency: "slow" | "immediate"; accessType: "public" | "community"; communityName: string | null;
  memberCount: number; capacity: number; hasAudio: boolean; invited: boolean;
  creator: { username: string; displayName: string; about: string; friendCount: number };
  membersVisible: boolean; members: { username: string; displayName: string; friendCount: number }[] | null; friendsInRoom: number | null;
};

const chip = "rounded-full bg-panel-2 px-2.5 py-1 text-xs";

/** One discovery card. `expanded` shows everything (used by the tap-to-expand dialog). */
export function RoomCard({ room: r, expanded }: { room: DiscoverRoom; expanded?: boolean }) {
  const cat = categoryOf(r.category);
  return (
    <div className="space-y-3">
      <RoomBanner bannerKey={r.bannerKey} className="h-28">
        <h2 className="text-2xl font-extrabold drop-shadow">{r.title}</h2>
        {r.invited && <span className="mt-1 inline-block rounded-full bg-black/40 px-2 py-0.5 text-xs">✉️ You&apos;re invited</span>}
      </RoomBanner>
      <div className="flex flex-wrap gap-2">
        {cat && <span className={cn(chip, "bg-accent/30")}>{cat.icon} {cat.label}</span>}
        <span className={chip}>{r.accessType === "community" ? `🌐 ${r.communityName ?? "Community"}` : "🌍 Public"}</span>
        <span className={chip}>{r.mode === "online" ? "💻 Online" : `📍 ${r.location}`}</span>
        <span className={chip}>{r.urgency === "immediate" ? "⚡ Immediate" : "🐢 Slow"}</span>
        <span className={chip}>👥 {r.memberCount}/{r.capacity}</span>
      </div>
      {r.attributes.length > 0 && <div className="flex flex-wrap gap-1.5 text-xs text-slate-300">{r.attributes.map((a) => <span key={a}>#{a}</span>)}</div>}
      {r.description && <p className={cn("text-slate-200", !expanded && "line-clamp-3")}>{r.description}</p>}
      <div className="rounded-xl bg-panel-2 p-3 text-sm">
        <div><span className="font-semibold">{r.creator.displayName}</span> <span className="text-slate-400">@{r.creator.username}</span> · 🤝 {r.creator.friendCount} friend{r.creator.friendCount === 1 ? "" : "s"}</div>
        {r.creator.about && <p className={cn("mt-1 text-slate-300", !expanded && "line-clamp-2")}>{r.creator.about}</p>}
      </div>
      {r.hasAudio && <audio controls preload="none" src={`/api/rooms/${r.id}/audio`} className="h-10 w-full" />}
      <div className="rounded-xl bg-panel-2 p-3 text-sm">
        {!r.membersVisible ? <span className="text-slate-400">🔒 Members hidden</span> : (
          <>
            <div className="mb-1 text-slate-300">🤝 {r.friendsInRoom} of your friends {r.friendsInRoom === 1 ? "is" : "are"} here</div>
            {r.members?.length ? (
              <ul className="flex flex-wrap gap-x-3 gap-y-1">
                {(expanded ? r.members : r.members.slice(0, 5)).map((m) => <li key={m.username}>{m.displayName} <span className="text-xs text-slate-400">· {m.friendCount} 🤝</span></li>)}
                {!expanded && r.members.length > 5 && <li className="text-slate-400">+{r.members.length - 5} more</li>}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
