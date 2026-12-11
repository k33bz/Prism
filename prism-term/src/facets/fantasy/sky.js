import { mix } from '../../color.js';

export default {
  id: 'fantasy-watchtower', since: '0.3.0', title: 'A Day at the Watchtower', category: 'World & Lore', kind: 'scene',
  tags: ['rpg', 'sky', 'day night', 'landscape', 'watchtower'], description: 'A hilltop beacon goes dark at dawn and relights at dusk while the sun, moon and stars cross the ridge.',
  size: { w: 80, h: 24 }, minSize: { w: 32, h: 12 }, loop: 24, canvas: 'field', palette: 'moonlit',
  setup(ctx) {
    const cv = ctx.canvas(), { width: w, height: h } = cv;
    const wood = ctx.palette('moonlit'), flame = ctx.palette('molten');
    const stars = Array.from({ length: 36 }, () => [ctx.rng() * w, ctx.rng() * h * 0.55, ctx.rng()]);
    const towerX = Math.floor(w * 0.66), towerW = Math.max(3, Math.floor(w * 0.075));
    return t => {
      const hour = t % 24, arc = (hour - 6) * Math.PI / 12;
      const sunlight = Math.max(0, Math.sin(arc)), twilight = Math.max(0, 1 - Math.abs(Math.sin(arc)) * 3);
      const sky = mix(wood(0.06), wood(0.85), sunlight);
      for (let y = 0; y < h; y++) {
        const c = mix(sky, mix(wood(0.48), flame(0.75), twilight), (y / h) ** 1.4);
        cv.line(0, y, w - 1, y, c);
      }
      if (sunlight < 0.15) for (const [x, y, phase] of stars) cv.set(Math.floor(x), Math.floor(y), wood(0.73 + 0.2 * Math.sin(t * Math.PI / 2 + phase * 6)));
      const day = hour >= 6 && hour < 18;
      const path = ((hour + (day ? 18 : 6)) % 24) / 12;
      const cx = Math.round(path * (w - 1)), cy = Math.round(h * (0.62 - 0.48 * Math.sin(path * Math.PI)));
      const r = Math.max(2, Math.floor(h * 0.085));
      cv.circle(cx, cy, r, day ? flame(0.98) : wood(0.94), true);
      for (let x = 0; x < w; x++) {
        const ridge = Math.round(h * (0.76 + 0.06 * Math.sin(x / w * 9) - 0.05 * Math.cos(x / w * 16)));
        cv.line(x, ridge, x, h - 1, wood(0.19));
      }
      for (let x = 0; x < towerW; x++) {
        const top = Math.round(h * 0.38 + Math.abs(x - towerW / 2) * 0.6);
        cv.line(towerX + x, top, towerX + x, Math.round(h * 0.85), wood(0.1));
      }
      cv.set(towerX + Math.floor(towerW / 2), Math.round(h * 0.51), day ? wood(0.32) : flame(0.96));
      cv.paint(ctx.buffer);
      ctx.buffer.text(1, ctx.height - 1, String(Math.floor(hour)).padStart(2, '0') + ':00  ' + (day ? 'Day watch' : 'Night watch'), ctx.theme.ink, ctx.theme.panel);
    };
  },
};
