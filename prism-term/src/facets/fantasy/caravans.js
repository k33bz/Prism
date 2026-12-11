import { ATTR } from '../../buffer.js';
import { hbar, uni } from '../callouts/_kit.js';

const TOWNS = ['Saltport', 'Dyer Hill', 'Northmere'];
const WARES = ['salt', 'wool', 'iron'];
// Each market produces its own ware. The richest surplus travels to the town
// with the least of it, where that merchant house gains a trading foothold.
function tradingDays() {
  const stock = [[6, 1, 3], [2, 8, 1], [2, 4, 7]];
  const standing = TOWNS.map(() => [0, 0, 0]);
  const days = [];
  for (let day = 0; day < 12; day++) {
    const source = day % 3;
    const markets = [0, 1, 2].filter(i => i !== source);
    const dest = markets.sort((a, b) => stock[a][source] - stock[b][source])[0];
    const loads = Math.min(4, Math.max(1, stock[source][source] - 2));
    const before = stock.map(row => [...row]);
    stock[source][source] -= loads;
    stock[dest][source] += loads;
    standing[dest][source] += loads;
    days.push({ source, dest, loads, before, after: stock.map(row => [...row]), influence: [...standing[dest]] });
    stock.forEach((row, index) => {
      row[index] += 2;
      row[(index + 1) % 3] = Math.max(0, row[(index + 1) % 3] - 1);
    });
  }
  return days;
}
const DAYS = tradingDays();

export default {
  id: 'fantasy-caravans', since: '0.3.0', title: 'Caravan Markets', category: 'World & Lore',
  description: 'Follow three merchant houses hauling salt, wool and iron. Deliveries replenish the receiving market and shift each house’s share of its trade.',
  tags: ['merchants', 'trade', 'factions', 'economy', 'settlements'], kind: 'scene',
  size: { w: 68, h: 16 }, minSize: { w: 38, h: 12 }, loop: 60, order: 30,
  setup(ctx) {
    const b = ctx.buffer, w = ctx.width, h = ctx.height, th = ctx.theme, u = uni(ctx);
    const rowStep = h >= 16 ? 2 : 1;
    const cols = [Math.floor(w * .43), Math.floor(w * .63), Math.floor(w * .82)];
    return t => {
      const index = Math.floor((t % 60) / 5), phase = (t % 5) / 5;
      const { source, dest, loads, before, after, influence } = DAYS[index];
      const landed = phase >= .72, stock = landed ? after : before;
      b.text(0, 0, 'Caravan markets', th.ink, undefined, ATTR.BOLD);
      b.text(w - 7, 0, 'Day ' + String(index + 1).padStart(2), th.muted);
      cols.forEach((x, k) => b.text(x, 2, WARES[k], th.muted));
      TOWNS.forEach((town, i) => {
        const y = 3 + i * rowStep;
        b.text(0, y, town, i === dest ? th.accent : th.ink);
        cols.forEach((x, k) => {
          const inTransit = !landed && i === source && k === source;
          b.text(x, y, String(stock[i][k] - (inTransit ? loads : 0)).padStart(2),
            (i === source || i === dest) && k === source ? th.warn : th.muted);
        });
      });
      const rail = h - 4, left = TOWNS[source].length + 1, right = w - TOWNS[dest].length - 2;
      b.text(0, rail, TOWNS[source], th.ink);
      b.text(left, rail, (u ? '─' : '-').repeat(right - left + 1), th.line);
      b.set(left + Math.round((right - left) * Math.min(1, phase / .72)), rail, u ? '◆' : '@', th.warn);
      b.text(right + 2, rail, TOWNS[dest], th.ink);
      b.text(0, rail+1, loads + ' loads of ' + WARES[source] + (landed ? ' delivered' : ' on the road'), th.muted);
      const label = TOWNS[source] + ' trade share ';
      // Incoming shipments count only after the caravan reaches its destination.
      const own = influence[source] - (landed ? 0 : loads);
      const total = influence.reduce((a, v) => a + v, 0) - (landed ? 0 : loads);
      const share = total ? own / total : 0;
      b.text(0, h-1, label, th.muted);
      hbar(ctx, b, label.length, h-1, w - label.length - 6, share, th.accent);
      b.text(w-4, h-1, Math.round(share * 100) + '%', th.ink);
    };
  },
};
