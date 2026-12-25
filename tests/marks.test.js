import test from 'node:test';
import assert from 'node:assert/strict';
import { markOf, markHTML } from '../js/marks.js';
import { scorecardTable } from '../js/scorecard.js';

test('one circle or square for each shot, and a mark of its own beyond that', () => {
  const marks = [[5, 5], [4, 5], [3, 5], [2, 5], [1, 4], [1, 3], [5, 4], [6, 4], [7, 4], [8, 4], [15, 3], [null, 4], [4, null]];
  assert.deepEqual(marks.map(([s, p]) => markOf(s, p)), ['', 'u1', 'u2', 'star', 'star', 'star', 'o1', 'o2', 'o3', 'stop', 'stop', '', '']);
});

test('the name of the mark is read out with the score', () => {
  assert.equal(markHTML(4, 4), '4');
  assert.match(markHTML(6, 4), /class="mk o2" role="img" aria-label="6, double bogey">6</);
  assert.match(markHTML(1, 3), /aria-label="1, hole in one"/);
  assert.match(markHTML(9, 4), /class="mk stop".*"9, 5 over"/);
});

test("a round's own table marks its scores, not its pars or putts", () => {
  const vsPar = [-1, 0, 2, 0, 0, 0, 0, 0, 0];
  const html = scorecardTable({ pars: Array(9).fill(4) }, { vsPar, total: 37, putts: Array(9).fill(2) });
  assert.equal(html.match(/class="mk /g).length, 2);
  assert.match(html, /class="mk u1"[^>]*>3</);
  assert.match(html, /class="mk o2"[^>]*>6</);
});
