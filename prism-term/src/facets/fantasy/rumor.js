import { createRumorScene } from '../../rumor.js';

// An original six-town example. The rider can beat the regular courier to High Tor.
export default {
  id: 'fantasy-rumor', since: '0.3.0', title: 'How Word Travels', category: 'World & Lore',
  description: 'Follow news of a ferry closure across two roads. Carry the story to Elmwick to change when High Tor hears it.',
  tags: ['rumor', 'news', 'courier', 'route', 'settlements', 'network'], kind: 'diagram',
  size: { w: 72, h: 18 }, minSize: { w: 34, h: 10 }, loop: 16, order: 10,
  params: { carry: { default: 1, min: 0, max: 1, label: 'Carry news to Elmwick' } },
  setup(ctx) {
    const ride = Number(ctx.param('carry', 1)) >= .5;
    return createRumorScene({ title: 'The ferry at Rookbay has closed', nodes: [
      { name: 'Rookbay', hours: 0, from: null, via: 'here' },
      { name: 'The Mill', hours: 2, from: 0 }, { name: 'Ashford', hours: 4, from: 1 },
      { name: 'Elmwick', hours: ride ? 1 : 5, from: 0, via: ride ? 'you' : 'road' },
      { name: 'Old Weir', hours: ride ? 3 : 7, from: 3 },
      { name: 'High Tor', hours: ride ? 4 : 6, from: ride ? 4 : 2 },
    ] }).setup(ctx);
  },
};
