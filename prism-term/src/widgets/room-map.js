import { ATTR } from '../buffer.js';
import { charWidth } from '../width.js';
import { col, themeOf } from './util.js';

function mark(value, fallback) {
  const ch = Array.from(String(value ?? ''))[0];
  return ch && charWidth(ch) === 1 ? ch : fallback;
}

/**
 * Draw a caller-supplied tile grid on a clipped Surface. All coordinates are
 * zero-based. The camera follows focus when the whole grid does not fit.
 * rows: strings of one-cell tile codes. tiles[code]: { glyph, fg, bg }.
 * tokens: [{ x, y, glyph, fg, bg }], painted in order (last is on top).
 * Optional visibility rows use ' ' for unseen and '.' for remembered squares.
 * Remembered squares show their ground alone. Switch floors by supplying new rows.
 */
export function drawRoomMap(surface, { rows = [], tiles = {}, tokens = [], visibility, focus }, opts = {}) {
  const theme = themeOf(opts);
  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  if (!width || !rows.length || !surface.width || !surface.height) return;
  const scale = surface.width >= width * 2 ? 2 : 1;
  const cols = Math.min(width, Math.floor(surface.width / scale));
  const lines = Math.min(rows.length, surface.height);
  const start = (size, crop, center) =>
    Math.max(0, Math.min(size - crop, Math.round((Number.isFinite(center) ? center : (size - 1) / 2) - (crop - 1) / 2)));
  const left = start(width, cols, focus?.x), top = start(rows.length, lines, focus?.y);
  const padX = Math.floor((surface.width - cols * scale) / 2), padY = Math.floor((surface.height - lines) / 2);
  const styles = new Map();
  for (let y = top; y < top + lines; y++) {
    for (let x = left; x < left + cols; x++) {
      const mask = visibility ? visibility[y]?.[x] || ' ' : 'v';
      const code = rows[y][x] || ' ';
      let style = styles.get(code);
      if (!style) {
        const tile = Object.hasOwn(tiles, code) ? tiles[code] : {};
        style = { glyph: mark(tile.glyph ?? code, '?'), fg: col(tile.fg, theme, theme.muted), bg: col(tile.bg, theme, theme.bg) };
        styles.set(code, style);
      }
      const px = padX + (x - left) * scale, py = padY + y - top;
      const bg = mask === ' ' ? theme.bg : style.bg;
      surface.set(px, py, mask === ' ' ? ' ' : style.glyph, mask === '.' ? theme.dim : style.fg, bg, 0);
      if (scale === 2) surface.set(px + 1, py, ' ', undefined, bg, 0);
    }
  }
  for (const token of tokens) {
    const { x, y } = token;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < left || x >= left + cols || y < top || y >= top + lines) continue;
    if (visibility && (!visibility[y]?.[x] || ' .'.includes(visibility[y][x]))) continue;
    const px = padX + (x - left) * scale, py = padY + y - top;
    surface.set(px, py, mark(token.glyph, '?'), col(token.fg, theme, theme.accent),
      token.bg === undefined ? undefined : col(token.bg, theme), ATTR.BOLD);
  }
}
