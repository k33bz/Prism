import test from 'node:test';
import assert from 'node:assert/strict';
import { createRumorScene, renderScene } from '../index.js';

const trail = {
  title: 'Ferry closure',
  nodes: [
    { name: 'Landing', hours: 2, from: 1, via: 'you' },
    { name: 'Mill', hours: 0, from: null, via: 'here' },
    { name: 'Weir', hours: 4, from: null, via: 'road' },
  ],
};
function snapshot(scene, at) {
  const b = renderScene(scene, { width: 40, height: 12, t: at, fps: 1, caps: { unicode: false } });
  return Array.from({ length: b.height }, (_, y) =>
    Array.from({ length: b.width }, (_, x) => b.get(x, y).ch).join('')).join('\n');
}
test('a recorded trail accepts out-of-order arrivals and unknown links, showing only elapsed stops as heard', () => {
  const scene = createRumorScene(trail, { loop: 10 });
  assert.match(snapshot(scene, 0), /1\/3 heard/);
  const mid = snapshot(scene, 5);
  assert.match(mid, /Landing\s+[^\n]*\*2/);
  assert.match(mid, /2\/3 heard/);
  assert.match(snapshot(scene, 9), /3\/3 heard/);
  assert.match(snapshot(scene, 10), /1\/3 heard/);
});
test('empty trails draw a quiet timeline and invalid time data is rejected', () => {
  assert.match(snapshot(createRumorScene({ nodes: [] }), 1), /0\/0 heard/);
  assert.throws(() => createRumorScene({ nodes: [{ name: 'Quay', hours: -1 }] }), /arrival hours/);
  assert.throws(() => createRumorScene(trail, { loop: 0 }), /duration/);
});
