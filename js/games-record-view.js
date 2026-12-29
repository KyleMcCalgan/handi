// The Games tab of Analysis: every game you played on a scorecard, with a part of its own for wolf, skins and matchplay.
// The sums are in js/games-record.js. (js/games-view.js is something else: the rules of the games.)
//
// `host` is what the app provides:
//   cards()      your own scorecards and those you joined (they have an `entry`), newest first, or null while they load
//   openCard(id), esc, dateShort
// Names and courses are other people's words: they are escaped where they go into HTML and nowhere else. Buttons have an id,
// by which draw() gives the focus back.

import { YOU, ENOUGH, ENOUGH_HOLES, HOWS, SOURCES, SCORES, readGames, overall, wolfRecord, skinsRecord, matchRecord, ranked } from './games-record.js?v=20261229-4';

const $ = (id) => document.getElementById(id);
const SHOWN = 5; // rows of a list before "Show all"
const SECTIONS = [['all', 'Overview'], ['wolf', 'Wolf'], ['skins', 'Skins'], ['match', 'Matchplay']];
const RECORDS = { all: overall, wolf: wolfRecord, skins: skinsRecord, match: matchRecord };

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pct = (share) => `${Math.round(share * 100)}%`;
const part = (n, of) => pct(of ? n / of : 0);
/** 1.3, or 2 when it is a whole number. */
const dec = (n, digits = 1) => String(Number(n.toFixed(digits)));
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** 'Won 3, tied 1, lost 4' */
const tallyText = ({ won, tied, lost }, word = 'tied') => `Won ${won}, ${tied ? `${word} ${tied}, ` : ''}lost ${lost}`;
const wonOf = (x, one) => `Won ${x.won} of ${plural(x.games, one)}`;
const isMatch = (type) => type === 'match';

const bar = (t) => `<div class="gr-tally" aria-hidden="true">${['won', 'tied', 'lost'].map((k) => (t[k] ? `<span class="gr-${k}" style="flex-grow:${t[k]}"></span>` : '')).join('')}</div>`;
const meter = (share, you = true) => `<i class="gr-meter" aria-hidden="true"><em class="${you ? 'gr-you' : ''}" style="width:${Math.max(0, Math.min(100, Math.round(share * 100)))}%"></em></i>`;
const info = (key, about) => `<button class="info-trigger" type="button" data-help="${key}" aria-expanded="false" aria-label="About ${about}">i</button>`;
const panel = (title, body, more = '') => (body ? `<section class="panel gr-panel"><div class="gr-head"><h2>${title}</h2>${more}</div>${body}</section>` : '');
const note = (text) => (text ? `<p class="gr-note">${text}</p>` : '');
const line = (text) => (text ? `<p class="gr-line">${text}</p>` : '');
/** A row of text with something on the right. `sub` and `under` go below the text. */
const row = (main, value, sub = '', under = '') => `<li><div class="gr-row"><span><strong>${main}</strong>${sub ? `<small>${sub}</small>` : ''}</span>${value ? `<b>${value}</b>` : ''}</div>${under}</li>`;
const list = (rows) => `<ul class="gr-list">${rows.join('')}</ul>`;
/** The big number of a part, and three small ones. */
const hero = (title, sub, facts, under = '') =>
  `<section class="panel gr-hero"><div class="gr-top"><p class="gr-title">${title.text}</p>${info(title.help, title.about)}</div>${sub ? `<p class="gr-sub">${sub}</p>` : ''}${under}<dl class="gr-facts">${facts.filter(Boolean).map(([n, label]) => `<div><dd>${n}</dd><dt>${label}</dt></div>`).join('')}</dl></section>`;
const columns = (left, right) => {
  const [a, b] = [left, right].map((x) => x.filter(Boolean).join(''));
  return `<div class="gr-columns${a && b ? '' : ' one'}">${[a, b].filter(Boolean).map((x) => `<div>${x}</div>`).join('')}</div>`;
};

/* ------------------------------------------------- who does best at what */

// What the group can be put in order by. `value` is from 0 to 1 where `share` is true: the bar is then that part of the whole.
const lone = (x) => x.as.alone.games + x.as.blind.games;
const asWolfWon = (x) => HOWS.reduce((n, how) => n + x.as[how].won, 0);
const share = (id, label, value, sample, enough, text) => ({ id, label, value, sample, enough, note: text, show: pct, share: true });
const roundsWon = (label, of) => share('won', label, (x) => of(x).won / of(x).games, (x) => of(x).games, ENOUGH, (x) => `${of(x).won} of ${of(x).games}`);
const BOARDS = {
  all: [roundsWon('Win rate', (x) => x), { id: 'wins', label: 'Games won', value: (x) => x.won, sample: (x) => x.games, enough: 1, show: String, note: (x) => `of ${x.games}` }],
  wolf: [
    { id: 'points', label: 'Points a hole', value: (x) => x.points / x.counted, sample: (x) => x.counted, enough: ENOUGH * ENOUGH_HOLES, show: (n) => n.toFixed(2), note: (x) => plural(x.counted, 'hole') },
    share('wolf', 'Wins as wolf', (x) => asWolfWon(x) / x.wolf, (x) => x.wolf, ENOUGH_HOLES, (x) => `${asWolfWon(x)} of ${plural(x.wolf, 'hole')}`),
    share('picked', 'Gets picked', (x) => x.picked / x.chances, (x) => x.chances, ENOUGH * ENOUGH_HOLES, (x) => `${x.picked} of ${plural(x.chances, 'chance')}`),
    share('alone', 'Goes alone', (x) => lone(x) / x.wolf, (x) => x.wolf, ENOUGH_HOLES, (x) => `${lone(x)} of ${plural(x.wolf, 'hole')}`),
    roundsWon('Rounds won', (x) => x.rounds),
  ],
  skins: [
    share('share', 'Share of skins', (x) => x.skins / x.offer, (x) => (x.offer ? x.rounds.games : 0), ENOUGH, (x) => `${x.skins} of ${x.offer}`),
    { id: 'pot', label: 'Biggest pot', value: (x) => x.biggest?.size || 0, sample: (x) => x.rounds.games, enough: 1, show: String, note: (x) => plural(x.rounds.games, 'round') },
    { id: 'carried', label: 'Carried pots', value: (x) => x.carried.holes / x.rounds.games, sample: (x) => x.rounds.games, enough: ENOUGH, show: (n) => `${dec(n)} a round`, note: (x) => `${x.carried.holes} in ${plural(x.rounds.games, 'round')}` },
    roundsWon('Rounds won', (x) => x.rounds),
  ],
  match: [roundsWon('Matches won', (x) => x), share('holes', 'Holes won', (x) => x.holesWon / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.holesWon} of ${plural(x.holes, 'hole')}`)],
};

/* -------------------------------------------------------------- the parts */

/** The whole tab as HTML. `state` is { section, by: { section: board id }, open: Set of lists that are shown whole }. */
export function gameStatsHTML(read, state, { esc, dateShort }) {
  const { games, names, unfinished } = read;
  const who = (key) => (key === YOU ? 'You' : esc(names.get(key) || 'Somebody'));
  const cards = new Map(games.map((x) => [x.id, x]));

  /** A row that opens a scorecard. `slot` tells two rows of one card apart. */
  const cardRow = (slot, id, main, value, sub) => {
    const x = cards.get(id);
    return `<li><button type="button" class="gr-row" id="grCard-${slot}-${esc(id)}" data-gr-card="${esc(id)}"><span><strong>${main}</strong><small>${[sub, esc(x.course || 'Unknown course'), esc(dateShort(x.date))].filter(Boolean).join(' · ')}</small></span>${value ? `<b>${value}</b>` : ''}<i class="gr-go" aria-hidden="true">›</i></button></li>`;
  };
  /** The first few of `rows`, with a button for the rest. */
  const capped = (id, rows) => {
    const open = state.open.has(id);
    const more = rows.length > SHOWN + 1; // a button for one more row is no gain
    return `${list(more && !open ? rows.slice(0, SHOWN) : rows)}${more ? `<button type="button" class="btn small gr-more" id="grMore-${id}" data-gr-more="${id}" aria-expanded="${open}">${open ? 'Show fewer' : `Show all ${rows.length}`}</button>` : ''}`;
  };

  function board(section, title, people, more = '') {
    if (people.length < 2) return '';
    const all = BOARDS[section];
    const by = all.find((x) => x.id === state.by[section]) || all[0];
    const rows = ranked(people, by);
    const most = Math.max(...rows.filter((x) => x.enough).map((x) => x.value), 0);
    const shown = rows.map((x) => {
      const you = x.key === YOU;
      const value = by.show(x.value);
      return row(`${x.enough ? `<span class="gr-rank">${x.rank}</span>` : ''}${who(x.key)}`, x.enough ? value : 'Too few yet', by.note(x), x.enough ? meter(by.share ? x.value : most ? x.value / most : 0, you) : '');
    });
    const chips = all.map((x) => `<button type="button" class="chip gr-chip${x === by ? ' on' : ''}" id="grBy-${x.id}" data-gr-by="${x.id}" aria-pressed="${x === by}">${x.label}</button>`).join('');
    return panel(title, `<div class="chips gr-chips" role="group" aria-label="In order of">${chips}</div>${capped(`board-${section}`, shown)}${more}`, info('gamesBoard', 'the order of the group'));
  }

  const boxes = (all) => {
    const some = all.filter(Boolean);
    return some.length ? `<div class="gr-boxes">${some.map(([label, name, text]) => `<div><small>${label}</small><strong>${name}</strong><span>${text}</span></div>`).join('')}</div>` : '';
  };

  /** People you played with or against, with how it went. */
  const company = (id, people, one, text) => capped(id, people.map((x) => row(who(x.key), part(x.won, x.games), text(x, one), bar(x))));

  function overview(s) {
    const solo = s.alone ? `${plural(s.alone, 'round')} on your own ${s.alone === 1 ? 'has' : 'have'} no winner and ${s.alone === 1 ? 'is' : 'are'} left out.` : '';
    const wait = unfinished ? `${plural(unfinished, 'game')} with a hole missing ${unfinished === 1 ? 'does' : 'do'} not count.` : '';
    const left = note([solo, wait].filter(Boolean).join(' '));
    const { now, best } = s.runs;
    const spoken = { won: 'won', tied: 'tied', lost: 'lost' };
    const form = s.form.length > 1
      ? `<div class="gr-form"><span id="grForm">Last ${s.form.length}, newest first</span><ol aria-labelledby="grForm">${s.form.map((r) => `<li class="gr-${r}"><span aria-hidden="true">${r[0].toUpperCase()}</span><span class="sr-only">${spoken[r]}</span></li>`).join('')}</ol></div>`
      : '';
    const title = { text: s.games === 1 ? { won: 'You won your one game', tied: 'You tied your one game', lost: 'You lost your one game' }[now.result] : s.games ? `You won ${s.won} of ${s.games} games` : 'No games against others yet', help: 'games', about: 'your record in games' };
    const top = hero(
      title,
      s.games >= ENOUGH ? `That is ${part(s.won, s.games)}. An even share, by how many played, would be ${part(s.even, s.games)}.` : '',
      s.games > 1 && [[s.won, 'won'], [s.tied, 'tied'], [s.lost, 'lost'], now.games > 1 && [now.games, `${spoken[now.result]} in a row now`], best > 1 && [best, 'most won in a row']] || [],
      s.games > 1 ? bar(s) + form : '',
    );
    const word = (x) => tallyText(x, isMatch(x.type) ? 'halved' : 'tied');
    const types = s.types.map((x) => {
      const goes = SECTIONS.some(([id]) => id === x.type);
      const inside = `<span><strong>${x.name}</strong><small>${x.games ? word(x) : plural(x.count, 'round')}</small></span><b>${x.count}</b>`;
      return `<li>${goes ? `<button type="button" class="gr-row" id="grType-${x.type}" data-gr-to="${x.type}">${inside}<i class="gr-go" aria-hidden="true">›</i></button>` : `<div class="gr-row">${inside}</div>`}${x.games ? bar(x) : ''}</li>`;
    });
    const against = (x) => `You won ${x.won}, ${who(x.key)} ${x.theirs}, in ${x.games} games`;
    const facts = boxes([
      s.favourite && ['Your favourite game', s.favourite.name, `Played ${times(s.favourite.count)}`],
      s.strongest && ['Your strongest game', s.strongest.name, `${wonOf(s.strongest, 'game')}`],
      s.toughest && ['Beats you most', who(s.toughest.key), against(s.toughest)],
      s.easiest && ['You beat most', who(s.easiest.key), against(s.easiest)],
      s.partner && ['Your best partner', who(s.partner.key), `${wonOf(s.partner, 'game')} on one side`],
      s.course && ['Your lucky course', esc(s.course.name), `${wonOf(s.course, 'game')} there`],
    ]);
    const latest = games.slice(0, SHOWN).map((x) => {
      const r = x.results[x.me];
      const tag = r ? `<span class="gr-tag gr-${r}">${{ won: 'Won', tied: isMatch(x.type) ? 'Halved' : 'Tied', lost: 'Lost' }[r]}</span>` : '';
      return cardRow('last', x.id, `${x.name}: ${esc(x.result)}`, tag, '');
    });
    return top + columns(
      [panel('What stands out', facts), panel('Game by game', list(types) + left), panel('Latest games', list(latest))],
      [board('all', 'Who wins the most', s.people), s.opponents.length ? panel('You against', company('against', s.opponents, 'game', (x) => `${plural(x.games, 'game')}: you won ${x.won}, ${who(x.key)} ${x.theirs}`) + note('The percentage is games you won. The rest were tied, or won by somebody else.')) : ''],
    );
  }

  function wolf(s) {
    const { you } = s;
    const wolfHoles = you.wolf;
    const won = asWolfWon(you);
    const labels = { pair: 'With a partner', alone: 'Alone', blind: 'Blind' };
    const top = hero(
      { text: s.rounds === 1 ? `${{ won: 'You won', tied: 'You tied', lost: 'You lost' }[resultOf(you.rounds)]} your one round of wolf` : `You won ${you.rounds.won} of ${s.rounds} rounds of wolf`, help: 'gamesWolf', about: 'your wolf numbers' },
      s.rounds >= ENOUGH ? `${part(you.rounds.won, s.rounds)}, where an even share would be ${part(s.even, s.rounds)}.` : '',
      [you.counted && [dec(you.points / you.counted, 2), 'points a hole'], [`${won} of ${wolfHoles}`, 'holes won as wolf'], [`${you.picked} of ${you.chances}`, 'times picked']],
    );
    const how = HOWS.map((k) => {
      const x = you.as[k];
      return x.games ? row(labels[k], x.counted ? `${dec(x.points / x.counted, 2)} a hole` : '', `${wonOf(x, 'hole')}${x.tied ? `, tied ${x.tied}` : ''}`, bar(x)) : row(labels[k], '', 'Not tried yet');
    });
    const solo = { games: lone(you), points: you.as.alone.points + you.as.blind.points, counted: you.as.alone.counted + you.as.blind.counted };
    const [mine, theirs] = [solo.points / solo.counted, you.as.pair.points / you.as.pair.counted].map((n) => Number(n.toFixed(2)));
    const pays = solo.counted >= ENOUGH_HOLES && you.as.pair.counted >= ENOUGH_HOLES
      ? mine === theirs ? 'It earns you the same as taking a partner.' : mine > theirs ? 'It <strong>earns you more</strong> than taking a partner.' : 'It <strong>earns you less</strong> than taking a partner.'
      : solo.games ? `Whether it pays can be said after ${ENOUGH_HOLES} holes of each.` : '';
    const often = wolfHoles >= ENOUGH_HOLES
      ? `You go alone on <strong>${part(solo.games, wolfHoles)}</strong> of your holes as the wolf${s.othersAlone.wolf >= ENOUGH_HOLES ? `, the others on ${part(s.othersAlone.lone, s.othersAlone.wolf)}` : ''}. ${pays}`
      : solo.games ? `You went alone on ${solo.games} of ${plural(wolfHoles, 'hole')} as the wolf. ${pays}` : '';

    const all = SOURCES.map((k) => [k, you.from[k]]);
    const label = { pair: 'As the wolf with a partner', alone: 'As the wolf on your own', partner: 'As the partner', against: 'Against the wolf' };
    const from = you.points > 0
      ? list(all.sort((a, b) => b[1] - a[1]).map(([k, n]) => row(label[k], part(n, you.points), plural(n, 'point'), meter(n / you.points)))) : '<p class="gr-note">No points yet.</p>';
    const few = s.usual.rounds < s.rounds || s.usual.own
      ? `Points are from the ${s.usual.rounds === 1 ? 'one round' : `${s.usual.rounds} rounds`} ${s.usual.own ? 'with the same points of your own' : 'with the usual points'}.` : '';

    const fair = `You were picked <strong>${times(you.picked)}</strong> in ${plural(you.chances, 'chance')}. An even share would be about ${Math.round(you.even)}.`;
    const together = (x) => `${wonOf(x, 'hole')} together`;
    const pick = (id, title, people, empty) => `<h3>${title}</h3>${people.length ? capped(id, people.map((x) => row(who(x.key), times(x.games), together(x), bar(x)))) : note(empty)}`;
    const stars = boxes([
      s.mostPicked && ['Picked most of all', who(s.mostPicked.key), `${plural(s.mostPicked.picked, 'time')} in ${plural(s.mostPicked.chances, 'chance')}`],
      s.youPick && ['Your favourite partner', who(s.youPick.key), `You picked them ${times(s.youPick.games)}`],
      s.picksYou && ['Picks you most', who(s.picksYou.key), times(s.picksYou.games).replace(/^./, (c) => c.toUpperCase())],
      s.bestWith && ['You win most with', who(s.bestWith.key), together(s.bestWith)],
    ]);

    const before = { points: you.points - you.last.points, holes: you.counted - you.last.holes };
    const { back, slipped } = s.late;
    const turns = [
      back ? `You won <strong>${plural(back, 'round')}</strong> from behind there.` : '',
      slipped ? `You were ahead before them ${times(slipped)} and did not win.` : '',
    ].filter(Boolean).join(' ') || (s.rounds > 1 ? 'No round of yours was turned around there yet.' : '');
    const late = you.last.holes
      ? `<div class="gr-two"><div><b>${dec(you.last.points / you.last.holes, 2)}</b><small>points a hole on the last two</small></div><div><b>${dec(before.points / before.holes, 2)}</b><small>points a hole before them</small></div></div>${line(turns)}${note(`Over ${you.last.holes} holes. You were the wolf on ${you.last.wolf} of them.`)}`
      : '';
    return top + columns(
      [panel('Who picks whom', stars + line(fair) + pick('picks', 'You picked', you.picks, 'You have not picked anybody yet.') + pick('pickers', 'Picked you', you.pickers, 'Nobody has picked you yet.')), panel('The last two holes', late)],
      [panel('When you are the wolf', list(how) + line(often)), panel('Where your points come from', from + note(few)), board('wolf', 'The whole group', s.people, note(few))],
    );
  }

  function skins(s) {
    const { you } = s;
    const long = you.by[18].rounds ? 18 : 9; // an average over 18 holes, or nines while there is nothing else: never mixed
    const top = hero(
      { text: you.offer ? `You took ${you.skins} of ${plural(you.offer, 'skin')}` : 'No skins won yet', help: 'gamesSkins', about: 'your skins numbers' },
      s.count >= ENOUGH && you.offer ? `That is ${part(you.skins, you.offer)}. An even share, by how many played, would be ${part(you.even, you.offer)}.` : '',
      [[dec(you.by[long].skins / you.by[long].rounds), `skins a round of ${long}`], [`${you.rounds.won} of ${s.count}`, `${s.count === 1 ? 'round' : 'rounds'} won`], [you.holes, 'holes won']],
    );
    const pots = [
      s.biggest && cardRow('pot', s.biggest.game.id, `The biggest pot: ${s.biggest.key ? who(s.biggest.key) : 'a deleted player'}`, plural(s.biggest.size, 'skin'), `Hole ${s.biggest.hole}`),
      you.biggest && you.biggest !== s.biggest && cardRow('mine', you.biggest.game.id, 'Your biggest pot', plural(you.biggest.size, 'skin'), `Hole ${you.biggest.hole}`),
      you.best && cardRow('round', you.best.game.id, 'Your best round', plural(you.best.skins, 'skin'), ''),
    ].filter(Boolean);
    const labels = { eagle: 'Eagle or better', birdie: 'Birdie', par: 'Par', bogey: 'Bogey', double: 'Double bogey or worse' };
    const scored = SCORES.reduce((n, k) => n + you.scores[k], 0);
    const how = scored
      ? list(SCORES.filter((k) => you.scores[k]).map((k) => row(labels[k], part(you.scores[k], scored), plural(you.scores[k], 'hole'), meter(you.scores[k] / scored)))) + note('Your score without handicap shots, on the holes you won.')
      : '';
    const carried = `${you.carried.holes ? line(`You took <strong>${plural(you.carried.holes, 'carried pot')}</strong>, worth ${plural(you.carried.skins, 'skin')}: ${part(you.carried.skins, you.skins)} of all you won.`) : line('You have not won a carried pot yet.')}
      ${line(`${part(s.tied, s.holes)} of all holes were tied${s.left ? `, and ${plural(s.left, 'skin')} ${s.left === 1 ? 'was' : 'were'} left over after the last hole` : ''}.`)}`;
    const spots = s.spots.map((x) => row(`Hole ${x.hole}`, plural(x.skins, 'skin'), `${esc(x.course || 'Unknown course')} · won ${times(x.holes)}`));
    return top + columns(
      [panel('Pots to remember', pots.length ? list(pots) + note(s.same ? `${plural(s.same, 'more pot was', 'more pots were')} as big. This is the latest.` : '') : ''), panel('What you win them with', how), panel('Carried pots', carried)],
      [board('skins', 'The whole group', s.people), panel('Your best holes', spots.length ? list(spots) : '')],
    );
  }

  function match(s) {
    const { won, lost } = s.margins;
    const single = s.games === 1;
    const top = hero(
      { text: single ? `You ${{ won: 'won', tied: 'halved', lost: 'lost' }[s.matches[0].result]} your one match` : `You won ${s.won} of ${s.games} matches`, help: 'gamesMatch', about: 'your matchplay numbers' },
      single ? '' : `${tallyText(s, 'halved')}.`,
      [won !== null && [`${dec(won)} up`, s.won === 1 ? 'your win' : 'average win'], lost !== null && [`${dec(lost)} down`, s.lost === 1 ? 'your loss' : 'average loss'], s.close.games && [`${s.close.won} of ${s.close.games}`, 'won on the last hole']],
      single ? '' : bar(s),
    );
    const versus = ({ game }) => `v ${game.people.map((x, p) => (game.side[p] === game.side[game.me] ? '' : x ? who(x.key) : 'a deleted player')).filter(Boolean).join(' and ')}`;
    const by = (m) => (m.left ? `${m.up} & ${m.left}` : `${m.up} ${m.result === 'won' ? 'up' : 'down'}`);
    const marks = [
      s.best && cardRow('best', s.best.game.id, 'Your biggest win', by(s.best), versus(s.best)),
      s.worst && cardRow('worst', s.worst.game.id, 'Your heaviest loss', by(s.worst), versus(s.worst)),
      s.back.most && cardRow('back', s.back.most.game.id, 'Your best comeback', `from ${-s.back.most.low} down`, versus(s.back.most)),
      s.slipped.most && cardRow('slip', s.slipped.most.game.id, 'The one that got away', `from ${s.slipped.most.high} up`, versus(s.slipped.most)),
    ].filter(Boolean);
    const holesOf = (x) => x.won + x.tied + x.lost;
    const net = (x) => (x.won === x.lost ? 'Level' : `${x.won > x.lost ? '+' : '−'}${Math.abs(x.won - x.lost)}`);
    const nineRow = (label, x) => (holesOf(x) ? row(label, net(x), tallyText(x, 'halved'), bar(x)) : '');
    const split = s.nines.rounds ? nineRow('Front nine', s.nines.front) + nineRow('Back nine', s.nines.back) : '';
    const holes = list([nineRow('All holes', s.holes), split]) + note(`The number is holes won less holes lost.${s.nines.rounds && s.nines.rounds < s.games ? ' The nines are from rounds of 18.' : ''}`);
    const { ahead, behind } = s.turn;
    const turn = [
      ahead.games ? row('Ahead after nine', `${ahead.won} of ${ahead.games}`, 'matches won', bar(ahead)) : '',
      behind.games ? row('Behind after nine', `${behind.won} of ${behind.games}`, 'matches won', bar(behind)) : '',
    ].filter(Boolean);
    const story = line([
      s.back.games ? `You came from behind to win <strong>${times(s.back.games)}</strong>.` : s.won && s.games >= ENOUGH ? 'You have never had to come from behind to win.' : '',
      s.slipped.games ? `You were ahead and lost ${times(s.slipped.games)}.` : s.lost && s.games >= ENOUGH ? 'You have never lost after being ahead.' : '',
    ].filter(Boolean).join(' '));
    const facts = boxes([
      s.toughest && ['Toughest opponent', who(s.toughest.key), tallyText(s.toughest, 'halved')],
      s.easiest && ['You beat most', who(s.easiest.key), tallyText(s.easiest, 'halved')],
      s.partner && ['Best partner', who(s.partner.key), tallyText(s.partner, 'halved')],
    ]);
    const went = (x) => tallyText(x, 'halved');
    const people = `${facts}<h3>Against</h3>${s.opponents.length ? company('rivals', s.opponents, 'match', went) : note('Whoever you played has deleted their account.')}${s.partners.length ? `<h3>On your side</h3>${company('partners', s.partners, 'match', went)}` : ''}${note('The percentage is matches won.')}`;
    return top + columns(
      [panel('Hole by hole', holes), panel('Matches to remember', marks.length ? list(marks) : ''), panel('Turning a match around', (turn.length ? list(turn) : '') + story)],
      [panel('With and against', people), board('match', 'The whole group', s.people)],
    );
  }

  const chips = `<div class="chips gr-chips gr-sections" role="group" aria-label="Which game">${SECTIONS.map(([id, label]) => `<button type="button" class="chip gr-chip${id === state.section ? ' on' : ''}" id="grSection-${id}" data-gr-section="${id}" aria-pressed="${id === state.section}">${label}</button>`).join('')}</div>`;
  const record = RECORDS[state.section](games);
  const [, name] = SECTIONS.find(([id]) => id === state.section);
  const body = record
    ? { all: overview, wolf, skins, match }[state.section](record)
    : `<section class="panel gr-panel gr-none"><h2>No ${name.toLowerCase()} yet</h2><p>Choose ${name} as the game when you score a round live. Once every hole is in and the round is finished, it shows here.</p><button type="button" class="btn primary" data-live-new>Score it live</button></section>`;
  return chips + body;
}
/** The result in a tally of one. */
const resultOf = (tally) => ['won', 'tied', 'lost'].find((k) => tally[k]);

export function introHTML(unfinished) {
  return `<h2>No games yet</h2><p>Pick a game when you score a round live, such as wolf, skins or matchplay. Once the round is finished you see here who wins, who picks whom, and where the points come from.</p>${unfinished ? `<p>${unfinished === 1 ? 'One game has' : `${unfinished} games have`} a hole missing, so nobody can say who won. You can still fill it in from Scorecards.</p>` : ''}<button type="button" class="btn primary" data-live-new>Score it live</button>`;
}

/* ---------------------------------------------------------------- the tab */

export function createGameStats(host) {
  let on = false; // signed in
  let read = null;
  const fresh = () => ({ section: 'all', by: {}, open: new Set() });
  let state = fresh();

  const tabOpen = () => Boolean($('analysis')?.classList.contains('active') && $('gameStats') && !$('gameStats').hidden);

  /** Draws if it says something else than what is there. A redraw replaces the control that was used, so the focus is put back on it. */
  function draw() {
    const loading = !read;
    const none = !loading && !read.games.length;
    const focused = document.activeElement?.id;
    const parts = [[$('gameStatsIntro'), none ? introHTML(read.unfinished) : ''], [$('gameStatsBody'), loading ? '<p class="gr-note">Loading your scorecards…</p>' : none ? '' : gameStatsHTML(read, state, host)]];
    let redrawn = false;
    for (const [box, html] of parts) {
      box.hidden = !html;
      if (box.grHTML === html) continue;
      box.innerHTML = box.grHTML = html;
      redrawn = true;
    }
    if (redrawn && focused?.startsWith('gr')) $(focused)?.focus({ preventScroll: true });
  }

  /** Reads the cards again. Only called while the tab is open. */
  function render() {
    if (!on) return;
    const cards = host.cards();
    read = cards && readGames(cards);
    draw();
  }

  document.addEventListener('click', (evt) => {
    const el = evt.target.closest?.('[data-gr-section], [data-gr-to], [data-gr-by], [data-gr-more], [data-gr-card]');
    if (!el || !read) return;
    const { grSection, grTo, grBy, grMore, grCard } = el.dataset;
    if (grCard) return host.openCard(grCard);
    if (grMore && !state.open.delete(grMore)) state.open.add(grMore);
    if (grBy) state.by[state.section] = grBy;
    if (grSection || grTo) state.section = grSection || grTo;
    draw();
    if (!grTo) return;
    // the row it was tapped on is gone, and it was further down
    $(`grSection-${grTo}`).focus({ preventScroll: true });
    $('gameStats').scrollIntoView?.({ block: 'start' });
  });

  return {
    start() {
      on = true;
    },
    /** Signed out: nothing of this account stays on the page. */
    stop() {
      on = false;
      read = null;
      state = fresh();
      for (const id of ['gameStatsIntro', 'gameStatsBody']) if ($(id)) $(id).innerHTML = $(id).grHTML = '';
    },
    /** The cards changed. Called often, and mostly this is not on screen. */
    update() {
      if (on && tabOpen()) render();
    },
    render,
  };
}
