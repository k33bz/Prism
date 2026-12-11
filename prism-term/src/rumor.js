import { ATTR } from './buffer.js';
import { stringWidth, truncate } from './width.js';
import { LineGrid } from './facets/diagrams/_lines.js';

/** Play a chronicle trail. Each node names a place, its arrival hour, and optionally
 * the index of its source. Unknown portions of a route stay disconnected. */
export function createRumorScene({ title = 'How word travels', nodes }, { loop = 16 } = {}) {
  if (!Array.isArray(nodes) || nodes.some(n => !n || typeof n.name !== 'string' ||
    !Number.isFinite(n.hours) || n.hours < 0)) {
    throw new TypeError('A news trail needs nodes with names and non-negative arrival hours.');
  }
  if (!Number.isFinite(loop) || loop <= 0) throw new RangeError('Loop duration must be positive.');
  const ordered = nodes.map((n, id) => ({ ...n, id })).sort((a, b) => a.hours - b.hours);
  const duration = Math.max(1, ordered.at(-1)?.hours || 0);
  return {
    title, animated: true, loop, size: { w: 72, h: 18 }, minSize: { w: 34, h: 10 },
    setup(ctx) {
      const { width, height, buffer, theme } = ctx;
      const unicode = ctx.caps.unicode;
      function plain(value) {
        const s = String(value).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
        return unicode ? s : s.replace(/[^ -~]/g, '?');
      }
      const left = Math.max(10, Math.min(22, Math.floor(width * .32)));
      const right = width - 5;
      const x = hour => left + Math.round((right - left) * hour / duration);
      const drawText = (col, row, label, room, color, bold = false) =>
        buffer.text(col, row, truncate(plain(label), room, '~'), color, undefined, bold ? ATTR.BOLD : 0);
      return seconds => {
        const hour = Math.min(1, (seconds % loop) / (loop * .84)) * duration;
        const reached = ordered.filter(n => n.hours <= hour).length;
        const spacing = ordered.length <= (height - 6) / 2 ? 2 : 1;
        const capacity = Math.max(1, Math.floor((height - 5) / spacing));
        const start = Math.max(0, Math.min(ordered.length - capacity, reached - capacity + 1));
        const visible = ordered.slice(start, start + capacity);
        const rows = new Map(visible.map((n, i) => [n.id, 3 + i * spacing]));
        const lines = new LineGrid(width, height);
        const hourLabel = '+' + Number(hour.toFixed(1)) + 'h';
        drawText(0, 0, title, width - hourLabel.length - 2, theme.ink, true);
        drawText(width - hourLabel.length, 0, hourLabel, hourLabel.length, theme.accent);
        drawText(0, 1, 'PLACE', left - 2, theme.muted);
        drawText(left, 1, 'ARRIVAL / WORLD HOURS', width - left, theme.muted);
        for (const n of visible) {
          const parent = Number.isInteger(n.from) ? nodes[n.from] : null;
          if (!parent || !rows.has(n.from) || n.id === n.from) continue;
          const color = hour < n.hours ? theme.line : n.via === 'you' ? theme.warn : theme.accent;
          lines.path([[x(parent.hours), rows.get(n.from)], [x(parent.hours), rows.get(n.id)],
            [x(n.hours), rows.get(n.id)]], { c: color });
        }
        lines.paint(ctx, buffer, 0, 0);
        for (const n of visible) {
          const arrived = n.hours <= hour, row = rows.get(n.id), col = x(n.hours);
          const tone = arrived ? n.via === 'you' ? theme.warn : theme.pos : theme.muted;
          const mark = arrived ? n.via === 'you' ? '*' : unicode ? '●' : '#' : unicode ? '○' : 'o';
          drawText(0, row, n.name, left - 1, arrived ? theme.ink : theme.muted, arrived);
          buffer.set(col, row, mark, tone, undefined, ATTR.BOLD);
          drawText(col + 1, row, String(Number(n.hours.toFixed(1))), Math.min(4, width - col - 1), tone);
        }
        const count = reached + '/' + ordered.length + ' heard';
        drawText(0, height - 1, count, stringWidth(count), theme.ink, true);
        drawText(count.length + 2, height - 1, '* carried by you', width - count.length - 2, theme.warn);
      };
    },
  };
}
