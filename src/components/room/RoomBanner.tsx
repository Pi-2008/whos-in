import { bannerOf } from "@/lib/banners";

export function RoomBanner({ bannerKey, className = "h-24", children }: { bannerKey?: string | null; className?: string; children?: React.ReactNode }) {
  const b = bannerOf(bannerKey);
  return (
    <div className={`relative flex items-center overflow-hidden rounded-xl px-4 ${className}`} style={{ background: `linear-gradient(135deg, ${b.from}, ${b.to})` }}>
      <span aria-hidden className="pointer-events-none absolute -right-2 -top-3 select-none text-7xl opacity-30">{b.emoji}</span>
      <div className="relative min-w-0">{children}</div>
    </div>
  );
}
