import { box } from '../../widgets/box.js';
import { progressBar } from '../../widgets/bars.js';

const members = [
  { name: 'Orra Reed', role: 'Warden', max: 32, start: 23, heal: 7, duty: 'Banking the fire', wounded: 'Bruised' },
  { name: 'Iven Moss', role: 'Herbalist', max: 22, start: 18, heal: 4, duty: 'Brewing tea', wounded: 'Tired' },
  { name: 'Sela Pike', role: 'Scout', max: 26, start: 16, heal: 5, duty: 'Checking the ford', wounded: 'Limping' },
];
const stages = ['Make camp', 'Tend wounds', 'Break camp'];
function camp(t) {
  const phase = Math.floor(t % 18 / 6);
  return { phase, recovered: Math.min(1, Math.max(0, (t % 18 - 6) / 4)) };
}
function vitality(ctx, surface, y, width, member, recovered) {
  const hp = member.start + Math.round(recovered * member.heal);
  surface.text(1, y, hp + '/' + member.max + ' HP', ctx.theme.ink);
  progressBar(surface, 12, y, Math.max(1, width - 13), hp / member.max, {
    theme: ctx.theme, ascii: ctx.caps.unicode === false || ctx.caps.depth === 'mono', color: ctx.theme.pos,
  });
}

export default [
  {
    id: 'fantasy-character-sheet', since: '0.3.0', title: 'Warden Character Sheet', kind: 'tui', category: 'Characters & Parties',
    tags: ['rpg', 'character', 'stats', 'equipment'], description: 'A field sheet for a traveling warden with attributes, equipment and health recovering during camp.',
    size: { w: 64, h: 18 }, minSize: { w: 36, h: 12 }, loop: 18,
    setup(ctx) {
      const { theme, width, height } = ctx, orra = members[0];
      return t => {
        const { phase, recovered } = camp(t);
        const v = box(ctx.buffer, 0, 0, width, height, { title: 'FIELD SHEET', theme, footer: stages[phase] });
        v.text(1, 1, orra.name + '  /  Level 4 Warden', theme.accent);
        vitality(ctx, v, 3, v.width, orra, recovered);
        v.text(1, 5, 'MIGHT  15     GRACE  12', theme.ink);
        v.text(1, 6, 'SENSE  14     WILL   16', theme.ink);
        v.text(1, 8, 'Kit   ash staff, waylamp, cloak', theme.muted);
        v.text(1, 4, 'XP  620/900 to level 5', theme.info);
        v.text(1, 7, 'Condition  ' + (recovered < 0.5 ? orra.wounded : 'Bandaged'), recovered < 0.5 ? theme.warn : theme.pos);
        if (v.height >= 14) {
          v.text(1, 10, 'Post  Warden of the East Ford', theme.muted);
          v.text(1, 12, ['Gathering dry wood', 'A poultice eases the bruising', 'Ready to take the first watch'][phase], theme.info);
        }
      };
    },
  },
  {
    id: 'fantasy-party', since: '0.3.0', title: 'Party at Camp', kind: 'tui', category: 'Characters & Parties',
    tags: ['rpg', 'party', 'companions', 'health'], description: 'A party dashboard follows three travelers making camp, tending wounds and returning to the road.',
    size: { w: 76, h: 19 }, minSize: { w: 36, h: 12 }, loop: 18,
    setup(ctx) {
      const { theme, width, height } = ctx;
      return t => {
        const { phase, recovered } = camp(t);
        const v = box(ctx.buffer, 0, 0, width, height, { title: 'EAST FORD / PARTY', footer: stages[phase], theme });
        const watch = Math.floor(t % 18 / 6);
        v.text(1, 0, 'Watch ' + (watch + 1) + '/3: ' + members[watch].name, theme.info);
        const spacing = v.height >= 14 ? 4 : 3;
        members.forEach((member, i) => {
          const y = 1 + i * spacing;
          const condition = recovered >= 0.5 ? 'Rested' : member.wounded;
          const label = member.name + ' / ' + member.role + ' / ' + condition;
          v.text(1, y, label, watch === i ? theme.accent : theme.ink);
          vitality(ctx, v, y + 1, Math.min(38, v.width), member, recovered);
          if (v.width >= 61) v.text(40, y + 1, watch === i ? 'On watch' : (phase === 2 ? 'Ready to travel' : member.duty), theme.muted);
        });
      };
    },
  },
];
