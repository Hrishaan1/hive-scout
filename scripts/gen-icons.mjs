// Generates the FirstPick app icons as PNG files (no external dependencies).
// Mark-only design: a scorebug tile split red and blue with F and P blocks.
// Usage: node scripts/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');

/* ---------- PNG encoding ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Colors ---------- */
const PAPER = [243, 236, 221];
const INK = [20, 18, 15];
const RED = [230, 51, 41];
const BLUE = [31, 79, 216];
const AMBER = [255, 180, 0];
const CREAM = [255, 249, 236];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function inRect(x, y, x0, y0, x1, y1) {
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function roundedTile(x, y, half, radius) {
  const dx = Math.abs(x) - (half - radius);
  const dy = Math.abs(y) - (half - radius);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

// u, v in 0..1; returns [r, g, b, a]
function scene(u, v, { rounded, scale }) {
  let x0 = u - 0.5;
  let y0 = v - 0.5;

  if (rounded && roundedTile(x0, y0, 0.5, 0.16) > 0) return [0, 0, 0, 0];

  // Paper base
  let rgb = PAPER;

  // Content is scaled around the center for maskable safe zones.
  x0 /= scale;
  y0 /= scale;
  const x = x0 + 0.5;
  const y = y0 + 0.5;
  const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;

  if (inside) {
    const F = 0.05; // ink frame thickness
    if (x < F || x > 1 - F || y < F || y > 1 - F) {
      rgb = INK;
    } else {
      const bx = (x - F) / (1 - 2 * F); // 0..1 inside the frame
      const by = (y - F) / (1 - 2 * F);
      const barTop = 0.73; // top of the bottom score bar
      if (by >= barTop) {
        // Bottom ink bar with amber ticks
        rgb = INK;
        const ticks = [
          [0.08, 0.22],
          [0.28, 0.42],
          [0.48, 0.62],
          [0.68, 0.82],
        ];
        for (const [a, b] of ticks) {
          if (bx >= a && bx <= b) {
            rgb = AMBER;
            break;
          }
        }
      } else {
        rgb = bx < 0.5 ? RED : BLUE;
        const nx = bx * 2; // 0..1 within each half
        // Cream letter blocks, mapped into the upper area (by 0..0.73)
        const ny = by / barTop;
        let inLetter = false;
        if (bx < 0.5) {
          // F
          inLetter =
            inRect(nx, ny, 0.2, 0.18, 0.34, 0.86) ||
            inRect(nx, ny, 0.2, 0.18, 0.74, 0.33) ||
            inRect(nx, ny, 0.2, 0.46, 0.64, 0.6);
        } else {
          // P
          inLetter =
            inRect(nx, ny, 0.24, 0.18, 0.38, 0.86) ||
            inRect(nx, ny, 0.24, 0.18, 0.74, 0.33) ||
            inRect(nx, ny, 0.24, 0.47, 0.68, 0.6) ||
            inRect(nx, ny, 0.64, 0.18, 0.78, 0.6);
        }
        if (inLetter) rgb = CREAM;
      }
    }
  }

  return [rgb[0], rgb[1], rgb[2], 255];
}

function render(size, opts) {
  const SS = 3;
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (px + (sx + 0.5) / SS) / size;
          const v = (py + (sy + 0.5) / SS) / size;
          const c = scene(u, v, opts);
          const al = c[3] / 255;
          r += c[0] * al;
          g += c[1] * al;
          b += c[2] * al;
          a += al;
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      buf[i] = Math.round(a > 0 ? r / a : 0);
      buf[i + 1] = Math.round(a > 0 ? g / a : 0);
      buf[i + 2] = Math.round(a > 0 ? b / a : 0);
      buf[i + 3] = Math.round((a / n) * 255);
    }
  }
  return encodePNG(size, size, buf);
}

mkdirSync(join(OUT, 'icons'), { recursive: true });
writeFileSync(join(OUT, 'icons/icon-192.png'), render(192, { rounded: true, scale: 0.9 }));
writeFileSync(join(OUT, 'icons/icon-512.png'), render(512, { rounded: true, scale: 0.9 }));
writeFileSync(join(OUT, 'icons/maskable-512.png'), render(512, { rounded: false, scale: 0.8 }));
writeFileSync(join(OUT, 'apple-touch-icon.png'), render(180, { rounded: false, scale: 0.84 }));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="11" fill="#f3ecdd"/>
  <rect x="3" y="3" width="58" height="58" fill="#14120f"/>
  <rect x="6" y="6" width="26" height="40" fill="#e63329"/>
  <rect x="32" y="6" width="26" height="40" fill="#1f4fd8"/>
  <rect x="6" y="46" width="52" height="12" fill="#14120f"/>
  <rect x="10" y="50" width="6" height="4" fill="#ffb400"/>
  <rect x="20" y="50" width="6" height="4" fill="#ffb400"/>
  <rect x="30" y="50" width="6" height="4" fill="#ffb400"/>
  <rect x="40" y="50" width="6" height="4" fill="#ffb400"/>
  <path d="M12 14h14v5h-9v3h7v5h-7v10h-5z" fill="#fff9ec"/>
  <path d="M39 14h10v14h-5v-9h-5zm0 19h5v8h-5z" fill="#fff9ec" transform="translate(-3 0)"/>
</svg>
`;
writeFileSync(join(OUT, 'favicon.svg'), svg);

console.log('FirstPick icons written to public/');
