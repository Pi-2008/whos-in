"use client";
import { useRef } from "react";
import { cn } from "@/lib/cn";
import { useIso } from "./IsoScene";

const hueOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

export type StickerProps = {
  label: string; icon?: string; imageUrl?: string | null; hue?: number; size?: number;
  zoom?: boolean;                 // play zoom-in before activating (default true)
  onActivate: () => void;
  onLongPress?: () => void;
  showBin?: boolean; onBin?: () => void;
  delay?: number;
};

function Face({ icon, imageUrl, label, hue, size }: { icon?: string; imageUrl?: string | null; label: string; hue: number; size: number }) {
  return (
    <div className="relative overflow-hidden" style={{
      width: size, height: size, borderRadius: size * 0.28,
      background: `linear-gradient(145deg, hsl(${hue} 90% 68%), hsl(${hue} 80% 42%))`,
      boxShadow: `0 ${size * 0.06}px 0 hsl(${hue} 70% 28%), 0 ${size * 0.14}px ${size * 0.2}px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35)`,
    }}>
      {imageUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={imageUrl} alt="" className="h-full w-full object-cover" draggable={false} />
        : <span className="grid h-full w-full place-items-center font-extrabold text-white drop-shadow" style={{ fontSize: size * 0.45 }}>
            {icon ?? label.trim().charAt(0).toUpperCase()}
          </span>}
      {/* Gloss */}
      <div className="pointer-events-none absolute inset-0" style={{
        background: "linear-gradient(160deg, rgba(255,255,255,.65) 0%, rgba(255,255,255,.12) 42%, transparent 43%)",
      }} />
    </div>
  );
}

export function IsoSticker({ label, icon, imageUrl, hue, size = 120, zoom = true, onActivate, onLongPress, showBin, onBin, delay = 0 }: StickerProps) {
  const { zoomThen, wasDragged } = useIso();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const longFired = useRef(false);
  const h = hue ?? hueOf(label);

  const down = () => {
    longFired.current = false;
    if (!onLongPress) return;
    timer.current = setTimeout(() => { longFired.current = true; onLongPress(); }, 600);
  };
  const cancel = () => clearTimeout(timer.current);

  function click(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (longFired.current || wasDragged() || showBin) return;
    if (zoom) zoomThen(e.currentTarget, onActivate); else onActivate();
  }

  return (
    <div className="relative -translate-x-1/2 -translate-y-1/2" style={{ width: size }}>
      <div className="iso-float" style={{ animationDelay: `${delay}ms` }}>
        <button aria-label={label} onPointerDown={down} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
          onContextMenu={(e) => e.preventDefault()} onClick={click}
          className={cn("group relative block transition-transform duration-200 hover:-translate-y-2 hover:scale-105 active:scale-95", showBin && "animate-pulse")}>
          <Face {...{ icon, imageUrl, label, hue: h, size }} />
          {/* Reflection */}
          <div aria-hidden className="pointer-events-none absolute left-0" style={{
            top: size * 1.06, transform: "scaleY(-1)", opacity: 0.22, height: size * 0.5, overflow: "hidden",
            WebkitMaskImage: "linear-gradient(to top, transparent 0%, black 100%)", maskImage: "linear-gradient(to top, transparent 0%, black 100%)",
          }}>
            <Face {...{ icon, imageUrl, label, hue: h, size }} />
          </div>
        </button>
        {showBin && (
          <button aria-label={`Remove ${label}`} onClick={(e) => { e.stopPropagation(); onBin?.(); }}
            className="absolute left-1/2 top-0 grid -translate-x-1/2 place-items-center rounded-full bg-danger text-white shadow-xl"
            style={{ width: size * 0.5, height: size * 0.5, fontSize: size * 0.26, animation: "bin-in .2s ease-out" }}>🗑️</button>
        )}
      </div>
      <div className="relative z-10 mt-2 text-center text-sm font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]">{label}</div>
    </div>
  );
}
