import { cn } from "@/lib/cn";

export const hueOf = (key: string) => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };

export function Avatar({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white", className)}
      style={{ background: `hsl(${hueOf(id)} 65% 48%)` }}>{(name.trim()[0] ?? "?").toUpperCase()}</span>
  );
}
