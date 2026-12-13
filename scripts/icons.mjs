// Іконки PWA без залежностей: кільце-«пончик» (отвір 68%, ¾ заповнено) на графітовому фоні.
// Запуск: node scripts/icons.mjs → public/icon-192.png, icon-512.png (maskable — уміст у безпечній зоні 80%)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0x47, 0x55, 0x69], TRACK = [0x6b, 0x77, 0x88], ARC = [0xef, 0xc0, 0x7b];
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };

function png(S) {
  const R = S * 0.3, w = R * 0.32, rows = [];
  for (let y = 0; y < S; y++) {
    const row = [0];
    for (let x = 0; x < S; x++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {   // 16 вибірок — згладжування країв
        const dx = x + (sx + 0.5) / 4 - S / 2, dy = y + (sy + 0.5) / 4 - S / 2, d = Math.hypot(dx, dy);
        const a = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI);   // від 12 години за годинниковою
        const c = Math.abs(d - (R - w / 2)) <= w / 2 ? (a <= 1.5 * Math.PI ? ARC : TRACK) : BG;
        acc = acc.map((v, i) => v + c[i] / 16);
      }
      row.push(...acc.map(Math.round));
    }
    rows.push(Buffer.from(row));
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
for (const S of [192, 512]) writeFileSync(new URL(`../public/icon-${S}.png`, import.meta.url), png(S));
writeFileSync(new URL('../public/apple-touch-icon.png', import.meta.url), png(180));
