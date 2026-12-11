import test from 'node:test';
import assert from 'node:assert/strict';
import { CellBuffer } from '../src/buffer.js';
import { drawRoomMap } from '../src/widgets/room-map.js';

test('visibility hides actors and floors, with the player drawn over a previous token', () => {
  const grid = new CellBuffer(4,1);
  drawRoomMap(grid,{rows:['....'],tiles:{'.':{glyph:'~'}},visibility:['v .v'],tokens:[0,1,2,3].map(x=>({x,y:0,glyph:'X'})).concat({x:3,y:0,glyph:'@'})});
  assert.equal(grid.ch.join(''),'X ~@');
});

test('a cropped viewport follows the focus and stays inside its parent', () => {
  const parent = new CellBuffer(6,3);
  drawRoomMap(parent.view(1,1,4,1),{ rows:['0123456789','abcdefghij'],focus:{x:8,y:1} });
  assert.equal(parent.ch.slice(6,12).join(''),' ghij ');
  assert.equal(parent.ch.slice(0,6).join(''),'      ');
});

test('invalid and double-width marks cannot write terminal control codes or a second cell', () => {
  const grid = new CellBuffer(3,1);
  drawRoomMap(grid,{rows:['...'],tokens:[{x:0,y:0,glyph:'\x1B'},{x:1,y:0,glyph:'🙂'}]});
  assert.equal(grid.ch.join(''),'??.');
});
