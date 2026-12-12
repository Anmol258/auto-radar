import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_DIR = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(rgba, width, x, y, r, g, b, a = 1) {
  if (x < 0 || y < 0 || x >= width || y >= width || a <= 0) return;
  const idx = (y * width + x) * 4;
  const srcA = Math.min(1, Math.max(0, a));
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function sdfRoundedRect(px, py, cx, cy, hw, hh, radius) {
  const dx = Math.abs(px - cx) - hw + radius;
  const dy = Math.abs(py - cy) - hh + radius;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius;
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const cornerRadius = maskable ? 0 : size * 0.22;

  // Background gradient (deep indigo -> vibrant blue-indigo)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = maskable
        ? -10
        : sdfRoundedRect(x + 0.5, y + 0.5, cx, cy, size / 2, size / 2, cornerRadius);

      if (dist <= 1) {
        const alpha = dist <= 0 ? 1 : Math.max(0, 1 - dist);
        const t = (x + y) / (2 * size);
        const r = Math.round(37 + t * 38);   // #2563eb -> #4f46e5
        const g = Math.round(56 + t * 18);
        const b = Math.round(180 + t * 65);
        blendPixel(rgba, size, x, y, r, g, b, alpha);
      }
    }
  }

  const s = size / 512;

  // Radar rings (upper half behind car)
  const radarCx = 256 * s;
  const radarCy = 225 * s;
  for (const ringR of [165 * s, 118 * s]) {
    const stroke = 10 * s;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - radarCx;
        const dy = y + 0.5 - radarCy;
        if (dy > 20 * s) continue;
        const d = Math.abs(Math.hypot(dx, dy) - ringR) - stroke / 2;
        if (d < 1.2) {
          const a = (d <= 0 ? 1 : Math.max(0, 1 - d / 1.2)) * 0.35;
          blendPixel(rgba, size, x, y, 191, 219, 254, a);
        }
      }
    }
  }

  // Car silhouette (cabin + body + wheels)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Lower body
      const bodyDist = sdfRoundedRect(px, py, 256 * s, 305 * s, 146 * s, 46 * s, 24 * s);
      // Cabin roof
      const cabinDist = sdfRoundedRect(px, py, 256 * s, 246 * s, 88 * s, 36 * s, 26 * s);
      const carDist = Math.min(bodyDist, cabinDist);

      if (carDist <= 1.2) {
        const a = carDist <= 0 ? 1 : Math.max(0, 1 - carDist / 1.2);
        blendPixel(rgba, size, x, y, 255, 255, 255, a);
      }

      // Windshield cutout (tinted indigo)
      const windDist = sdfRoundedRect(px, py, 256 * s, 243 * s, 66 * s, 21 * s, 12 * s);
      if (windDist <= 1) {
        const a = windDist <= 0 ? 1 : Math.max(0, 1 - windDist);
        blendPixel(rgba, size, x, y, 56, 78, 209, a);
      }

      // Headlights
      for (const lx of [144 * s, 368 * s]) {
        const ld = Math.hypot(px - lx, py - 296 * s) - 14 * s;
        if (ld <= 1) {
          const a = ld <= 0 ? 1 : Math.max(0, 1 - ld);
          blendPixel(rgba, size, x, y, 253, 224, 71, a);
        }
      }

      // Wheels (dark outer + white hub)
      for (const wx of [166 * s, 346 * s]) {
        const outer = Math.hypot(px - wx, py - 352 * s) - 34 * s;
        if (outer <= 1.2) {
          const a = outer <= 0 ? 1 : Math.max(0, 1 - outer / 1.2);
          blendPixel(rgba, size, x, y, 15, 23, 42, a);
        }
        const hub = Math.hypot(px - wx, py - 352 * s) - 14 * s;
        if (hub <= 1) {
          const a = hub <= 0 ? 1 : Math.max(0, 1 - hub);
          blendPixel(rgba, size, x, y, 226, 232, 240, a);
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

const specs = [
  { name: 'apple-touch-icon.png', size: 180, maskable: true },
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
];

for (const spec of specs) {
  const png = renderIcon(spec.size, spec.maskable);
  const outPath = path.join(OUTPUT_DIR, spec.name);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
