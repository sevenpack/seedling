// Generates the PWA icons (SVG + PNGs) without any image dependencies.
// Run: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../public/icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

// Scene in a 0..1 unit square.
const SKY_TOP = [207, 232, 243];
const SKY_BOTTOM = [247, 227, 195];
const shapes = [
  { kind: 'circle', cx: 0.74, cy: 0.26, r: 0.1, color: [255, 236, 160] },
  { kind: 'poly', pts: [[0.3, 0.62], [0.7, 0.62], [0.64, 0.86], [0.36, 0.86]], color: [201, 111, 69] },
  { kind: 'poly', pts: [[0.27, 0.6], [0.73, 0.6], [0.73, 0.66], [0.27, 0.66]], color: [179, 95, 58] },
  { kind: 'capsule', x1: 0.5, y1: 0.61, x2: 0.5, y2: 0.4, r: 0.022, color: [116, 81, 58] },
  { kind: 'ellipse', cx: 0.4, cy: 0.38, rx: 0.12, ry: 0.06, rot: 0.5, color: [106, 175, 92] },
  { kind: 'ellipse', cx: 0.6, cy: 0.33, rx: 0.13, ry: 0.065, rot: -0.55, color: [92, 158, 106] },
];

function inside(s, x, y) {
  switch (s.kind) {
    case 'circle':
      return (x - s.cx) ** 2 + (y - s.cy) ** 2 <= s.r ** 2;
    case 'ellipse': {
      const c = Math.cos(-s.rot), n = Math.sin(-s.rot);
      const dx = x - s.cx, dy = y - s.cy;
      const u = dx * c - dy * n, v = dx * n + dy * c;
      return (u / s.rx) ** 2 + (v / s.ry) ** 2 <= 1;
    }
    case 'capsule': {
      const vx = s.x2 - s.x1, vy = s.y2 - s.y1;
      const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (y - s.y1) * vy) / (vx * vx + vy * vy)));
      return (x - s.x1 - vx * t) ** 2 + (y - s.y1 - vy * t) ** 2 <= s.r ** 2;
    }
    case 'poly': {
      let inP = false;
      for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
        const [xi, yi] = s.pts[i], [xj, yj] = s.pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inP = !inP;
      }
      return inP;
    }
  }
}

function render(size, { maskable }) {
  const px = Buffer.alloc(size * size * 4);
  const SS = 3;
  const content = maskable ? 0.78 : 1; // keep art inside the maskable safe zone
  const radius = maskable ? 0 : 0.22;
  for (let py = 0; py < size; py++) {
    for (let pxi = 0; pxi < size; pxi++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const X = (pxi + (sx + 0.5) / SS) / size;
          const Y = (py + (sy + 0.5) / SS) / size;
          // Rounded-square mask
          if (radius > 0) {
            const qx = Math.max(Math.abs(X - 0.5) - (0.5 - radius), 0);
            const qy = Math.max(Math.abs(Y - 0.5) - (0.5 - radius), 0);
            if (qx * qx + qy * qy > radius * radius) continue;
          }
          let col = SKY_TOP.map((v, i) => v + (SKY_BOTTOM[i] - v) * Y);
          const ux = (X - 0.5) / content + 0.5;
          const uy = (Y - 0.5) / content + 0.5;
          for (const s of shapes) if (inside(s, ux, uy)) col = s.color;
          r += col[0]; g += col[1]; b += col[2]; a += 255;
        }
      }
      const n = SS * SS;
      const o = (py * size + pxi) * 4;
      const cov = a / 255;
      px[o] = cov ? r / cov : 0;
      px[o + 1] = cov ? g / cov : 0;
      px[o + 2] = cov ? b / cov : 0;
      px[o + 3] = a / n;
    }
  }
  return encodePng(size, size, px);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function svg() {
  const toSvg = (s) => {
    const fill = `rgb(${s.color.join(',')})`;
    switch (s.kind) {
      case 'circle': return `<circle cx="${s.cx * 100}" cy="${s.cy * 100}" r="${s.r * 100}" fill="${fill}"/>`;
      case 'ellipse': return `<ellipse cx="${s.cx * 100}" cy="${s.cy * 100}" rx="${s.rx * 100}" ry="${s.ry * 100}" transform="rotate(${(s.rot * 180) / Math.PI} ${s.cx * 100} ${s.cy * 100})" fill="${fill}"/>`;
      case 'capsule': return `<line x1="${s.x1 * 100}" y1="${s.y1 * 100}" x2="${s.x2 * 100}" y2="${s.y2 * 100}" stroke="${fill}" stroke-width="${s.r * 200}" stroke-linecap="round"/>`;
      case 'poly': return `<polygon points="${s.pts.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}" fill="${fill}"/>`;
    }
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${SKY_TOP})"/><stop offset="1" stop-color="rgb(${SKY_BOTTOM})"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#g)"/>${shapes.map(toSvg).join('')}</svg>\n`;
}

writeFileSync(new URL('icon.svg', OUT), svg());
writeFileSync(new URL('icon-192.png', OUT), render(192, { maskable: false }));
writeFileSync(new URL('icon-512.png', OUT), render(512, { maskable: false }));
writeFileSync(new URL('icon-maskable-512.png', OUT), render(512, { maskable: true }));
console.log('Icons written to public/icons/');
