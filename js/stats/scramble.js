// The stats of a scramble: whose shots a team used, and what it scored. What goes where is told in js/stats/index.js. The sums are
// tested in tests/stats-scramble.test.js.
//
// Whose shots is optional on every hole (js/scramble.js), so everything about them is out of the shots that were told, and says so.
// Scores are the strokes of the team, before any handicap shots: they are what it is proud of. "An even share" is what everybody
// would have if the team used them all equally often: a quarter each in a team of four.

import { teamsOn, teamStrokes, shotsUsed } from '../formats.js?v=20261229-5';
import { YOU, ENOUGH, ENOUGH_HOLES, range, sum, at, most, sole, values, tallyOf, company } from './tools.js?v=20261229-5';
import { esc, part, factsHTML, splitHTML } from './card-html.js?v=20261229-5';
import { plural, dec, part as percent, pct, tallyText, wonOf, bar, meter, panel, note, line, row, list, hero, columns, boxes } from './record-html.js?v=20261229-5';

const SIZE = { 2: 'two', 3: 'three', 4: 'four' };
/** '3 under par', '1.3 over par' or 'level par'. */
const againstPar = (n) => { const x = Number(n.toFixed(1)); return x ? `${Math.abs(x)} ${x < 0 ? 'under' : 'over'} par` : 'level par'; };
const signed = (n) => { const x = Number(n.toFixed(1)); return x ? `${x > 0 ? '+' : '−'}${Math.abs(x)}` : 'Level'; };

/* ---------------------------------------------------------------- facts */

/** teams: [[places]], and holes: [{ i, hole, par, teams: [{ strokes, putts: number or null, shots: [place or -1] or null }] }] */
function facts(card, played) {
  const teams = teamsOn(card);
  return {
    teams,
    holes: played.map(({ i, hole }) => {
      const used = shotsUsed(card, i);
      return { i, hole, par: card.pars[i], teams: teams.map((team, t) => ({ strokes: teamStrokes(card, team, i), putts: card.players[team[0]].putts?.[i] ?? null, shots: used[t] })) };
    }),
  };
}

/* What a shot was. The last one was holed, and with the putts of the team known the ones before it can be putts too. */
const last = (k, { shots }) => k === shots.length - 1;
const kindOf = (k, x, byPutts) => (!k ? 'tee' : byPutts ? (k >= shotsBeforePutts(x) ? 'end' : 'between') : last(k, x) ? 'end' : 'between');
const shotsBeforePutts = ({ strokes, putts }) => strokes - putts;

/** Under par, par and over par, and how far over all of them are together: { holes, under, level, over, sum }. */
const none = () => ({ holes: 0, under: 0, level: 0, over: 0, sum: 0 });
function score(tally, over) {
  tally.holes++;
  tally[over < 0 ? 'under' : over ? 'over' : 'level']++;
  tally.sum += over;
}
/** The scores of a team by the par of the hole: { 3, 4, 5, all }. A par 6 counts as a par 5. */
function byPar(holes, t, into = { 3: none(), 4: none(), 5: none(), all: none() }) {
  for (const { par, teams } of holes) {
    if (par === null) continue;
    const over = teams[t].strokes - par;
    score(into[Math.min(5, Math.max(3, par))], over);
    score(into.all, over);
  }
  return into;
}

/* ------------------------------------------------------------- one card */

/**
 * teams   for each: { places, told: holes with shots told, byPutts, shots: how many were told, from: [{ p, tee, between, end, total }] in the
 *         order of the total, scores: byPar() }. `end` is the putts, or only the shot that was holed while putts are missing
 * holes, won   how many holes count, and with two teams how many each had the better score on, before handicap shots
 */
function card(_, { teams, holes }) {
  const better = [0, 0];
  if (teams.length > 1) for (const { teams: [a, b] } of holes) if (a.strokes !== b.strokes) better[a.strokes < b.strokes ? 0 : 1]++;
  return {
    holes: holes.length, won: teams.length > 1 ? better : null,
    teams: teams.map((places, t) => {
      const told = holes.map((h) => h.teams[t]).filter((x) => x.shots);
      const byPutts = told.length > 0 && told.every((x) => x.putts !== null);
      const from = places.map((p) => ({ p, tee: 0, between: 0, end: 0, total: 0 }));
      for (const x of told) x.shots.forEach((p, k) => {
        const mine = from.find((y) => y.p === p);
        if (!mine) return; // not told, or a penalty
        mine[kindOf(k, x, byPutts)]++;
        mine.total++;
      });
      return { places, told: told.length, byPutts, shots: sum(from.map((x) => x.total)), from: from.sort((a, b) => b.total - a.total), scores: byPar(holes, t) };
    }),
  };
}

const KINDS = [['tee', 'Tee shots', 'pair'], ['between', 'Between', 'partner'], ['end', 'Holed', 'alone']]; // with the colours of the wolf's bars

function cardHTML(s, say) {
  const { names, who, faces } = say;
  const two = s.teams.length > 1;
  const told = s.teams.filter((x) => x.shots);
  /** Whoever has most of one kind in a team, if that is not the whole team. */
  const top = (x, key) => { const best = most(x.from.map((y) => y[key]), 2); return best && { players: best.players.map((k) => x.from[k].p), n: best.n, of: sum(x.from.map((y) => y[key])) }; };
  const factsOf = (x) => {
    const [tee, end] = ['tee', 'end'].map((key) => top(x, key));
    const each = (best) => (best.players.length > 1 ? ' each' : '');
    return [
      tee && ['Most tee shots used', tee.players, who(tee.players), `${tee.n} of ${tee.of}${each(tee)}`],
      end && [x.byPutts ? 'Most putts used' : 'Holed the most', end.players, who(end.players), `${end.n} of ${end.of}${each(end)}`],
    ];
  };
  const rowOf = (x, best) => ({ p, total, ...n }) => `<li><div class="gt-name">${faces([p])}<b>${esc(names[p])}</b><strong>${total}</strong><small>${percent(total, x.shots)}</small></div>
    <div class="gt-bar" aria-hidden="true"><span style="width:${(total / best) * 100}%">${KINDS.filter(([k]) => n[k]).map(([k, , cls]) => `<i class="${cls}" style="flex:${n[k]}"></i>`).join('')}</span></div>
    <div class="gt-of sb-of">${KINDS.map(([k, label, cls]) => `<span class="${n[k] ? '' : 'none'}"><i class="${cls}"></i><span class="rs-hidden">${k === 'end' && x.byPutts ? 'Putts' : label}: </span>${n[k]}</span>`).join('')}</div></li>`;
  const allPutts = told.length > 0 && told.every((x) => x.byPutts);
  const key = `<div class="gt-of sb-of gt-key" aria-hidden="true">${KINDS.map(([k, label, cls]) => `<span><i class="${cls}"></i>${k === 'end' && allPutts ? 'Putts' : label}</span>`).join('')}</div>`;
  const shots = told.length > 0 && part('Whose shots you used', key + told.map((x) => {
    const best = Math.max(...x.from.map((y) => y.total));
    return `${two ? `<p class="sb-team">${esc(who(x.places))}${x.told < s.holes ? `, ${x.told} of ${s.holes} holes told` : ''}</p>` : ''}<ul class="gt-rows">${x.from.map(rowOf(x, best)).join('')}</ul>`;
  }).join(''), `An even share would be ${pct(1 / s.teams[0].places.length)} each.${!two && told[0].told < s.holes ? ` You told whose shots on ${told[0].told} of ${s.holes} holes.` : ''}`);

  const splits = s.teams.filter((x) => x.scores.all.holes).map((x) => `${two ? `<p class="sb-team">${esc(who(x.places))}</p>` : ''}${splitHTML([{ n: x.scores.all.under, name: 'under par', cls: 'a' }, { n: x.scores.all.level, name: 'par', cls: 'same' }, { n: x.scores.all.over, name: 'over par', cls: 'b' }])}`);
  const scored = splits.length > 0 && part(two ? 'Scores' : 'Your scores', splits.join(''), two ? '' : `${s.teams[0].scores.all.under + s.teams[0].scores.all.level} of ${plural(s.teams[0].scores.all.holes, 'hole')} at par or better.`);

  const pars = [3, 4, 5].filter((p) => s.teams[0].scores[p].holes);
  const cells = (p) => s.teams.map((x) => `<td class="on">${signed(x.scores[p].sum / x.scores[p].holes)}</td>`).join('');
  const parts = pars.length > 1 && part('Against par, by the par of the hole', `<table class="gt-table sb-par"><caption class="rs-hidden">Average against par on the par 3s, 4s and 5s</caption><thead><tr><td></td>${two ? s.teams.map((x) => `<th scope="col">${faces(x.places)}<span class="rs-hidden">${esc(who(x.places))}</span></th>`).join('') : '<th scope="col">A hole</th>'}</tr></thead><tbody>${pars.map((p) => `<tr><th scope="row">Par ${p}s <small>${plural(s.teams[0].scores[p].holes, 'hole')}</small></th>${cells(p)}</tr>`).join('')}</tbody></table>`, 'The average on a hole.');
  const won = two && part('Better score on the hole', splitHTML([{ n: s.won[0], name: who(s.teams[0].places), cls: 'a' }, { n: s.holes - sum(s.won), name: 'level', cls: 'same' }, { n: s.won[1], name: who(s.teams[1].places), cls: 'b' }]), say.card.format.shots ? 'Before handicap shots.' : '');
  return [factsHTML(told.flatMap(factsOf), say), shots, won, scored, parts];
}

/* ----------------------------------------------------------- many rounds */

const PLACES = ['tee', 'between', 'holed']; // here the last shot is always the one holed: not every round has the putts
const person = () => ({ rounds: 0, told: 0, ...Object.fromEntries([...PLACES, 'all'].map((k) => [k, { n: 0, of: 0, even: 0 }])) });

/** Adds the shots of one round to everybody of a team. `of` is how many were told, and `even` an even share of them. */
function addShots(all, { people, facts: { teams, holes } }, t) {
  const team = teams[t];
  const told = Object.fromEntries([...PLACES, 'all'].map((k) => [k, team.map(() => 0)]));
  for (const h of holes) h.teams[t].shots?.forEach((p, k) => {
    const mine = team.indexOf(p);
    if (mine < 0) return;
    told.all[mine]++;
    told[!k ? 'tee' : last(k, h.teams[t]) ? 'holed' : 'between'][mine]++;
  });
  if (!sum(told.all)) return;
  team.forEach((p, k) => {
    if (!people[p]) return; // somebody who deleted their account
    const x = at(all, people[p].key, person);
    x.rounds++;
    for (const kind of [...PLACES, 'all']) {
      const of = sum(told[kind]);
      x[kind].n += told[kind][k];
      x[kind].of += of;
      x[kind].even += of / team.length;
    }
  });
}

/**
 * rounds   how many, and `of`: the rounds by how many holes and how big the team was, most rounds first:
 *          [{ holes, size, rounds, sum: against par, under }], only where every par is known
 * long     18, or 9 while there are only rounds of nine: averages of the two are never mixed
 * best     your lowest round against par of `long` holes: { over, game } or null
 * scores   byPar() of your team over all rounds
 * told     rounds and holes where your team told whose shots
 * people   everybody in the teams of those rounds, and mates: only your own team. `you` is one of the people, or null
 * team     the players with you who score best, by average over 18 holes: { keys, rounds, average } or null
 * versus   two against two: how it went, with partners and opponents
 */
function record(games) {
  const of = new Map();
  const teams = new Map();
  const everyone = new Map();
  const mates = new Map();
  const scores = byPar([], 0);
  const told = { rounds: 0, holes: 0 };
  const rounds = games.map((game) => {
    const { facts: { teams: all, holes }, people, me } = game;
    const t = all.findIndex((team) => team.includes(me));
    byPar(holes, t, scores);
    all.forEach((_, k) => addShots(everyone, game, k));
    addShots(mates, game, t);
    const n = holes.filter((h) => h.teams[t].shots?.some((p) => p >= 0)).length;
    told.holes += n;
    if (n) told.rounds++;
    const over = holes.some((h) => h.par === null) ? null : sum(holes.map((h) => h.teams[t].strokes - h.par));
    const size = all[t].length;
    if (over !== null) {
      const x = at(of, `${game.holes}/${size}`, () => ({ holes: game.holes, size, rounds: 0, sum: 0, under: 0 }));
      x.rounds++;
      x.sum += over;
      x.under += holes.filter((h) => h.teams[t].strokes < h.par).length;
      const keys = all[t].map((p) => people[p]?.key);
      if (game.holes === 18 && !keys.includes(undefined)) {
        const mine = at(teams, [...keys].sort().join('|'), () => ({ keys: keys.filter((k) => k !== YOU), rounds: 0, sum: 0 }));
        mine.rounds++;
        mine.sum += over;
      }
    }
    return { game, over };
  });
  const lists = [...of.values()].sort((a, b) => b.holes - a.holes || b.rounds - a.rounds || b.size - a.size);
  const long = lists[0]?.holes || 0;
  const best = rounds.filter((x) => x.over !== null && x.game.holes === long).reduce((a, b) => (!a || b.over < a.over ? b : a), null); // the newest of the same
  const often = [...teams.values()].filter((x) => x.rounds >= ENOUGH).map((x) => ({ ...x, average: x.sum / x.rounds }));
  const versus = games.filter((x) => x.results[x.me]);
  const people = values(everyone);
  return {
    rounds: games.length, holes: sum(games.map((x) => x.facts.holes.length)), of: lists, long, best, scores, told, people, you: people.find((x) => x.key === YOU) || null,
    mates: values(mates).filter((x) => x.key !== YOU).sort((a, b) => ratio(b.all) - ratio(a.all) || b.all.of - a.all.of),
    team: sole(often, (x) => -x.average), versus: versus.length ? { ...tallyOf(versus.map((x) => x.results[x.me])), ...company(versus) } : null,
  };
}
const ratio = (x) => (x.even ? x.n / x.even : 0);
/** How often, against an even share: 1.4 is almost half as often again. Teams of two and of four can be compared this way. */
const show = (n) => `${n.toFixed(1)}×`;

function recordHTML(s, { who, cardRow, capped, board }) {
  const { you } = s;
  const main = s.of.filter((x) => x.holes === s.long).sort((a, b) => b.rounds - a.rounds)[0];
  const under = s.scores.all.under;
  const average = main && main.sum / main.rounds;
  const top = hero(
    { text: !main ? `You played ${plural(s.rounds, 'scramble')}` : s.rounds === 1 ? `Your one scramble: ${againstPar(average)}` : main.rounds === 1 ? `Your scramble over ${main.holes}: ${againstPar(average)}` : `You average ${againstPar(average)}`, help: 'games-scramble', about: 'your scramble numbers' },
    main && s.rounds > 1 ? `Over ${plural(main.rounds, 'round')} of ${main.holes} holes in a team of ${SIZE[main.size]}.` : '',
    [s.best && s.rounds > 1 && [signed(s.best.over), `best round of ${s.long}`], s.scores.all.holes && [under, under === 1 ? 'hole under par' : 'holes under par'], s.versus && [`${s.versus.won} of ${s.versus.games}`, 'won two against two'], you?.tee.of && [percent(you.tee.n, you.tee.of), 'of the tee shots yours']],
  );

  const rounds = s.of.length ? list(s.of.map((x) => row(`${x.holes} holes, team of ${SIZE[x.size]}`, signed(x.sum / x.rounds), `${plural(x.rounds, 'round')}, ${dec(x.under / x.rounds)} ${x.under === x.rounds ? 'hole' : 'holes'} under par${x.rounds === 1 ? '' : ' a round'}`))) + note('The average against par, before handicap shots.') + (s.best && s.rounds > 1 ? `<h3>Your best round</h3>${list([cardRow('best', s.best.game.id, againstPar(s.best.over).replace(/^./, (c) => c.toUpperCase()), '', s.long === 9 ? '9 holes' : '')])}` : '') : note('The average against par shows once a round has every par.');

  const tally = (x) => ({ won: x.under, tied: x.level, lost: x.over });
  const text = (x) => `${x.under} under, ${x.level} par, ${x.over} over`;
  const scores = s.scores.all.holes ? list([3, 4, 5].filter((p) => s.scores[p].holes).map((p) => row(`Par ${p}s`, signed(s.scores[p].sum / s.scores[p].holes), text(s.scores[p]), bar(tally(s.scores[p])))).concat(row('All holes', percent(under + s.scores.all.level, s.scores.all.holes), 'at par or better', bar(tally(s.scores.all))))) + note('The number is the average on a hole.') : '';

  const labels = { tee: 'Tee shots', between: 'Shots between', holed: 'Holed' };
  const shareRow = (label, x) => (x.of ? row(label, percent(x.n, x.of), `${x.n} of ${x.of}, an even share is ${dec(x.even)}`, meter(x.n / x.of)) : '');
  const from = s.told.holes < s.holes ? note(`From the ${s.told.holes} of ${plural(s.holes, 'hole')} where your team told whose shots.`) : '';
  const shares = you ? list([...PLACES.map((k) => shareRow(labels[k], you[k])), shareRow('All shots', you.all)]) + from : line('After a score you can tap whose shots you used. Then you see here how many were yours.');

  const mates = s.mates.length ? capped('mates', s.mates.map((x) => row(who(x.key), percent(x.all.n, x.all.of), `${x.all.n} of ${x.all.of} shots in ${plural(x.rounds, 'round')}, an even share is ${dec(x.all.even)}`, meter(x.all.n / x.all.of, false)))) + (s.told.holes >= ENOUGH * ENOUGH_HOLES ? '' : note('It takes some rounds before this says much.')) : '';
  const team = boxes([s.team && ['Your best team', s.team.keys.map(who).join(', ').replace(/, ([^,]*)$/, ' and $1'), `${signed(s.team.average)} a round, over ${s.team.rounds} rounds`]]);

  const { versus } = s;
  const against = versus ? list([row(plural(versus.games, 'round'), percent(versus.won, versus.games), tallyText(versus), bar(versus))]) + (versus.partners.length ? `<h3>On your side</h3>${capped('sides', versus.partners.map((x) => row(who(x.key), percent(x.won, x.games), wonOf(x, 'round'), bar(x))))}` : '') : '';
  return top + columns(
    [panel('Against par', rounds), panel('By the par of the hole', scores), panel('Two against two', against)],
    [panel('How many shots are yours', shares), panel('Whose shots you use most', team + mates), you ? board('scramble', 'The whole group', s.people, note('1.0× is an even share: a quarter of the shots in a team of four, half of them in a team of two.')) : ''],
  );
}

const byShare = (id, label, key, enough) => ({ id, label, value: (x) => ratio(x[key]), sample: (x) => x[key].of, enough, show, note: (x) => `${x[key].n} of ${x[key].of}, an even share is ${dec(x[key].even)}` });
const boards = [
  byShare('all', 'All shots', 'all', ENOUGH * ENOUGH_HOLES),
  byShare('tee', 'Tee shots', 'tee', ENOUGH_HOLES),
  byShare('between', 'Shots between', 'between', ENOUGH_HOLES),
  byShare('holed', 'Holed', 'holed', ENOUGH_HOLES),
];

const help = {
  title: 'Your scramble numbers',
  text: 'A scramble has one score for the team, so this is about the team you were in, before handicap shots. An average is only over rounds with as many holes and as many players. Whose shots you used counts on the holes where you tapped it: the tee shot, the shot that was holed, and the ones between. A penalty stroke is nobody’s shot. An even share is what everybody would have if the team used all of them equally often.',
};

export default { facts, card, cardHTML, record, recordHTML, boards, help };
