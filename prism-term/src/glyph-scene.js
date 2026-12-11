// The portable glyph-scene format stores square image samples as rows of decimal
// brightness and palette indices. Its effects use source coordinates.
import { parse, mix } from './color.js';
import { legible } from './palettes.js';
import { charWidth } from './width.js';

const EFFECTS = new Set(['embers', 'rain', 'sparkle', 'spiral', 'swirl']);
const TAU = Math.PI * 2;
const validSize = (n) => Number.isInteger(n) && n > 0 && n <= 512;
const label = (s, fallback) => typeof s === 'string' ? s.replace(/[\p{C}]/gu, '').trim().slice(0, 120) || fallback : fallback;
const safeId = (s) => label(s, 'glyph-scene').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'glyph-scene';

function checkRows(rows, cols, height, max, name) {
  if (!Array.isArray(rows) || rows.length !== height) throw new TypeError(name + ' must have one string per row');
  const pattern = new RegExp('^[0-' + max + ']{' + cols + '}$');
  if (!rows.every(row => typeof row === 'string' && pattern.test(row))) throw new TypeError('Invalid ' + name + ' row width or index');
}

/** Read Prism or Emberfall glyph-scene data into a browser-safe facet. */
export function glyphScene(data) {
  if (!data || !validSize(data.cols) || !validSize(data.rows)) throw new TypeError('Glyph scene dimensions must be integers from 1 to 512');
  const { cols, rows, palette, levels, colors } = data;
  const ramp = typeof data.ramp === 'string' ? Array.from(data.ramp) : [];
  if (ramp.length < 2 || ramp.length > 10 || ramp.some(ch => /\p{C}/u.test(ch) || charWidth(ch) !== 1)) throw new TypeError('Expected 2 to 10 single-cell ramp glyphs');
  if (!Array.isArray(palette) || !palette.length || palette.length > 10 || palette.some(c => typeof c !== 'string' || !/^#[a-f0-9]{6}$/i.test(c))) throw new TypeError('Expected 1 to 10 six-digit palette colors');
  checkRows(levels, cols, rows, ramp.length - 1, 'levels');
  checkRows(colors, cols, rows, palette.length - 1, 'colors');
  const fx = data.fx ?? [];
  if (!Array.isArray(fx) || fx.length > 32 || fx.some(f => !f || !EFFECTS.has(f.type) ||
    (f.at != null && (!Array.isArray(f.at) || f.at.length !== 2 || !f.at.every(Number.isFinite))) ||
    [f.rate, f.spread].some(v => v != null && (!Number.isFinite(v) || v < 0)))) throw new TypeError('Invalid glyph scene effect');
  const colorsRGB = palette.map(parse);
  const title = label(data.title, 'Glyph scene');
  return {
    id: safeId(data.id || title), title, gallery: 'fantasy', category: 'Glyph Art', kind: 'art',
    description: label(data.caption, 'A portable glyph portrait with an indexed palette and animated light.'),
    size: { w: 80, h: 24 }, minSize: { w: 12, h: 6 }, glyphs: 'unicode', color: 'truecolor',
    animated: fx.some(f => f.rate !== 0), loop: 8, tags: ['glyph art', 'image', 'portrait'],
    setup(ctx) {
      const ink = colorsRGB.map(color => legible(ctx.theme, color));
      const scale = Math.min(ctx.width / (cols * 2), ctx.height / rows);
      const w = Math.max(1, Math.min(ctx.width, Math.round(cols * 2 * scale)));
      const h = Math.max(1, Math.min(ctx.height, Math.round(rows * scale)));
      const left = Math.floor((ctx.width - w) / 2), top = Math.floor((ctx.height - h) / 2);
      const cells = [];
      for (let y = 0; y < h; y++) {
        const sy = Math.min(rows - 1, Math.floor((y + 0.5) * rows / h));
        for (let x = 0; x < w; x++) {
          const sx = Math.min(cols - 1, Math.floor((x + 0.5) * cols / w));
          const level = +levels[sy][sx];
          if (level) cells.push([left + x, top + y, ramp[level], ink[+colors[sy][sx]]]);
        }
      }
      const particles = [];
      for (const effect of fx) {
        const count = Math.min(48, Math.ceil((effect.rate ?? 1) * 8));
        for (let i = 0; i < count; i++) particles.push({
          type: effect.type, x: (effect.at?.[0] ?? ctx.rng() * cols) / cols,
          y: (effect.at?.[1] ?? ctx.rng() * rows) / rows, phase: ctx.rng(),
          spread: (effect.spread ?? 2) / cols, angle: ctx.rng() * TAU, color: ink[ctx.rng.int(0, ink.length - 1)],
        });
      }
      return (t) => {
        for (const [x, y, ch, color] of cells) ctx.buffer.set(x, y, ch, color);
        for (const p of particles) {
          const u = (t / 4 + p.phase) % 1, theta = p.angle + u * TAU;
          let x = p.x, y = p.y, ch = '*';
          if (p.type === 'spiral' || p.type === 'swirl') {
            x += Math.cos(theta) * p.spread * (1 + u);
            y += Math.sin(theta) * p.spread * cols / rows / 2;
            if (p.type === 'spiral') y -= u * 0.24;
          } else if (p.type === 'sparkle') {
            if (u > 0.23) continue;
            ch = '+';
          } else {
            y = (p.y + (p.type === 'rain' ? u : 1 - u)) % 1;
            x += 0.025 * Math.sin(theta);
            ch = p.type === 'rain' ? '|' : '.';
          }
          if (x >= 0 && x < 1 && y >= 0 && y < 1) ctx.buffer.set(left + Math.floor(x * w), top + Math.floor(y * h), ch, mix(p.color, ctx.theme.ink, 0.25));
        }
      };
    },
  };
}

/** Convert a square-pixel RGBA thumbnail into a portable scene. Transparent
 * pixels stay empty and the eight most frequent quantized hues form the palette. */
export function glyphSceneFromRgba({ width, height, data }, { title = 'My glyph art', effect } = {}) {
  if (!validSize(width) || !validSize(height) || data?.length !== width * height * 4) throw new TypeError('Expected a 1 to 512 pixel RGBA thumbnail on each axis');
  if (effect && !EFFECTS.has(effect)) throw new TypeError('Unknown glyph effect');
  const counts = new Map(), keys = [], light = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], alpha = data[i + 3] / 255;
    const key = (Math.round(r / 51) << 8) | (Math.round(g / 51) << 4) | Math.round(b / 51);
    const l = alpha < 0.08 ? 0 : Math.max(1, Math.round(7 * alpha * Math.sqrt((r * 0.3 + g * 0.59 + b * 0.11) / 255)));
    keys.push(key); light.push(l);
    if (l) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const swatches = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k);
  if (!swatches.length) swatches.push(0);
  const rgb = k => [k >> 8, k >> 4 & 15, k & 15];
  const palette = swatches.map(k => '#' + rgb(k).map(c => (c * 51).toString(16).padStart(2, '0')).join(''));
  const nearest = new Map();
  for (const k of counts.keys()) {
    const raw = rgb(k), distances = swatches.map(s => rgb(s).reduce((v, c, i) => v + (c - raw[i]) ** 2, 0));
    nearest.set(k, distances.indexOf(Math.min(...distances)));
  }
  const rowStrings = values => Array.from({ length: height }, (_, y) => values.slice(y * width, (y + 1) * width).join(''));
  return { id: safeId(title), title: label(title, 'Glyph scene'), cols: width, rows: height,
    ramp: ' .:+oxO#', palette, levels: rowStrings(light), colors: rowStrings(keys.map(k => nearest.get(k) ?? 0)),
    fx: effect ? [{ type: effect }] : [] };
}
