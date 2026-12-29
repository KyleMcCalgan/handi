import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS, OUTCOMES, readFormat, standing, shotsOn } from '../js/formats.js';
import { GUIDE, BASICS, INTRO } from '../js/games-guide.js';
import { guideHTML, gamesHelpHTML } from '../js/games-view.js';

const ex = (type, n = 0) => GUIDE[type].examples[n];
const stands = (type, n) => standing(ex(type, n).card);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const points = (s, p) => s.holes.filter(Boolean).map((h) => h.points[p]);
const scores = (s) => Object.fromEntries(s.rows.flatMap((r) => r.players.map((p) => [p, r.score])));
const texts = (s, holes) => holes.map((i) => s.holes[i]?.text);
const nets = (card, p) => card.players[p].strokes.filter((v) => v !== null).map((v, i) => v - (card.format.shots ? shotsOn(card, p, i) : 0));

test('every game has complete content and an example', () => {
  assert.deepEqual(Object.keys(GUIDE), FORMATS.map((f) => f.type));
  for (const [type, g] of Object.entries(GUIDE)) {
    assert.ok(g.idea && g.shots && g.scoring.length >= 3 && g.know.length >= 2 && g.examples.length, type);
    for (const x of g.examples) assert.ok(x.title && x.text && x.card.format.type === type, type);
  }
  assert.ok(INTRO.length && BASICS.length === 6);
});

test('every example is a card the app accepts, with nothing missing', () => {
  for (const [type, g] of Object.entries(GUIDE)) {
    for (const { title, card, show, rest } of g.examples) {
      const name = `${type}: ${title}`;
      assert.ok([9, 18].includes(card.holes) && card.players.every((x) => x.strokes.length === card.holes), name);
      assert.deepEqual(readFormat(card.format, { players: card.players.length, holes: card.holes }), card.format, name);
      const s = standing(card);
      assert.ok(s.headline && s.counted > 0 && !s.waiting, name);
      for (const i of show || []) assert.ok(s.holes[i], `${name}: hole ${i + 1} counts`);
      // what is said about the holes left out is true
      if (rest === 'halved' || rest === 'tied') for (const i of range(card.holes)) if (!show.includes(i)) assert.deepEqual(s.holes[i]?.winners ?? [], [], `${name}: hole ${i + 1}`);
    }
  }
});

/* ------------------------------------------- the numbers that the words state */

test('matchplay: 3 & 2, and Ben’s shots', () => {
  const s = stands('match');
  assert.deepEqual([s.result, s.counted], ['Ann won 3 & 2', 16]);
  assert.match(guideHTML('match'), /Holes 1 to 11 are not shown\. After them: Ann 1 up, 7 to play\./);
  const { card } = ex('match', 1);
  assert.deepEqual(range(18).filter((i) => shotsOn(card, 1, i)).length, 6);
  assert.deepEqual(range(18).map((i) => shotsOn(card, 0, i)), Array(18).fill(0));
  assert.deepEqual(range(6).filter((i) => shotsOn(card, 1, i)), [1, 3]);
  assert.deepEqual([card.players[1].strokes[1], card.players[1].strokes[3]], [4, 5]);
  // without his shots both holes would be halved
  assert.deepEqual([card.players[0].strokes[1], card.players[0].strokes[3]], [4, 5]);
  assert.deepEqual([standing(card).holes[1].text, standing(card).holes[3].text], ['Ben', 'Ben']);
});

test('the words about 10 and 16 shots are what shotsOn() does', () => {
  const at = (card, p) => range(18).filter((i) => shotsOn(card, p, i)).map((i) => card.strokeIndex[i]).sort((a, b) => a - b);
  const against = ex('match', 1).card;
  assert.deepEqual([at(against, 0), at(against, 1)], [[], [1, 2, 3, 4, 5, 6]]);
  const course = ex('stableford', 1).card;
  assert.deepEqual([at(course, 0), at(course, 1)], [range(10).map((i) => i + 1), range(16).map((i) => i + 1)]);
});

test('stableford, with and without shots', () => {
  const s = stands('stableford');
  assert.deepEqual([scores(s), points(s, 1)], [{ 0: '10', 1: '9' }, [1, 0, 3, 3, 2]]);
  const shots = stands('stableford', 1);
  assert.deepEqual([scores(shots), shots.holes[5].points[1], ex('stableford', 1).card.players[1].strokes[5]], [{ 0: '12', 1: '9' }, 0, 8]);
});

test('skins carried, and left over', () => {
  const s = stands('skins');
  assert.deepEqual(texts(s, [0, 1, 2, 3]), ['Carried', 'Carried', 'Ann, 3 skins', 'Ben']);
  const end = stands('skins', 1);
  assert.equal(end.result, 'Cat won with 4 skins, 2 left over');
  assert.deepEqual([end.holes[7].winners, end.holes[8].winners], [[], []]);
});

test('strokeplay', () => {
  const { card } = ex('stroke');
  assert.deepEqual([0, 1, 2].map((p) => range(9).reduce((n, i) => n + shotsOn(card, p, i), 0)), [5, 8, 2]);
  assert.deepEqual(scores(standing(card)), { 0: '38', 1: '39', 2: '36' });
  assert.equal(standing(card).result, 'Cat won by 2 strokes');
});

test('Nassau', () => {
  const s = stands('nassau');
  assert.deepEqual(s.parts.map((x) => x.text), ['Ann won 1 up', 'Ben won 2 & 1', 'Ben won 1 up']);
  assert.equal(s.result, 'Ben won 2–1');
});

test('best ball', () => {
  const s = stands('bestball');
  assert.deepEqual([points(s, 0), scores(s)[0], scores(s)[2], s.headline], [[4, 4, 4, 5, 4], '21', '23', 'Ann and Ben lead by 2 strokes']);
});

test('sixes', () => {
  const s = stands('sixes');
  assert.deepEqual(s.parts.map((x) => x.text), ['Ann and Ben won 2 up', 'Halved', 'Ben and Cat won 1 up']);
  assert.equal(s.result, 'Ben won with 2½ points');
});

test('high-low', () => {
  const s = stands('highlow');
  assert.deepEqual([points(s, 0), points(s, 2)], [[2, 1, 0, 0, 1], [0, 1, 2, 0, 0]]);
  assert.deepEqual([scores(s)[0], scores(s)[2]], ['4', '3']);
});

test('Vegas, and a score of 10 or more', () => {
  const s = stands('vegas');
  assert.deepEqual(texts(s, [0, 1, 2]), ['45 v 57', '35 v 46', '34 v 34']);
  assert.deepEqual([points(s, 0), points(s, 2), s.headline], [[12, 0, 0], [0, 11, 0], 'Ann and Ben lead by 1 point']);
  const big = stands('vegas', 1);
  assert.deepEqual(texts(big, [0, 1]), ['56 v 104', '45 v 114']);
  assert.deepEqual([points(big, 0), points(big, 2)], [[0, 69], [48, 0]]);
});

test('wolf, with a partner and alone', () => {
  const pair = stands('wolf');
  assert.deepEqual(pair.holes.slice(0, 3).map((h) => h.points), [[2, 0, 2, 0], [3, 0, 3, 0], [0, 0, 0, 0]]);
  assert.deepEqual(texts(pair, [0, 1]), ['Ann with Cat', 'Ben with Dan']);
  const alone = stands('wolf', 1);
  assert.deepEqual(alone.holes.slice(0, 3).map((h) => h.points), [[4, 0, 0, 0], [1, 0, 1, 1], [0, 0, 0, 0]]);
  assert.deepEqual(texts(alone, [0, 1, 2]), ['Ann alone', 'Ben alone', 'Cat alone']);
  const blind = stands('wolf', 2);
  assert.deepEqual(blind.holes.slice(0, 2).map((h) => h.points), [[8, 0, 0, 0], [2, 0, 2, 2]]);
});

test('nines: every kind of tie, and a tie made by shots', () => {
  const s = stands('nines');
  assert.deepEqual(s.holes.slice(0, 4).map((h) => h.points), [[5, 3, 1], [4, 4, 1], [5, 2, 2], [3, 3, 3]]);
  assert.deepEqual(scores(s), { 0: '17', 1: '12', 2: '7' });
  const shots = ex('nines', 1).card;
  assert.deepEqual([0, 1, 2].map((p) => range(18).reduce((n, i) => n + shotsOn(shots, p, i), 0)), [0, 6, 3]);
  assert.deepEqual([0, 1, 2].map((p) => nets(shots, p)[1]), [4, 4, 4]);
});

test('bingo bango bongo', () => {
  const s = stands('bingo');
  assert.deepEqual([s.holes[2].points, scores(s)], [[0, 3, 0], { 0: '3', 1: '6', 2: '3' }]);
});

test('rabbit', () => {
  const s = stands('rabbit');
  assert.deepEqual(texts(s, [1, 4, 8, 11, 17]), ['Cat takes it', 'Ben takes it', 'Ben keeps it', 'Ann takes it', 'Cat takes it']);
  assert.deepEqual([scores(s), s.result], [{ 0: '0', 1: '1', 2: '1' }, 'Ben and Cat tied with 1 point']);
});

test('against par', () => {
  const s = stands('par');
  assert.deepEqual([points(s, 0), points(s, 1), scores(s)], [[1, 1, 0, 0, 0, 0], [0, 0, -1, -1, -1, 0], { 0: '+2', 1: '−3' }]);
});

/* ------------------------------------------------------------------ the pages */

test('a game’s explanation has no ids, no back link and nothing unfilled', () => {
  for (const { type } of FORMATS) {
    const html = guideHTML(type);
    assert.doesNotMatch(html, /\sid=|back-link|undefined|NaN|null|\[object/, type);
    for (const title of ['The idea', 'How it is scored', 'Worked example', 'With handicap shots', 'Good to know']) assert.ok(html.includes(title), `${type}: ${title}`);
    for (const x of GUIDE[type].examples) assert.ok(html.includes(standing(x.card).headline.replaceAll('&', '&amp;')), type);
  }
});

test('unknown types', () => {
  for (const type of ['', 'golf', undefined, 'toString']) assert.equal(guideHTML(type), '');
});

test('Help has every game with its rules and a button for the rest', () => {
  const html = gamesHelpHTML();
  assert.doesNotMatch(html, /undefined|NaN|null|\sid=/);
  assert.equal(html.split('<details').length - 1, FORMATS.length + 2);
  for (const { type, name, rules } of FORMATS) {
    assert.ok(html.includes(`<summary>${name}</summary>`) && html.includes(rules), type);
    assert.ok(html.includes(`data-game-rules="${type}"`), type);
  }
  assert.match(html, /<strong>On your own:<\/strong> Stableford and Against par\./);
});

test('the rules opened from a round with its own points show those first', () => {
  const html = guideHTML('wolf', '2,3,6,1,12,2');
  assert.match(html, /Points in this round.*<th scope="row">Wolf alone wins<\/th><td>6<\/td><td class="gg-usual">4<\/td>.*The idea/s);
  for (const points of ['', undefined, '2,3,4,1,8,2', '<img>']) assert.equal(guideHTML('wolf', points), guideHTML('wolf'));
  assert.ok(!/Points in this round/.test(guideHTML('wolf')));
  assert.match(guideHTML('wolf'), /Customise points/);
  assert.ok(!/Customise points/.test(guideHTML('vegas')));
});

test('the tables of the guide have the usual points', () => {
  const values = (type) => OUTCOMES[type].map((x) => x.value);
  const inTable = (type) => GUIDE[type].points.rows.map(([, b]) => Number(b.replace('−', '-').match(/-?\d+/)[0]));
  assert.deepEqual(inTable('wolf'), values('wolf'));
  assert.deepEqual(inTable('par'), values('par'));
  assert.deepEqual(inTable('stableford'), values('stableford').slice(0, 6));
  assert.equal(GUIDE.nines.points.rows[0][1], '5, 3 and 1');
});
