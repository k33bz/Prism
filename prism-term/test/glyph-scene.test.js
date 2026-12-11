import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { glyphScene, glyphSceneFromRgba } from '../src/glyph-scene.js';
import { renderScene } from '../src/render.js';
import { lantern } from '../src/facets/fantasy/lantern.js';
import { getTheme, palette } from '../src/palettes.js';

test('RGBA transparency, hue and glyph density round-trip through the JSON format', () => {
  const pixels = new Uint8ClampedArray([255,255,255,0, 255,153,51,255, 255,255,255,255]);
  const data = glyphSceneFromRgba({ width: 3, height: 1, data: pixels });
  assert.equal(data.levels[0][0], '0');
  assert.equal(data.levels[0][2], '7');
  assert.ok(data.palette.includes('#ff9933'));
  const scene = glyphScene(JSON.parse(JSON.stringify(data)));
  assert.equal(scene.animated, false);
  const buffer = renderScene(scene, { width: 6, height: 1, t: 0 });
  assert.equal(buffer.get(0, 0).ch, ' ');
  assert.equal(buffer.get(4, 0).ch, '#');
});

test('glyph scenes validate dimensions, indices, effect types and single-cell glyphs', () => {
  for (const invalid of [{ rows: 999 }, { cols: 0 }, { colors: [] }, { palette: [] },
    { levels: lantern.levels.map(s => s.replace('0', '9')) }, { ramp: '\x1b\x07' }, { ramp: '界' },
    { fx: [{ type: 'other' }] }, { fx: [{ type: 'embers', rate: Infinity }] }])
    assert.throws(() => glyphScene({ ...lantern, ...invalid }), TypeError);
});

test('custom glyph scenes snapshot as files and reject malformed JSON', () => {
  const temp = mkdtempSync(join(tmpdir(), 'prism-glyph-'));
  try {
    const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
    const path = join(temp, 'image.json');
    writeFileSync(path, JSON.stringify(lantern));
    const run = () => spawnSync(process.execPath, [cli, 'snapshot', path, '--size', '38x19', '--ascii', '--depth', 'mono'], { encoding: 'utf8' });
    const snap = run(); assert.equal(snap.status, 0, snap.stderr); assert.match(snap.stdout, /#/);
    writeFileSync(path, '{}');
    const bad = run(); assert.equal(bad.status, 2); assert.match(bad.stderr, /dimensions/);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test('each fantasy preset is both a UI theme and an addressable gradient', () => {
  for (const id of ['parchment', 'forest', 'molten', 'arcane', 'moonlit']) {
    assert.equal(getTheme(id).id, id);
    const gradient = palette(id);
    assert.notEqual(gradient(0), gradient(1));
  }
});
