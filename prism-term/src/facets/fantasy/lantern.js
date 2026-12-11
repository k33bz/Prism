// Original lantern silhouette. Each symbol is a brightness and material pair.
import { glyphScene } from '../../glyph-scene.js';

const drawing = [
  '        +++        ',
  '       +   +       ',
  '       +   +       ',
  '        +++        ',
  '       #####       ',
  '      #######      ',
  '   #############   ',
  '    |         |    ',
  '    |    .    |    ',
  '    |   .*.   |    ',
  '    |   **.   |    ',
  '    |  .***.  |    ',
  '    |  **@**  |    ',
  '    |  *@@@*  |    ',
  '    |   *@*   |    ',
  '    |  =====  |    ',
  '    ###########    ',
  '     #########     ',
  '    ###########    ',
];
const material = { ' ': '00', '+': '32', '#': '42', '|': '32', '.': '21', '*': '51', '@': '70', '=': '62' };
const channel = index => drawing.map(row => Array.from(row, c => material[c][index]).join(''));
export const lantern = {
  id: 'fantasy-waylamp', title: 'The Waylamp', caption: 'A brass waylamp with a pale flame, curling sparks and a handle picked out in glyphs.',
  cols: drawing[0].length, rows: drawing.length, ramp: ' .:oxO%#', palette: ['#fff2b0', '#ff9b49', '#c78d63'],
  levels: channel(0), colors: channel(1), fx: [{ type: 'spiral', at: [9, 12], spread: 1.3, rate: 0.8 }],
};
export default { ...glyphScene(lantern), since: '0.3.0' };
