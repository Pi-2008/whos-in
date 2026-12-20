import { cn } from "@/lib/cn";

/** Green circle with the number of unread messages / new activities. Renders nothing for 0. */
export function UnreadBadge({ n, className }: { n?: number; className?: string }) {
  if (!n || n < 1) return null;
  return (
    <span role="status" aria-label={`${n} new`} className={cn("inline-grid h-5 min-w-5 place-items-center rounded-full bg-ok px-1.5 text-[11px] font-bold leading-none text-white shadow", className)}>
      {n > 99 ? "99+" : n}
    </span>
  );
}
