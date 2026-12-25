// Generates the Hive Scout app icons as PNG files (no external dependencies).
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Geometry helpers (normalized coordinates, origin at center) ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * clamp(t);
function hexDist(x, y, R) {
  // Distance to a pointy-top hexagon of "radius" R (negative inside).
  const q = Math.abs(x);
  const r = Math.abs(y);
  const flat = R - r - q / Math.sqrt(3);
  const side = (Math.sqrt(3) / 2) * R - q;
  return -Math.min(flat, side);
}
function roundedRect(x, y, cx, cy, hw, hh, rad) {
  const dx = Math.abs(x - cx) - (hw - rad);
  const dy = Math.abs(y - cy) - (hh - rad);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return outside + Math.min(Math.max(dx, dy), 0) - rad; // negative inside
}

/* ---------- Scene ---------- */
function scene(u, v, { rounded, scale }) {
  const x0 = u - 0.5;
  const y0 = v - 0.5;

  // Outer silhouette
  let alpha = 255;
  if (rounded) {
    const d = roundedRect(x0, y0, 0, 0, 0.5, 0.5, 0.225);
    if (d > 0) alpha = 0;
  }
  if (alpha === 0) return [0, 0, 0, 0];

  // Background: deep warm black with an amber glow behind the hero hex.
  const dist = Math.hypot(x0, y0 + 0.03);
  const glow = Math.pow(clamp(1 - dist / 0.62), 2.2);
  let r = mix(16, 96, glow);
  let g = mix(12, 54, glow);
  let b = mix(8, 10, glow);
  r += (0.5 - v) * 6;
  g += (0.5 - v) * 4;

  // Comb pattern: outlined hex cells around the hero.
  const HX = 0.118;
  const HY = 0.102;
  const row = Math.round(v / HY);
  const off = row % 2 === 0 ? 0 : HX / 2;
  const cxi = Math.round((u - off) / HX);
  const hcx = cxi * HX + off - 0.5;
  const hcy = row * HY - 0.5;
  const hd = hexDist(u - 0.5 - hcx, v - 0.5 - hcy, 0.068);
  const ring = Math.abs(hd + 0.006) < 0.0065;
  const combR = Math.hypot(hcx, hcy);
  if (ring && combR > 0.3 && combR < 0.72) {
    const t = 0.18 * (1 - clamp((combR - 0.3) / 0.42));
    r = mix(r, 255, t);
    g = mix(g, 196, t);
    b = mix(b, 70, t);
  }

  const s = scale;
  const X = x0 / s;
  const Y = y0 / s;

  const paintHex = (cx, cy, R, top, bottom) => {
    const d = hexDist(X - cx, Y - cy, R);
    if (d < 0) {
      const t = clamp((Y - cy + R) / (2 * R));
      return [mix(top[0], bottom[0], t), mix(top[1], bottom[1], t), mix(top[2], bottom[2], t)];
    }
    return null;
  };

  const smallA = paintHex(0.325, -0.3, 0.082, [255, 226, 140], [255, 190, 58]);
  const smallB = paintHex(-0.325, 0.3, 0.082, [255, 214, 110], [244, 160, 20]);
  let fill = null;
  if (smallA) fill = smallA;
  if (smallB) fill = smallB;
  if (fill) {
    const edgeA = smallA ? -hexDist(X - 0.325, Y + 0.3, 0.082) : 9;
    const edgeB = smallB ? -hexDist(X + 0.325, Y - 0.3, 0.082) : 9;
    const k = Math.min(edgeA, edgeB) < 0.008 ? 0.72 : 1;
    return [fill[0] * k, fill[1] * k, fill[2] * k, 255];
  }

  // Hero hexagon with honey gradient.
  const R = 0.33;
  const heroD = hexDist(X, Y, R);
  if (heroD < 0) {
    const t = clamp((Y + R) / (2 * R));
    let hr = mix(255, 240, t);
    let hg = mix(222, 158, t);
    let hb = mix(116, 20, t);
    if (heroD > -0.012) {
      const k = 1 - clamp(-heroD / 0.012);
      hr = mix(hr, 255, 0.35 * k);
      hg = mix(hg, 240, 0.35 * k);
      hb = mix(hb, 190, 0.35 * k);
    }
    // Dark "H" cut into the hexagon.
    const barL = roundedRect(X, Y, -0.105, 0, 0.036, 0.165, 0.02);
    const barR = roundedRect(X, Y, 0.105, 0, 0.036, 0.165, 0.02);
    const barM = roundedRect(X, Y, 0, 0, 0.105, 0.036, 0.015);
    const inH = Math.min(barL, barR, barM) < 0;
    if (inH) {
      hr = mix(38, 26, clamp((Y + 0.16) / 0.32));
      hg = mix(26, 17, clamp((Y + 0.16) / 0.32));
      hb = mix(14, 9, clamp((Y + 0.16) / 0.32));
    }
    return [hr, hg, hb, 255];
  }

  return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255), 255];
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
writeFileSync(join(OUT, 'icons/icon-192.png'), render(192, { rounded: true, scale: 0.86 }));
writeFileSync(join(OUT, 'icons/icon-512.png'), render(512, { rounded: true, scale: 0.86 }));
writeFileSync(join(OUT, 'icons/maskable-512.png'), render(512, { rounded: false, scale: 0.8 }));
writeFileSync(join(OUT, 'apple-touch-icon.png'), render(180, { rounded: false, scale: 0.82 }));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="g" cx="50%" cy="44%" r="70%">
      <stop offset="0" stop-color="#60360a"/>
      <stop offset=".55" stop-color="#1d140b"/>
      <stop offset="1" stop-color="#100c08"/>
    </radialGradient>
    <linearGradient id="honey" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffde74"/>
      <stop offset="1" stop-color="#f09e14"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <path d="M54 9l4.3 2.5v5L54 19l-4.3-2.5v-5z" fill="#ffd66e"/>
  <path d="M10 45l4.3 2.5v5L10 55l-4.3-2.5v-5z" fill="#f6b02a"/>
  <path d="M32 11l16.5 9.5v19L32 49 15.5 39.5v-19z" fill="url(#honey)"/>
  <path d="M25 22h4.6v8h4.8v-8H39v20h-4.6v-7.6h-4.8V42H25z" fill="#1a1108"/>
</svg>
`;
writeFileSync(join(OUT, 'favicon.svg'), svg);

console.log('Icons written to public/');
