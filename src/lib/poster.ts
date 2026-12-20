import { drawQr, qrMatrix } from "./qr";

export type PosterData = { kind: "room" | "community"; title: string; description?: string; stats: string[]; link: string; hue: number };
const W = 1080, H = 1500, FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const lines: string[] = []; let cur = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
    if (cur) lines.push(cur); cur = word;
    while (ctx.measureText(cur).width > maxW && cur.length > 1) { let i = cur.length - 1; while (i > 1 && ctx.measureText(cur.slice(0, i)).width > maxW) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i); }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, "…"); }
  return lines;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Draws a shareable 1080×1500 poster (title, blurb, stats, QR code and link) onto the canvas. */
export function drawPoster(canvas: HTMLCanvasElement, d: PosterData) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, `hsl(${d.hue} 70% 46%)`); g.addColorStop(1, `hsl(${(d.hue + 70) % 360} 70% 28%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center"; ctx.fillStyle = "#fff";
  ctx.font = `800 64px ${FONT}`; ctx.fillText("WHO'S IN", W / 2, 130);
  ctx.font = `500 34px ${FONT}`; ctx.fillText(d.kind === "room" ? "A room is open — are you in?" : "Come join our community", W / 2, 188);

  ctx.fillStyle = "rgba(255,255,255,0.96)"; roundRect(ctx, 70, 240, W - 140, 1190, 48); ctx.fill();
  ctx.fillStyle = "#111827"; ctx.font = `800 70px ${FONT}`;
  const tl = wrap(ctx, d.title, W - 260, 3); let y = 345;
  tl.forEach((l) => { ctx.fillText(l, W / 2, y); y += 82; });
  if (d.description) {
    ctx.fillStyle = "#4b5563"; ctx.font = `400 36px ${FONT}`; y += 14;
    wrap(ctx, d.description, W - 280, 4).forEach((l) => { ctx.fillText(l, W / 2, y); y += 50; });
  }
  y += 24; ctx.font = `700 32px ${FONT}`;
  d.stats.slice(0, 3).forEach((s) => {
    const w = ctx.measureText(s).width + 56; ctx.fillStyle = `hsl(${d.hue} 70% 94%)`; roundRect(ctx, W / 2 - w / 2, y - 40, w, 62, 31); ctx.fill();
    ctx.fillStyle = `hsl(${d.hue} 60% 30%)`; ctx.fillText(s, W / 2, y); y += 78;
  });
  const qrSize = 470, qy = Math.max(y + 10, 880);
  drawQr(ctx, qrMatrix(d.link), (W - qrSize) / 2, qy, qrSize);
  ctx.fillStyle = "#111827"; ctx.font = `700 38px ${FONT}`; ctx.fillText("Scan to request to join", W / 2, qy + qrSize + 56);
  ctx.fillStyle = "#6b7280"; ctx.font = `400 26px ${FONT}`;
  wrap(ctx, d.link, W - 220, 2).forEach((l, i) => ctx.fillText(l, W / 2, qy + qrSize + 100 + i * 34));
}

export function qrCanvas(link: string, size = 800) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  drawQr(c.getContext("2d")!, qrMatrix(link), 0, 0, size); return c;
}
export function downloadCanvas(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, "image/png");
}
