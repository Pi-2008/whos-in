"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/** Tile size in px. Projection of grid (gx,gy) for rotateX(60deg) rotateZ(45deg). */
const TILE = 260;
const project = (gx: number, gy: number) => ({ x: (gx - gy) * TILE * 0.7071, y: (gx + gy) * TILE * 0.3536 });

export type IsoCell = { key: string; gx: number; gy: number; node: React.ReactNode };

type Ctx = { zoomThen: (el: HTMLElement, cb: () => void) => void; wasDragged: () => boolean };
const IsoCtx = createContext<Ctx>({ zoomThen: (_e, cb) => cb(), wasDragged: () => false });
export const useIso = () => useContext(IsoCtx);

/** Lay n items on a centred grid, `cols` wide. */
export function layoutGrid(n: number, cols: number) {
  const rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => ({
    gx: (i % cols) - (Math.min(cols, n) - 1) / 2,
    gy: Math.floor(i / cols) - (rows - 1) / 2,
  }));
}

export function IsoScene({ cells, pannable = false, onBackgroundClick, className }: {
  cells: IsoCell[]; pannable?: boolean; onBackgroundClick?: () => void; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState<{ ox: number; oy: number } | null>(null);
  const moved = useRef(false);
  const downOnSticker = useRef(false);

  // Responsive: shrink the whole world on narrow containers.
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset zoom state when returning via back/forward cache.
  useEffect(() => {
    const show = () => setZoom(null);
    window.addEventListener("pageshow", show);
    return () => window.removeEventListener("pageshow", show);
  }, []);

  const zoomThen = useCallback((el: HTMLElement, cb: () => void) => {
    const b = box.current!.getBoundingClientRect(), r = el.getBoundingClientRect();
    setZoom({ ox: r.left + r.width / 2 - b.left, oy: r.top + r.height / 2 - b.top });
    setTimeout(cb, 550);
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    moved.current = false;
    downOnSticker.current = !!(e.target as HTMLElement).closest("button");
    if (!pannable || e.button > 0) return;
    const sx = e.clientX, sy = e.clientY, start = pan;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved.current && Math.hypot(dx, dy) < 6) return;
      moved.current = true; setDragging(true);
      setPan({ x: start.x + dx, y: start.y + dy });
    };
    const up = () => { setDragging(false); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  // Fit camera to content bounds and centre on them.
  const pts = cells.map((c) => project(c.gx, c.gy));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2 + 10;
  const ex = Math.max(...xs) - Math.min(...xs) + 220, ey = Math.max(...ys) - Math.min(...ys) + 300;
  const scale = Math.max(0.4, Math.min(1, size.w / ex, size.h / ey));

  const maxRing = Math.max(1, ...cells.map((c) => Math.max(Math.abs(c.gx), Math.abs(c.gy)))) + 1.2;
  const floorSize = maxRing * 2 * TILE;

  return (
    <IsoCtx.Provider value={{ zoomThen, wasDragged: () => moved.current }}>
      <div ref={box} onPointerDown={onPointerDown} onClick={() => { if (!moved.current && !downOnSticker.current) onBackgroundClick?.(); }}
        className={cn("relative h-full w-full select-none overflow-hidden rounded-3xl", pannable && "cursor-grab touch-none", dragging && "cursor-grabbing", className)}>
        {/* Zoom layer */}
        <div className="absolute inset-0" style={{
          transformOrigin: zoom ? `${zoom.ox}px ${zoom.oy}px` : "50% 50%",
          transform: zoom ? "scale(4)" : "scale(1)", opacity: zoom ? 0 : 1,
          transition: "transform .55s cubic-bezier(.6,0,.9,.4), opacity .55s ease-in",
        }}>
          {/* Camera (pan) layer */}
          <div className="absolute left-1/2 top-1/2" style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale}) translate(${-cx}px, ${-cy}px)`,
            transition: dragging ? "none" : "transform .5s cubic-bezier(.2,.8,.2,1)",
          }}>
            <div className="iso-floor absolute rounded-3xl" style={{
              width: floorSize, height: floorSize, left: -floorSize / 2, top: -floorSize / 2,
              backgroundSize: `${TILE}px ${TILE}px`, transform: "rotateX(60deg) rotateZ(45deg)",
            }} />
            {cells.map((c, i) => {
              const p = project(c.gx, c.gy);
              return (
                <div key={c.key} className="absolute" style={{ left: p.x, top: p.y, zIndex: Math.round((c.gx + c.gy) * 10) + 100 }}>
                  <div className="iso-pop" style={{ animationDelay: `${i * 70}ms` }}>{c.node}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </IsoCtx.Provider>
  );
}
