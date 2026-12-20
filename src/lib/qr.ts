/** Dependency-free QR encoder: byte mode, error-correction level M, versions 1–10 (up to 213 bytes). Returns a boolean module matrix. */
// [ecc codewords per block, group-1 blocks, group-1 data cw, group-2 blocks, group-2 data cw] for versions 1..10 at level M
const BLOCKS = [[10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsEncode(data: number[], ecLen: number) {
  let gen = [1];
  for (let i = 0; i < ecLen; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rem = new Array(ecLen).fill(0);
  for (const d of data) { const f = d ^ rem.shift()!; rem.push(0); if (f) gen.slice(1).forEach((g, j) => { rem[j] ^= mul(g, f); }); }
  return rem as number[];
}
const bch = (v: number, poly: number, bits: number) => { let r = v << bits; const top = poly.toString(2).length - 1; for (let i = (v << bits).toString(2).length - 1; i >= top; i--) if ((r >> i) & 1) r ^= poly << (i - top); return (v << bits) | r; };

export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const ver = BLOCKS.findIndex((b) => b[1] * b[2] + b[3] * b[4] >= bytes.length + (bytes.length > 255 ? 3 : 2)) + 1;
  if (ver < 1) throw new Error("QR payload too long");
  const [ecLen, g1, d1, g2, d2] = BLOCKS[ver - 1], capacity = g1 * d1 + g2 * d2, n = 17 + 4 * ver;

  // Bit stream: mode 0100, 8-bit length, data, terminator, padding.
  const bits: number[] = [];
  const put = (v: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(4, 4); put(bytes.length, ver >= 10 ? 16 : 8); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, capacity * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const cw: number[] = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let p = 0; cw.length < capacity; p++) cw.push(p % 2 ? 0x11 : 0xec);

  // Split into blocks, add Reed–Solomon codewords, interleave.
  const blocks: number[][] = []; let at = 0;
  for (let b = 0; b < g1 + g2; b++) { const len = b < g1 ? d1 : d2; blocks.push(cw.slice(at, at + len)); at += len; }
  const ecs = blocks.map((b) => rsEncode(b, ecLen)), final: number[] = [];
  for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach((b) => { if (i < b.length) final.push(b[i]); });
  for (let i = 0; i < ecLen; i++) ecs.forEach((e) => final.push(e[i]));
  const stream: number[] = []; final.forEach((c) => put2(stream, c));
  function put2(a: number[], c: number) { for (let i = 7; i >= 0; i--) a.push((c >> i) & 1); }

  // Function patterns.
  const m: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false)), fn: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r: number, c: number, v: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = v; fn[r][c] = true; } };
  const finder = (r0: number, c0: number) => { for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) { const on = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)); set(r0 + dr, c0 + dc, on); } };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const al = ALIGN[ver - 1];
  for (const r of al) for (const c of al) { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (r === al[al.length - 1] && c === 6)) continue; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1); }
  set(n - 8, 8, true); // dark module
  const fmtPos: [number, number][][] = [[...Array(6)].map((_, i) => [8, i] as [number, number]).concat([[8, 7], [8, 8], [7, 8]], [...Array(6)].map((_, i) => [5 - i, 8] as [number, number])),
    [...Array(7)].map((_, i) => [n - 1 - i, 8] as [number, number]).concat([...Array(8)].map((_, i) => [8, n - 8 + i] as [number, number]))];
  fmtPos.flat().forEach(([r, c]) => set(r, c, false)); // reserve
  if (ver >= 7) { const v = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const bit = ((v >> i) & 1) === 1, a = Math.floor(i / 3), b = (i % 3) + n - 11; set(a, b, bit); set(b, a, bit); } }

  // Place data in the zig-zag, then pick the best mask.
  const place = (mask: number) => {
    const g = m.map((row) => row.slice()); let k = 0, up = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const r = up ? n - 1 - i : i, c = col - j; if (fn[r][c]) continue;
        const bit = k < stream.length ? stream[k++] === 1 : false;
        const inv = [(r + c) % 2 === 0, r % 2 === 0, c % 3 === 0, (r + c) % 3 === 0, (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, ((r * c) % 2) + ((r * c) % 3) === 0, (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (((r + c) % 2) + ((r * c) % 3)) % 2 === 0][mask];
        g[r][c] = bit !== inv;
      }
      up = !up;
    }
    const f = bch(mask, 0x537, 10) ^ 0x5412; // EC level M = 00
    fmtPos.forEach((pos) => pos.forEach(([r, c], i) => { g[r][c] = ((f >> (i < 15 ? 14 - i : 0)) & 1) === 1; }));
    return g;
  };
  const penalty = (g: boolean[][]) => {
    let p = 0;
    const line = (get: (i: number) => boolean) => { let run = 1; for (let i = 1; i < n; i++) { if (get(i) === get(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } };
    for (let i = 0; i < n; i++) { line((j) => g[i][j]); line((j) => g[j][i]); }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) p += 3;
    const pat = [true, false, true, true, true, false, true, false, false, false, false];
    for (let r = 0; r < n; r++) for (let c = 0; c <= n - 11; c++) for (const rev of [false, true]) {
      const q = rev ? [...pat].reverse() : pat;
      if (q.every((v, i) => g[r][c + i] === v)) p += 40; if (q.every((v, i) => g[c + i][r] === v)) p += 40;
    }
    const dark = g.flat().filter(Boolean).length; p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return p;
  };
  let best = place(0), bestP = penalty(best);
  for (let mk = 1; mk < 8; mk++) { const g = place(mk), p = penalty(g); if (p < bestP) { best = g; bestP = p; } }
  return best;
}

/** Paints a matrix onto a canvas with a 4-module quiet zone. */
export function drawQr(ctx: CanvasRenderingContext2D, matrix: boolean[][], x: number, y: number, size: number) {
  const q = 4, cell = size / (matrix.length + q * 2);
  ctx.fillStyle = "#fff"; ctx.fillRect(x, y, size, size); ctx.fillStyle = "#000";
  matrix.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(Math.round(x + (c + q) * cell), Math.round(y + (r + q) * cell), Math.ceil(cell), Math.ceil(cell)); }));
}
