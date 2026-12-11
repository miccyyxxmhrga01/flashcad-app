import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const iconsDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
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

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  if (dx <= 0 && dy <= 0) return true;
  if (dx > 0 && dy > 0) return dx * dx + dy * dy <= r * r;
  return dx <= 0 ? dy <= r : dx <= r;
}

function blend(dst, idx, r, g, b, a) {
  const inv = 1 - a;
  dst[idx] = Math.round(dst[idx] * inv + r * a);
  dst[idx + 1] = Math.round(dst[idx + 1] * inv + g * a);
  dst[idx + 2] = Math.round(dst[idx + 2] * inv + b * a);
  dst[idx + 3] = 255;
}

function drawFlippyyIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const padding = maskable ? 0.8 : 1.0;

  // Base Periwinkle Dawn soft background #E8EDF5
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const t = (x + y) / (2 * size);
      rgba[idx] = Math.round(238 - t * 12);
      rgba[idx + 1] = Math.round(242 - t * 10);
      rgba[idx + 2] = Math.round(249 - t * 8);
      rgba[idx + 3] = 255;
    }
  }

  // Soft back card (rotated -9 deg, warm coral-peach accent tint)
  const cos1 = Math.cos((-9 * Math.PI) / 180);
  const sin1 = Math.sin((-9 * Math.PI) / 180);
  // Front card (rotated +5 deg, indigo -> sky cyan gradient)
  const cos2 = Math.cos((5 * Math.PI) / 180);
  const sin2 = Math.sin((5 * Math.PI) / 180);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x / scale - 256) / padding + 256;
      const ny = (y / scale - 256) / padding + 256;

      // Back card shadow + body
      const bx = (nx - 232) * cos1 + (ny - 254) * sin1;
      const by = -(nx - 232) * sin1 + (ny - 254) * cos1;
      if (insideRoundedRect(bx, by, 0, 0, 108, 136, 28)) {
        const gt = Math.min(1, Math.max(0, (nx + ny - 200) / 300));
        const r = Math.round(251 * (1 - gt) + 253 * gt);
        const g = Math.round(113 * (1 - gt) + 186 * gt);
        const b = Math.round(133 * (1 - gt) + 116 * gt);
        blend(rgba, idx, r, g, b, 0.92);
      }

      // Drop shadow under front card
      const sx = (nx - 278) * cos2 + (ny - 270) * sin2;
      const sy = -(nx - 278) * sin2 + (ny - 270) * cos2;
      if (insideRoundedRect(sx, sy, 0, 0, 114, 142, 30)) {
        blend(rgba, idx, 99, 102, 241, 0.16);
      }

      // Front gradient card (#6366F1 -> #38BDF8)
      const fx = (nx - 272) * cos2 + (ny - 256) * sin2;
      const fy = -(nx - 272) * sin2 + (ny - 256) * cos2;
      if (insideRoundedRect(fx, fy, 0, 0, 110, 138, 28)) {
        const gt = Math.min(1, Math.max(0, (fx + 110 + fy + 138) / 496));
        const r = Math.round(99 * (1 - gt) + 56 * gt);
        const g = Math.round(102 * (1 - gt) + 189 * gt);
        const b = Math.round(241 * (1 - gt) + 248 * gt);
        blend(rgba, idx, r, g, b, 1);

        // Minimal tactile lines inside the front card
        if (insideRoundedRect(fx, fy, -14, -46, 52, 8, 4)) {
          blend(rgba, idx, 255, 255, 255, 0.92);
        } else if (insideRoundedRect(fx, fy, -4, -14, 62, 7, 3.5)) {
          blend(rgba, idx, 255, 255, 255, 0.65);
        } else if (insideRoundedRect(fx, fy, -18, 16, 48, 7, 3.5)) {
          blend(rgba, idx, 255, 255, 255, 0.55);
        } else if (insideRoundedRect(fx, fy, 42, 74, 24, 14, 7)) {
          blend(rgba, idx, 255, 255, 255, 0.88);
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

const svgLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="flippyy-primary" x1="24" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
    <linearGradient id="flippyy-warm" x1="16" y1="24" x2="88" y2="104" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FB7185"/>
      <stop offset="100%" stop-color="#FDBA74"/>
    </linearGradient>
  </defs>
  <rect x="22" y="22" width="58" height="76" rx="14" transform="rotate(-10 51 60)" fill="url(#flippyy-warm)" opacity="0.95"/>
  <rect x="44" y="24" width="60" height="78" rx="14" transform="rotate(6 74 63)" fill="url(#flippyy-primary)"/>
  <rect x="54" y="42" width="32" height="6" rx="3" transform="rotate(6 74 63)" fill="#FFFFFF" opacity="0.94"/>
  <rect x="54" y="54" width="38" height="5" rx="2.5" transform="rotate(6 74 63)" fill="#FFFFFF" opacity="0.65"/>
  <rect x="54" y="65" width="28" height="5" rx="2.5" transform="rotate(6 74 63)" fill="#FFFFFF" opacity="0.55"/>
</svg>
`;

fs.writeFileSync(path.join(iconsDir, "flippyy-logo.svg"), svgLogo);
fs.writeFileSync(path.join(iconsDir, "icon-192.png"), drawFlippyyIcon(192, false));
fs.writeFileSync(path.join(iconsDir, "icon-512.png"), drawFlippyyIcon(512, false));
fs.writeFileSync(path.join(iconsDir, "icon-maskable-512.png"), drawFlippyyIcon(512, true));
fs.writeFileSync(path.join(iconsDir, "apple-touch-icon.png"), drawFlippyyIcon(180, false));
console.log("[generate-icons] Generated Flippyy SVG and PNG icons in public/icons/");
