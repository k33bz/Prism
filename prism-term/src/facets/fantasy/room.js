import { drawRoomMap } from '../../widgets/room-map.js';
import { box } from '../../widgets/box.js';

// Two original floors connected by the stair in column 20. The moving lantern
// reveals adjacent tiles and leaves previously seen ground on the map.
const floors = [
  [
    '  #####################  ', '  #.....#.............#  ',
    '  #.....#...~~~.......#  ', '  #.........===.......#  ',
    '  #.....#.............#  ', '  #.....#########.....#  ',
    '  #.................>.#  ', '  #####################  ',
  ], [
    '  #####################  ', '  #.......#...........#  ',
    '  #..*....#...===.....#  ', '  #.......+...===.....#  ',
    '  #.......#...........#  ', '  #.......#...........#  ',
    '  ##################<##  ', '                         ',
  ],
];
const route = [[0,4,3],[0,18,3],[0,18,6],[0,20,6],[1,20,6],[1,20,3],[1,5,3],[1,5,2]];
const steps = [];
for (const [level, x, y] of route) {
  let last = steps.at(-1);
  if (!last || last[0] !== level) { steps.push([level,x,y]); continue; }
  while (last[1] !== x || last[2] !== y) {
    last = [level, last[1] + Math.sign(x - last[1]), last[2] + Math.sign(y - last[2])];
    steps.push(last);
  }
}
const tiles = {
  '#': { glyph: '▓', fg: 'muted', bg: 'panel2' }, '.': { glyph: '·', fg: 'line', bg: 'panel' },
  '~': { glyph: '≈', fg: 'info', bg: 'panel2' }, '=': { glyph: '═', fg: 'warn', bg: 'panel2' },
  '>': { fg: 'warn' }, '<': { fg: 'warn' }, '*': { glyph: '✦', fg: 'accent' }, '+': { fg: 'warn' },
};
const titles = ['Tidal vault · entry hall', 'Tidal vault · lower chamber'];

export default {
  id: 'fantasy-room', gallery: 'fantasy', category: 'Rooms & Maps', title: 'Lantern in the Tidal Vault',
  description: 'Follow a lantern down two vault floors. Nearby tiles light up, explored passages fade to memory, and the stair leads down to a relic.',
  tags: ['room', 'map', 'lantern', 'dungeon', 'fog of war', 'stairs'], kind: 'scene',
  size: { w: 62, h: 15 }, minSize: { w: 32, h: 12 }, loop: 16, since: '0.3.0',
  setup(ctx) {
    return (t) => {
      const index = Math.min(steps.length - 1, Math.floor((t % 16) / 14 * steps.length));
      const [level, x, y] = steps[index];
      const rows = floors[level];
      const explored = steps.slice(0, index + 1).filter(([floor]) => floor === level);
      const visibility = rows.map((row, ry) => Array.from(row, (_, rx) => {
        if (Math.hypot(rx-x,ry-y) <= 4) return 'v';
        return explored.some(([,px,py]) => Math.hypot(rx-px,ry-py) <= 4) ? '.' : ' ';
      }).join(''));
      const inner = box(ctx.buffer, 0, 0, ctx.width, ctx.height - 1, { theme:ctx.theme, title:titles[level] });
      drawRoomMap(inner, { rows, tiles, visibility, focus:{ x, y }, tokens:[{ x, y, glyph:'@', fg:'warn' }] }, { theme:ctx.theme });
      ctx.buffer.text(1, ctx.height-1, '@ lantern    <> stairs    ✦ relic', ctx.theme.muted);
    };
  },
};
