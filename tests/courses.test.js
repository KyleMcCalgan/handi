import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareVenue,
  searchPrepared,
  looseMatch,
  editDistance,
  docId,
  nameTokens,
  searchToken,
  matchesQuery,
  similarVenues,
  rankVenues,
  differential,
  validProfile,
  validPar,
  blockFor,
  effectiveRating,
  canWriteShared,
  allowedSources,
  describeBlock,
  tallyChecks,
  teeKey,
  myRatingKey,
  courseHandicap,
  shotsText,
  sortMyCourses,
} from '../js/courses.js';

test('docId ignores case, punctuation and accents', () => {
  assert.equal(docId("St. Andrew's Golf Club"), docId('st andrews golf club'));
  assert.equal(docId('Café Links'), 'cafelinks');
  assert.equal(docId('Royal Durban – White tees'), 'royaldurbanwhitetees');
});

test('nameTokens stores prefixes of meaningful words only', () => {
  const t = nameTokens('Royal Durban Golf Club');
  assert.ok(t.includes('roy') && t.includes('royal') && t.includes('durb') && t.includes('durban'));
  assert.ok(!t.includes('golf') && !t.includes('clu') && !t.includes('club'));
  assert.ok(t.length <= 70);
});

test('searchToken picks the longest meaningful word, capped at 10 letters', () => {
  assert.equal(searchToken('royal durban golf'), 'durban');
  assert.equal(searchToken('gc'), null);
  assert.equal(searchToken('du'), null);
  assert.equal(searchToken('Johannesburg'), 'johannesbu');
});

test('a search token is always one of the stored tokens for a matching venue', () => {
  const tokens = new Set(nameTokens('Royal Durban Country Club'));
  for (const typed of ['dur', 'durb', 'royal durban', 'roy', 'Durban CC']) {
    const tok = searchToken(typed);
    assert.ok(tok && tokens.has(tok), `${typed} -> ${tok}`);
  }
});

test('matchesQuery needs every typed word to start a word in the name', () => {
  assert.ok(matchesQuery('Royal Durban Golf Club', 'durb rol') === false);
  assert.ok(matchesQuery('Royal Durban Golf Club', 'durb roy'));
  assert.ok(matchesQuery('Royal Durban Golf Club', ''));
  assert.ok(!matchesQuery('Royal Durban Golf Club', 'pretoria'));
});

test('similarVenues finds near duplicates but not the exact id', () => {
  const venues = [
    { id: 'royaldurbangolfclub', name: 'Royal Durban Golf Club' },
    { id: 'royaldurbangc', name: 'Royal Durban GC' },
    { id: 'maccauvlei', name: 'Maccauvlei' },
    { id: 'old', name: 'Old Royal Durban', mergedInto: 'royaldurbangolfclub' },
  ];
  const found = similarVenues(venues, 'Royal Durban Golf Club').map((v) => v.id);
  assert.deepEqual(found, ['royaldurbangc']);
  assert.deepEqual(similarVenues(venues, 'zz'), []);
});

test('rankVenues puts your courses first, then official, and hides merged ones', () => {
  const venues = [
    { id: 'a', name: 'Durban Alpha', source: 'community' },
    { id: 'b', name: 'Durban Bravo', source: 'official' },
    { id: 'c', name: 'Durban Charlie', source: 'community' },
    { id: 'd', name: 'Durban Delta', source: 'official', mergedInto: 'b' },
  ];
  const ranked = rankVenues(venues, 'durban', { mine: new Set(['c']) }).map((v) => v.id);
  assert.deepEqual(ranked, ['c', 'b', 'a']);
});

test('differential matches the WHS-style formula and rounds half away from zero', () => {
  assert.equal(differential(90, 72, 120), 17);
  assert.equal(differential(70, 72, 120), -1.9);
  assert.equal(differential('x', 72, 120), null);
  assert.equal(differential(90, 72, 0), null);
});

test('validation bounds', () => {
  assert.ok(validProfile(71.2, 128));
  assert.ok(!validProfile(49.9, 128));
  assert.ok(!validProfile(71.2, 156));
  assert.ok(!validProfile(71.2, 128.5));
  assert.ok(validPar(72) && validPar(36) && !validPar(10) && !validPar(72.5));
});

test('blockFor ignores an invalid or missing block', () => {
  assert.equal(blockFor({}, 'men'), null);
  assert.equal(blockFor({ men: { rating: 10, slope: 128 } }, 'men'), null);
  const b = blockFor({ men: { rating: 71.2, slope: 128, par: 72, source: 'official', addedBy: 'u1', addedByName: 'Kyle' } }, 'men');
  assert.equal(b.rating, 71.2);
  assert.equal(b.source, 'official');
  assert.equal(blockFor({ men: { rating: 71.2, slope: 128 } }, 'women'), null);
});

test('effectiveRating prefers the player own values, but keeps the shared par', () => {
  const tee = { men: { rating: 71.2, slope: 128, par: 72, source: 'community' } };
  const shared = effectiveRating(tee, 'men', null);
  assert.deepEqual([shared.rating, shared.slope, shared.source, shared.custom], [71.2, 128, 'community', false]);
  const mine = effectiveRating(tee, 'men', { rating: 70.8, slope: 125 });
  assert.deepEqual([mine.rating, mine.slope, mine.source, mine.custom, mine.par], [70.8, 125, 'mine', true, 72]);
  assert.equal(effectiveRating(tee, 'women', null), null);
  assert.equal(effectiveRating(tee, 'women', { rating: 74, slope: 130 }).source, 'mine');
});

test('only official users can replace a shared value; anyone can fill an empty slot', () => {
  assert.ok(canWriteShared('none', null));
  assert.ok(!canWriteShared('none', { rating: 70 }));
  assert.ok(canWriteShared('adder', { rating: 70 }));
  assert.ok(canWriteShared('admin', { rating: 70 }));
  assert.deepEqual(allowedSources('none'), ['community']);
  assert.deepEqual(allowedSources('adder'), ['official', 'community']);
});

test('describeBlock names the source and who added it', () => {
  const block = blockFor({ men: { rating: 71.2, slope: 128, source: 'official', addedBy: 'u1', addedByName: 'Kyle', addedAt: 1_700_000_000_000 } }, 'men');
  assert.match(describeBlock(block, 'u2'), /Handi official · added by Kyle · 2023-11-14/);
  assert.match(describeBlock(block, 'u1'), /added by you/);
  assert.equal(describeBlock(null), 'No rating yet');
});

test('tallyChecks counts only checks made against the current value', () => {
  const block = { rating: 71.2, slope: 128 };
  const checks = [
    { set: 'men', kind: 'confirm', rating: 71.2, slope: 128 },
    { set: 'men', kind: 'confirm', rating: 71.2, slope: 128 },
    { set: 'men', kind: 'flag', rating: 71.2, slope: 128 },
    { set: 'men', kind: 'confirm', rating: 70, slope: 120 }, // an older value
    { set: 'women', kind: 'confirm', rating: 71.2, slope: 128 },
  ];
  assert.deepEqual(tallyChecks(checks, 'men', block), { confirms: 2, flags: 1 });
});

test('keys are stable', () => {
  assert.equal(teeKey('v', 't'), 'v__t');
  assert.equal(myRatingKey('v', 't', 'men'), 'v__t__men');
});

import { validateLibraryRows } from '../js/courses.js';

test('validateLibraryRows keeps good rows and reports the bad parts in plain language', () => {
  const { rows, problems } = validateLibraryRows({
    venues: [
      {
        name: ' Royal   Durban Golf Club ',
        town: 'Durban',
        tees: [
          { name: 'White', men: { par: 72, rating: 71.2, slope: 128, sourceUrl: 'https://example.com/x' }, women: { par: 72, rating: 99, slope: 128 } },
          { name: '', men: { par: 72, rating: 70, slope: 120 } },
        ],
      },
      { name: 'x' },
    ],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Royal Durban Golf Club');
  assert.equal(rows[0].tees.length, 1);
  assert.deepEqual(Object.keys(rows[0].tees[0]).sort(), ['holes', 'men', 'name']);
  assert.equal(rows[0].tees[0].men.sourceUrl, 'https://example.com/x');
  assert.equal(problems.length, 3);
  assert.match(problems.join(' '), /Women's/);
  assert.deepEqual(validateLibraryRows('nope').rows, []);
});

test('course handicap: index x slope / 113 + (rating - par)', () => {
  assert.equal(courseHandicap(15.2, 71.5, 128, 72), 17);
  assert.equal(courseHandicap(-2, 72, 113, 72), -2);
  assert.equal(courseHandicap(null, 72, 113, 72), null);
  assert.equal(courseHandicap(10, 72, 113, null), null);
  assert.equal(shotsText(1), 'you get 1 shot');
  assert.equal(shotsText(-2), 'you give 2');
  assert.equal(shotsText(null), '');
});

/* ---- fuzzy search ---- */

const LIBRARY = [
  { id: 'a', name: 'Pietermaritzburg Country Club', town: 'Pietermaritzburg', source: 'official' },
  { id: 'b', name: 'Royal Durban Golf Club', town: 'Durban', source: 'official' },
  { id: 'c', name: 'Durban Country Club', town: 'Durban', source: 'community' },
  { id: 'd', name: 'St Francis Links', town: 'St Francis Bay', source: 'community' },
  { id: 'e', name: 'Wild Coast Sun Country Club', town: 'Port Edward', source: 'community' },
  { id: 'f', name: 'Old Merged Course', town: 'Durban', mergedInto: 'b' },
].map((v) => v);
const index = LIBRARY.map(prepareVenue);
const find = (q, opts) => searchPrepared(index, q, opts).map((v) => v.id);

test('search finds a word from the middle of a name', () => {
  assert.deepEqual(find('maritzburg'), ['a']);
  assert.deepEqual(find('ritzburg'), ['a']);
});

test('search tolerates a slip or two in a word', () => {
  assert.ok(find('durbn').includes('b'));
  assert.ok(find('pitermaritzburg').includes('a'));
  assert.deepEqual(find('xyzqwv'), []);
});

test('search understands short forms and first letters', () => {
  assert.deepEqual(find('pmb'), ['a']);
  assert.deepEqual(find('rdgc'), ['b']);
  assert.deepEqual(find('saint francis'), ['d']);
  assert.deepEqual(find('stfrancis'), ['d']);
});

test('search looks at the town as well as the name', () => {
  assert.deepEqual(find('port edward'), ['e']);
  assert.ok(find('durban').includes('b') && find('durban').includes('c'));
});

test('the words golf and club never rule a course out, and merged courses never show', () => {
  assert.ok(find('royal golf club').includes('b'));
  assert.ok(!find('old merged').includes('f'));
});

test('your own and official courses come first among equal matches', () => {
  const twins = [
    { id: 'x', name: 'Hillcrest Golf Club', source: 'community' },
    { id: 'y', name: 'Hillcrest Country Club', source: 'official' },
  ].map(prepareVenue);
  const order = (opts) => searchPrepared(twins, 'hillcrest', opts).map((v) => v.id);
  assert.deepEqual(order(), ['y', 'x']);
  assert.deepEqual(order({ mine: new Set(['x']) }), ['x', 'y']);
  assert.equal(find('durban')[0], 'c', 'a name that starts with what was typed beats a plain match');
});

test('edit distance counts a swapped pair as one slip', () => {
  assert.equal(editDistance('durban', 'durbna'), 1);
  assert.equal(editDistance('golf', 'gulf'), 1);
  assert.ok(editDistance('abc', 'xyzxyz') > 2);
  assert.equal(looseMatch('Royal Durban', 'durb'), true);
  assert.equal(looseMatch('Royal Durban', 'zzz'), false);
});

test('my courses: starred first, then A to Z, or by when and how often they were played', () => {
  const list = [
    { name: 'Durban', starred: false, rec: { last: '2026-05-01', played: 5 } },
    { name: 'Akasia', starred: false, rec: { last: '2026-10-01', played: 2 } },
    { name: 'Zululand', starred: true },
    { name: 'Bluff', starred: false, rec: { last: '2026-10-01', played: 2 } },
  ];
  const names = (order) => sortMyCourses(list, order).map((x) => x.name);
  assert.deepEqual(names(), ['Zululand', 'Akasia', 'Bluff', 'Durban']);
  assert.deepEqual(names('az'), ['Akasia', 'Bluff', 'Durban', 'Zululand']);
  assert.deepEqual(names('recent'), ['Akasia', 'Bluff', 'Durban', 'Zululand']);
  assert.deepEqual(names('most'), ['Durban', 'Akasia', 'Bluff', 'Zululand']);
  assert.equal(list[0].name, 'Durban', 'the list passed in is left alone');
});
