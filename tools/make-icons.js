// Draws the app icons (spending blocks) as PNG files. Run: node tools/make-icons.js
import zlib from 'node:zlib'; import fs from 'node:fs'; import path from 'node:path';
const out = path.join(import.meta.dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#2B3FF2'), R = .035;
const TILES = [[.2, .2, .34, .6, '#FF9A4D'], [.56, .2, .24, .34, '#FFD23F'], [.56, .56, .24, .24, '#FF8AC4']].map(([x, y, w, h, c]) => [x, y, w, h, hex(c)]);
function colour(x, y) {
  for (const [tx, ty, w, h, c] of TILES) {
    const dx = Math.abs(x - tx - w / 2) - (w / 2 - R), dy = Math.abs(y - ty - h / 2) - (h / 2 - R);
    if (Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) <= R) return c;
  }
  return BG;
}
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), b = Buffer.alloc(body.length + 8);
  b.writeUInt32BE(data.length, 0); body.copy(b, 4); b.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return b;
};
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1)), k = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sum = [0, 0, 0];
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) colour((x + (a + .5) / k) / n, (y + (b + .5) / k) / n).forEach((v, i) => { sum[i] += v; });
    sum.forEach((v, i) => { raw[y * (n * 3 + 1) + 1 + x * 3 + i] = Math.round(v / (k * k)); });
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2;
  fs.writeFileSync(path.join(out, `icon-${n}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
