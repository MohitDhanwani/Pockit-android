// Renders Pockit's app icons (iOS, Android adaptive layers, monochrome, favicon,
// splash) from code, so the artwork stays reproducible without design tools.
// Run: node scripts/generate-icons.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

/* ── Glyph: geometric lowercase "p" + dot, in design units ──────────────── */
// Bounding box ≈ x 50..482, y 0..564 → centre (266, 282).
const RING = { cx: 260, cy: 210, mid: 162, half: 48 };
const STEM = { x: 98, y0: 210, y1: 512, r: 48 };
const DOT = { cx: 424, cy: 512, r: 52 };
const GLYPH_CENTER = { x: 266, y: 282 };

const sdRing = (x, y) => Math.abs(Math.hypot(x - RING.cx, y - RING.cy) - RING.mid) - RING.half;
const sdStem = (x, y) => {
  const cy = Math.min(Math.max(y, STEM.y0), STEM.y1);
  return Math.hypot(x - STEM.x, y - cy) - STEM.r;
};
const sdP = (x, y) => Math.min(sdRing(x, y), sdStem(x, y));
const sdDot = (x, y) => Math.hypot(x - DOT.cx, y - DOT.cy) - DOT.r;

/* ── Colour helpers ─────────────────────────────────────────────────────── */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);

const BG = hex('#0A0A0D');
const EMERALD = hex('#10B981');
const INDIGO = hex('#818CF8');
const G0 = hex('#A7F3D0');
const G1 = hex('#34D399');
const G2 = hex('#059669');
const DOT_COLOR = hex('#F4F4F5');

/** Porter-Duff "source over" for straight (non-premultiplied) alpha. */
function over(dst, dstA, src, srcA) {
  if (srcA <= 0) return [dst, dstA];
  const a = srcA + dstA * (1 - srcA);
  return [dst.map((d, i) => (src[i] * srcA + d * dstA * (1 - srcA)) / a), a];
}

function glyphGradient(u, v) {
  // Diagonal light → deep emerald, top-left to bottom-right.
  const t = clamp01((u + v) / 1000);
  return t < 0.5 ? mix(G0, G1, smooth(t / 0.5)) : mix(G1, G2, smooth((t - 0.5) / 0.5));
}

function background(px, py, size) {
  const x = px / size;
  const y = py / size;
  let c = BG;
  const g1 = clamp01(1 - Math.hypot(x - 0.32, y - 0.22) / 0.8);
  c = mix(c, EMERALD, 0.3 * g1 * g1);
  const g2 = clamp01(1 - Math.hypot(x - 0.92, y - 0.98) / 0.7);
  c = mix(c, INDIGO, 0.2 * g2 * g2);
  return c;
}

/**
 * @param {object} o
 * @param {number} o.size     output px
 * @param {number} o.scale    glyph scale as a fraction of `size` per 1024
 * @param {'full'|'foreground'|'background'|'mono'} o.mode
 */
function render({ size, scale, mode }) {
  const png = new PNG({ width: size, height: size });
  const s = (scale * size) / 1024; // design units → px
  const ox = size / 2 - GLYPH_CENTER.x * s;
  const oy = size / 2 - GLYPH_CENTER.y * s;
  const aa = 1 / s; // one output pixel in design units

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5 - ox) / s;
      const v = (py + 0.5 - oy) / s;
      let rgb = [0, 0, 0];
      let a = 0;

      if (mode === 'full' || mode === 'background') {
        rgb = background(px, py, size);
        a = 1;
      }

      if (mode !== 'background') {
        const dP = sdP(u, v);
        const dD = sdDot(u, v);
        if (mode === 'mono') {
          const cov = clamp01(0.5 - Math.min(dP, dD) / aa);
          rgb = [255, 255, 255];
          a = cov;
        } else {
          // Soft emerald halo behind the glyph, then the glyph, then the dot.
          [rgb, a] = over(rgb, a, EMERALD, 0.32 * Math.exp(-Math.max(dP, 0) / 46));
          [rgb, a] = over(rgb, a, glyphGradient(u, v), clamp01(0.5 - dP / aa));
          [rgb, a] = over(rgb, a, DOT_COLOR, clamp01(0.5 - dD / aa));
        }
      }

      const idx = (py * size + px) * 4;
      png.data[idx] = Math.round(rgb[0]);
      png.data[idx + 1] = Math.round(rgb[1]);
      png.data[idx + 2] = Math.round(rgb[2]);
      png.data[idx + 3] = Math.round(a * 255);
    }
  }
  return PNG.sync.write(png);
}

const out = (name, buf) => {
  writeFileSync(new URL(`../assets/${name}`, import.meta.url), buf);
  console.log('wrote assets/' + name);
};

// iOS / store icon: opaque, full bleed (the OS applies the corner mask).
out('icon.png', render({ size: 1024, scale: 0.95, mode: 'full' }));
// Android adaptive icon: glyph kept inside the 66dp safe zone.
out('android-icon-foreground.png', render({ size: 1024, scale: 0.74, mode: 'foreground' }));
out('android-icon-background.png', render({ size: 1024, scale: 0.74, mode: 'background' }));
out('android-icon-monochrome.png', render({ size: 1024, scale: 0.74, mode: 'mono' }));
out('favicon.png', render({ size: 48, scale: 1.05, mode: 'full' }));
out('splash-icon.png', render({ size: 1024, scale: 0.8, mode: 'foreground' }));
