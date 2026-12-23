// Home: the handicap card with the Over par / Rating + slope switch and your goal, shortcuts, four live stats, the
// trend and your latest rounds. The sums are in js/home-stats.js, js/handicap.js and js/stats.js.
//
// app.js passes everything in through `host`:
//   data()          { settings, rules, rounds, eligible, tee, series, before }  (see renderHome)
//   listContext()   for the round cards            signed, dateShort, esc
//   playing()       a live round is in progress    daily() -> Promise of { daily, today } or null
//   actions         { live, hit, whatIf(score?), daily, statistics(panelId?), forecast }
//   saveGoal(goal | null), open(id), close(id)

import * as hc from './handicap.js?v=20261223-6';
import { handicapRange } from './stats.js?v=20261223-6';
import { lineChart } from './charts.js?v=20261223-6';
import { roundList } from './round-list.js?v=20261223-6';
import { modeSwitch } from './mode-switch.js?v=20261223-6';
import { scoreToBeat, recentForm, goalMode, goalProgress, goalProblem, makeGoal, dailyLine } from './home-stats.js?v=20261223-6';

const $ = (id) => document.getElementById(id);
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : '—');

const icon = (paths) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const ICONS = {
  live: icon('<path d="M4 14V2.5"></path><path d="M4.5 3H12L9.6 5.2 12 7.4H4.5"></path><path d="M2.5 14h11"></path>'),
  hit: icon('<path d="M12.5 1.8L7.2 11"></path><path d="M7.2 11l1.2 2.2c.3.6-.1 1-.7 1H3.6c-1 0-1.6-.5-1.6-1.2 0-1 1-1.4 2.3-1.5z"></path>'),
  whatIf: icon('<path d="M2 4.5l4 4 2.5-2.5 5 5"></path><path d="M13.5 7.5V11H10"></path>'),
  daily: icon('<circle cx="8" cy="8" r="6"></circle><path d="M6.5 5.5v5l4-2.5z"></path>'),
};

export function createHome(host) {
  const { esc, signed, dateShort } = host;
  const help = (key, label) => `<button class="info-trigger" type="button" data-help="${key}" aria-expanded="false" aria-label="About ${esc(label)}">i</button>`;
  let daily = ''; // the line on the Daily tile
  let asking = 0;
  let latest = null; // what was drawn last, for the goal window and What if?
  let beat = null;

  // Home is drawn again on every change to the player's data. A part that reads the same is left alone, so a tap is never
  // lost to it, and one that differs keeps the focus where it was.
  const drawn = new Map();
  function draw(id, html) {
    if (drawn.get(id) === html) return;
    drawn.set(id, html);
    const box = $(id);
    const at = box.contains(document.activeElement) ? document.activeElement.dataset : {};
    const same = at.mode ? `[data-mode="${at.mode}"]` : at.home ? `[data-home="${at.home}"]` : at.help ? `[data-help="${at.help}"]` : '';
    box.innerHTML = html;
    if (same) box.querySelector(same)?.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------- handicap card */

  function goalHTML(goal, handicap) {
    if (handicap === null) return '';
    const p = goalProgress(goal, handicap);
    if (!p) return '<button type="button" class="link-btn hm-set-goal" data-home="goal">Set a goal</button>';
    const left = p.reached ? 'Goal reached' : `${fmt(p.left)} to go`;
    return `<button type="button" class="hm-goal${p.reached ? ' reached' : ''}" data-home="goal" aria-label="Goal ${fmt(p.target)}, ${left}. Change it">
      <span class="hm-goal-text"><span>Goal ${fmt(p.target)}</span><b>${left}</b></span>
      <span class="hm-goal-bar"><i style="width:${(p.part * 100).toFixed(1)}%"></i></span></button>`;
  }

  function cardHTML({ settings, rules, eligible }) {
    const c = hc.calculate(eligible, settings);
    const other = hc.calculate(eligible, { ...settings, useCourseRatings: !settings.useCourseRatings }).handicap;
    const delta = hc.sinceLastRound(eligible, settings)?.delta;
    const moved =
      delta === null || delta === undefined ? '' : Math.abs(delta) < 0.05 ? 'No change since your last round' : `${delta < 0 ? '▼' : '▲'} ${fmt(Math.abs(delta))} since your last round`;
    const foot =
      c.handicap === null
        ? `${c.recordCount} of the 3 scores needed`
        : `Best ${c.best.length} of ${c.recordCount}` + (c.adjustment ? `, includes a −${Math.abs(c.adjustment).toFixed(1)} early-record adjustment` : '');
    const numbers = settings.useCourseRatings ? { overPar: other, rating: c.handicap } : { overPar: c.handicap, rating: other };
    return `<div class="card highlight hm-card">
      <div class="card-head"><div class="k">Estimated handicap</div>${help('handicap', 'your estimated handicap')}</div>
      <div class="hm-now"><div class="v">${fmt(c.handicap)}</div><div>${moved ? `<div class="move">${moved}</div>` : ''}<div class="foot">${foot}</div></div></div>
      ${goalHTML(settings.goals[goalMode(settings)], c.handicap)}
      ${modeSwitch(settings.useCourseRatings, { overPar: fmt(numbers.overPar), rating: fmt(numbers.rating) })}
      <div class="hm-rules"><button type="button" class="link-btn" data-go="settings" aria-label="Calculation settings: ${esc(rules)}">${esc(rules)}</button>${help('mode', 'over par and rating plus slope')}</div>
    </div>`;
  }

  /* ----------------------------------------------------------- shortcuts */

  function renderTools() {
    const tool = (key, label, line = '') =>
      `<button type="button" class="hm-tool" data-home="${key}"><span class="hm-icon">${ICONS[key]}</span><span class="hm-tool-text"><strong>${label}</strong>${line ? `<span>${esc(line)}</span>` : ''}</span></button>`;
    draw('homeTools', tool('live', host.playing() ? 'Continue round' : 'Score it live') + tool('hit', 'What do I hit?') + tool('whatIf', 'What if I shoot?') + tool('daily', 'Daily hole', daily));
  }

  /** Reads how the Daily stands. Called when Home opens, as it changes on the Play page. */
  async function refreshDaily() {
    const asked = ++asking;
    const answer = await host.daily().catch(() => null);
    if (asked !== asking) return; // somebody else has signed in, or Home was opened again
    daily = answer ? dailyLine(answer.daily, answer.today) : '';
    renderTools();
  }

  /* ---------------------------------------------------------- live stats */

  // The title is the button and covers the card, so the "i" can sit beside it.
  const stat = (key, title, helpKey, body, wide = false) =>
    `<div class="card hm-stat${wide ? ' wide' : ''}"><div class="card-head"><button type="button" class="hm-open" data-home="${key}">${title}</button>${help(helpKey, title.toLowerCase())}</div>${body}</div>`;
  const big = (value, foot) => `<div class="v">${value}</div><div class="foot">${foot}</div>`;
  const quiet = (text) => `<p class="hint hm-quiet">${text}</p>`;

  function beatHTML({ settings, eligible, tee }) {
    beat = scoreToBeat(eligible, settings, tee);
    const at = tee ? esc(tee.name) : '';
    const body = !beat
      ? quiet(hc.calculate(eligible, settings).handicap === null ? 'Appears once you have a handicap.' : 'Play a course with a rating to see this.')
      : beat.any
        ? big('Any score', `Your next round at ${at} brings your handicap down.`)
        : big(`${beat.score}<small>or better</small>`, `${at} · ${beat.best ? 'a new personal best, and ' : ''}takes you to ${fmt(beat.after)}`);
    return stat('beat', 'Score to beat', 'toBeat', body, true);
  }

  function formHTML({ settings, eligible, before }) {
    const form = recentForm(eligible.map((r, i) => ({ id: r.id, value: hc.valueOf(r, settings), before: before[i] })));
    if (!form) return stat('form', 'Recent form', 'form', quiet('Appears after a few more qualifying rounds.'), true);
    const most = Math.max(...form.rounds.map((r) => Math.abs(r.diff)), 1);
    // Up is worse and down is better, like the score itself; the middle line is the handicap you held.
    const bars = form.rounds
      .map((r) => {
        const good = r.diff < 0;
        const height = Math.max(2, (Math.abs(r.diff) / most) * 20);
        return `<span class="hm-bar${good ? ' good' : ''}"><i style="height:${height.toFixed(1)}px"></i><b>${signed(Number(r.value.toFixed(1)))}</b></span>`;
      })
      .join('');
    const a = form.against;
    const size = a && Math.abs(a.delta).toFixed(1);
    const words = !a ? '' : size === '0.0' ? `Level with the ${a.previousN} before` : `${size} ${a.delta < 0 ? 'better' : 'worse'} than the ${a.previousN} before`;
    const told = form.rounds.map((r) => `${signed(Number(r.value.toFixed(1)))}, ${r.diff < 0 ? 'better' : 'not better'} than your handicap`).join('; ');
    return stat('form', 'Recent form', 'form', `<div class="hm-bars" role="img" aria-label="Latest rounds, oldest first: ${told}">${bars}</div><div class="foot">${words}</div>`, true);
  }

  function lowHTML({ series }, today) {
    const range = handicapRange(series, today);
    if (!range) return stat('low', 'Your low', 'low', quiet('Appears once you have a handicap.'));
    const away = Number(fmt(range.current)) - Number(fmt(range.low.val));
    return stat('low', 'Your low', 'low', big(fmt(range.low.val), away < 0.05 ? 'You are there now' : `${away.toFixed(1)} to go · ${dateShort(range.low.date)}`));
  }

  function dropHTML({ settings, eligible }) {
    const next = hc.sinceLastRound(eligible, settings)?.nextDrop;
    if (!next) return stat('drop', 'Next to drop off', 'drop', quiet('No counted scores yet.'));
    return stat('drop', 'Next to drop off', 'drop', big(signed(hc.valueOf(next.round, settings)), `${next.left === 1 ? 'With your next round' : `In ${next.left} rounds`} · ${esc(next.round.course || 'Unknown course')}`));
  }

  /* ---------------------------------------------------------------- goal */

  function openGoal() {
    const { settings, eligible } = latest;
    const goal = settings.goals[goalMode(settings)];
    const now = hc.calculate(eligible, settings).handicap;
    if (now === null) return;
    $('goalNow').textContent = `Your ${settings.useCourseRatings ? 'Rating + slope' : 'Over par'} handicap is ${fmt(now)}. Each way of calculating has its own goal.`;
    $('goalInput').value = goal ? goal.target.toFixed(1) : '';
    $('goalError').textContent = '';
    $('goalRemove').hidden = !goal;
    host.open('goalOverlay');
    $('goalInput').focus();
  }

  $('goalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const { settings, eligible } = latest;
    const now = hc.calculate(eligible, settings).handicap;
    const typed = $('goalInput').value.trim();
    const target = typed ? Number(typed) : NaN;
    const problem = goalProblem(target, now);
    $('goalError').textContent = problem;
    if (problem) return;
    host.close('goalOverlay');
    host.saveGoal(makeGoal(target, now, settings.goals[goalMode(settings)]));
  });
  $('goalRemove').addEventListener('click', () => {
    host.close('goalOverlay');
    host.saveGoal(null);
  });

  const { actions } = host;
  const TAPS = {
    live: actions.live,
    hit: actions.hit,
    daily: actions.daily,
    goal: openGoal,
    whatIf: () => actions.whatIf(),
    beat: () => actions.whatIf(beat?.score ? (latest.settings.useCourseRatings ? beat.score : beat.over) : undefined),
    form: () => actions.statistics(),
    low: () => actions.statistics('xHandicap'),
    drop: actions.forecast,
  };
  $('dashboard').addEventListener('click', (e) => {
    const el = e.target.closest('[data-home]');
    if (el) TAPS[el.dataset.home]();
  });

  /* -------------------------------------------------------------- render */

  /**
   * rounds: every round, oldest first; eligible: the qualifying 18-hole ones; tee: { name, par, rating, slope } played
   * last; series: the handicap after each round; before: the handicap going into each of `eligible`.
   */
  function render() {
    const d = (latest = host.data());
    const { settings, eligible, rounds, series } = d;
    const any = rounds.length > 0;
    $('homeWelcome').innerHTML = any
      ? ''
      : '<div class="panel stack welcome"><h2>Add your first round</h2><p>Your handicap appears after three qualifying rounds.</p><button type="button" class="btn primary" data-add-round-home>Add round</button></div>';
    $('homeTop').classList.toggle('no-card', !any);
    for (const id of ['kpis', 'homeStats', 'trendPanel', 'recentPanel']) $(id).hidden = !any;
    renderTools();
    if (!any) return;
    draw('kpis', cardHTML(d));
    draw('homeStats', beatHTML(d) + formHTML(d) + lowHTML(d, new Date().toLocaleDateString('en-CA')) + dropHTML(d));

    const goal = settings.goals[goalMode(settings)];
    $('handicapReadout').textContent = '';
    lineChart($('handicapChart'), series, {
      values: (r) => r.val,
      describe: (r, v) => `${dateShort(r.date)}: handicap ${fmt(v)}`,
      onPoint: (point, v) => {
        const r = rounds.find((x) => x.id === point.id);
        $('handicapReadout').textContent = `${dateShort(point.date)} · handicap ${fmt(v)}` + (r ? ` · after ${r.score}/${r.par} at ${r.course || 'unknown course'}` : '');
      },
      mark: goal ? { value: goal.target, label: 'Goal' } : null,
      ariaLabel: 'Handicap over time',
      emptyText: 'Appears after three qualifying rounds.',
    });

    const s = hc.sinceLastRound(eligible, settings);
    const badge = !s || s.value === null ? '' : s.newBest ? 'New personal best' : `${s.counted ? 'In' : 'Outside'} your best ${hc.calculate(eligible, settings).best.length || ''}`.trim();
    $('recentRounds').innerHTML = roundList([...rounds].reverse().slice(0, 5), { ...host.listContext(), badge: (r) => (r.id === s?.last.id ? badge : '') }, { notes: false });
  }

  return {
    render,
    renderTools,
    refreshDaily,
    /** The next player must not see this one's streak. */
    reset() {
      asking++;
      daily = '';
    },
  };
}
