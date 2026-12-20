import { cn } from "@/lib/cn";
import { levelFor } from "@/lib/level";

export const inputCls = "w-full rounded-xl bg-panel-2 px-3 py-2 outline-none focus:ring-2 focus:ring-accent";

/** Level derived from friend count (experience). */
export function LevelBadge({ friends, className }: { friends: number; className?: string }) {
  const l = levelFor(friends);
  return (
    <div className={cn("inline-flex flex-col gap-1", className)} title={`${friends} friend${friends === 1 ? "" : "s"} · next level at ${l.nextAt}`}>
      <span className="inline-flex items-center gap-1.5 text-sm font-bold">
        <span className="rounded-full bg-accent/30 px-2.5 py-0.5 text-accent-2">⭐ Level {l.level}</span>
        <span className="text-slate-300">👥 {friends}</span>
      </span>
      <span className="h-1.5 w-40 overflow-hidden rounded-full bg-panel-2" aria-hidden>
        <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(l.progress * 100)}%` }} />
      </span>
    </div>
  );
}
