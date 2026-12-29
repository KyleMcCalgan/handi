// The page #help/import: what a file for Import backup has to look like, and the same as one text to give to an AI
// together with the data of another golf app.
//
// Everything here describes validateBackup(), validate(), normalizeSettings() and buildImportPlan() in js/app.js,
// normalizeClub() in js/yardage.js, js/scorecard-import.js and the limits in firestore.rules. When one of those changes,
// change this too. tests/import-guide.test.js checks the examples, and tools/integration/app-check.mjs imports one.
// Nothing touches the document until initImportGuide().

import { RATING_MIN, RATING_MAX, SLOPE_MIN, SLOPE_MAX } from './courses.js?v=20261229-5';
import { LOWEST_HOLE, HIGHEST_HOLE } from './prince.js?v=20261229-5';
import { MOST_PUTTS } from './hole-stats.js?v=20261229-5';
import { MOST_LOST, MOST_LOST_ROUND } from './lost-balls.js?v=20261229-5';
import { MISSES, MAX_CLUBS, MAX_NAME, MAX_NOTES, MAX_DISTANCE, MAX_LOFT } from './yardage.js?v=20261229-5';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const EXAMPLE = {
  format: 'handi-backup',
  version: 3,
  rounds: [
    {
      id: 'import-2025-03-14-example-golf-club-1',
      date: '2025-03-14',
      course: 'Example Golf Club',
      tee: 'White',
      holes: 18,
      ratingSet: 'men',
      score: 85,
      par: 72,
      qualifying: true,
      rating: 71.2,
      slope: 128,
      notes: 'Windy back nine',
      holeScores: [1, 0, 1, 1, 1, 0, 0, 2, 0, 1, 0, 1, 2, 0, 1, 1, 0, 1],
      putts: [2, 1, 2, 2, 2, 2, 1, 3, 2, 2, 1, 2, 3, 2, 2, 2, 2, 2],
      fairways: ['centre', 'left', null, 'centre', 'right', 'centre', null, 'left', 'centre', 'centre', null, 'right', 'left', 'centre', 'centre', null, 'centre', 'right'],
      lost: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    },
    {
      id: 'import-2025-03-20-example-golf-club-1',
      date: '2025-03-20',
      course: 'Example Golf Club',
      tee: 'White',
      holes: 9,
      ratingSet: 'men',
      score: 44,
      par: 36,
      qualifying: false,
      notes: '',
      lostTotal: 2,
    },
  ],
  clubs: [{ id: 'import-7-iron', name: '7 iron', notes: '', miss: 'right', loft: 32, half: 85, threeQuarter: 115, full: 140, total: 146 }],
  settings: { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 },
};

export const CARDS_EXAMPLE = {
  format: 'handi-scorecards',
  courses: [{
    course: 'Example Golf Club',
    pars: [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 5, 4],
    strokeIndex: [7, 3, 17, 11, 1, 9, 15, 5, 13, 8, 18, 4, 12, 2, 10, 16, 14, 6],
  }],
  rounds: [{ date: '2025-03-14', course: 'Example Golf Club', scores: [5, 4, 4, 6, 5, 4, 3, 6, 5, 5, 3, 5, 7, 4, 5, 4, 5, 5] }],
};

/** JSON with each list of plain values on one line, so that 18 holes do not take 18 lines. */
export const pretty = (data) =>
  JSON.stringify(data, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, items) => `[${items.replace(/,\s+/g, ', ')}]`);

/* Each field: [name, 'yes' when it has to be there, what it is]. Plain text: the page and the text for the AI share it. */

export const TOP = [
  ['format', 'yes', 'The text "handi-backup".'],
  ['version', 'yes', 'The number 3, without quotes.'],
  ['rounds', 'yes', 'A list of rounds. It can be empty if there are clubs.'],
  ['settings', 'yes', 'How the handicap is worked out. Leaving it out does not keep the current choice: it goes back to over par and the standard count.'],
  ['clubs', '', 'A list of clubs for the yardage book.'],
];

export const ROUND = [
  ['id', 'yes', 'Text, different for every round, up to 100 letters, digits and hyphens. A round with an ID that is already in Handi replaces that round, so the same round needs the same ID each time the file is made.'],
  ['date', 'yes', 'Text, YYYY-MM-DD, such as "2025-03-14".'],
  ['course', 'yes', 'Text, 2 to 80 characters. Spell it as Handi does: a name Handi does not know adds a new course that every player sees. Capitals, spaces, accents and punctuation do not matter, but every word does.'],
  ['tee', 'yes', 'Text, up to 30 characters, such as "White", without the word "tees". Left out, it is White.'],
  ['holes', 'yes', '18 or 9. Nothing else.'],
  ['score', 'yes', 'The gross score: all strokes, without any handicap taken off. A whole number from 1 to 999.'],
  ['par', 'yes', 'The par of the holes played, so for 9 holes the par of those nine. A whole number.'],
  ['qualifying', 'yes', 'true if the round counts for the handicap, otherwise false. Left out, it does not count. Use false for 9 holes, scrambles, practice and unfinished rounds.'],
  ['ratingSet', '', '"men" or "women": which ratings the round was played on. Left out, it is the choice in Settings.'],
  ['rating', '', `The Course Rating for those tees, a number from ${RATING_MIN} to ${RATING_MAX}, such as 71.2. Only for 18 holes, and only together with slope.`],
  ['slope', '', `The Slope Rating, a whole number from ${SLOPE_MIN} to ${SLOPE_MAX}. Only together with rating.`],
  ['notes', '', 'Text, up to 500 characters.'],
  ['holeScores', '', `18 whole numbers, hole 1 first. Each is the strokes AGAINST PAR on that hole, not the strokes: birdie -1, par 0, bogey 1. From ${LOWEST_HOLE} to ${HIGHEST_HOLE}. They have to add up to score minus par exactly.`],
  ['putts', '', `18 entries, hole 1 first: a whole number from 0 to ${MOST_PUTTS}, or null for a hole that is not known. Together no more than the score.`],
  ['fairways', '', '18 entries, hole 1 first: "left", "centre" (hit) or "right", or null for a par 3 or a hole that is not known. Note the spelling of centre.'],
  ['lost', '', `Balls lost on each hole: 18 whole numbers from 0 to ${MOST_LOST}, no null.`],
  ['lostTotal', '', `Balls lost in the whole round, 0 to ${MOST_LOST_ROUND}, when the holes are not known. Use lost or lostTotal, not both.`],
];

export const CLUB = [
  ['id', 'yes', 'Text, different for every club. A club with the same ID is replaced.'],
  ['name', 'yes', `Text, up to ${MAX_NAME} characters, such as "7 iron".`],
  ['loft', '', `Club loft in degrees, a number from 0 to ${MAX_LOFT}, or null.`],
  ['half, threeQuarter, full', '', `How far it carries with a 50%, 75% and full swing. Always in metres (yards × 0.9144), above 0 and up to ${MAX_DISTANCE}, or null.`],
  ['total', '', 'Where a full swing finishes after the roll, in metres, or null.'],
  ['miss', '', `The usual miss: ${Object.keys(MISSES).map((m) => `"${m}"`).join(', ')}, or "".`],
  ['notes', '', `Text, up to ${MAX_NOTES} characters.`],
];

export const SETTINGS = [
  ['useCourseRatings', 'yes', 'true for Rating + slope, false for Over par.'],
  ['useCustomSelection', 'yes', 'false for the standard count of scores, true for your own numbers in the next two.'],
  ['customBestCount', 'yes', 'How many scores count, from 1 up to customWindowCount. Normally 8.'],
  ['customWindowCount', 'yes', 'Out of how many of the latest rounds, 1 to 20. Normally 20.'],
];

export const RULES = [
  'The file is plain JSON: double quotes, no comments, no comma after the last item, and a name that ends in .json.',
  'Numbers have no quotes. Do not write dates as 14/03/2025.',
  'Leave an optional field out when the data does not have it. Nothing may be guessed, above all ratings, slopes and hole scores.',
  'A round without a valid date, score or par stops the whole file. The message gives its place in the list.',
  'Hole scores, putts, fairways and balls lost that break a rule are left out without a message, and the round still comes in.',
  'Holes need all 18: a list with 9 or 17 entries is left out.',
];

const lines = (fields) => fields.map(([name, must, text]) => `- ${name} (${must ? 'required' : 'optional'}): ${text}`).join('\n');

/** Everything an AI needs, in one text. */
export const aiText = () => `Convert my golf data into a JSON file that I can import into the golf app Handi. My data is attached or pasted with this message. Follow this format exactly.

BEFORE YOU START
Ask me these questions if my data does not answer them, and wait for my answers:
1. Which dates are day first and which are month first, if that is not clear?
2. Do I want my handicap worked out with Rating + slope or Over par?
3. Were these rounds played on the men's or the women's ratings?
4. Are my distances in metres or yards? (Only if there are clubs.)
Then list every course name you found and ask me how Handi spells each one.

THE FILE
One JSON object with these fields:
${lines(TOP)}

EACH ROUND
${lines(ROUND)}

EACH CLUB
${lines(CLUB)}

SETTINGS
${lines(SETTINGS)}

RULES
${RULES.map((r) => `- ${r}`).join('\n')}
- If my data has the strokes on each hole, take the par of that hole away from each one to get holeScores. If you do not know the par of every hole, leave holeScores out.
- If my data has only a net score or Stableford points, do not turn it into a gross score. List the round as left out.
- If a round is not 9 or 18 holes, leave it out and list it.
- Make each id from the date, the course and a number for that day, such as "import-2025-03-14-example-golf-club-1".

EXAMPLE (made up: do not copy its values)
${pretty(EXAMPLE)}

BEFORE YOU GIVE ME THE FILE, CHECK
- It parses as JSON, and every id is different.
- For every round with holeScores: there are 18, and score minus par equals their sum.
- The number of rounds equals the number in my data, less the ones you left out.
Give me the result as a file called handi-import.json, or as one code block if you cannot make files. Do not shorten it or write "...". Outside the file, tell me how many rounds it has, and which rounds or details you left out and why.
`;

/* ------------------------------------------------------------------ the page */

const rows = (fields) =>
  `<dl class="lg-rows ig-rows">${fields.map(([name, must, text]) => `<div><dt><code>${esc(name)}</code><span class="hint">${must ? 'Required' : 'Optional'}</span></dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`;
const code = (data, label) => `<pre class="ig-code" tabindex="0" role="region" aria-label="${label}">${esc(typeof data === 'string' ? data : pretty(data))}</pre>`;
const fold = (title, body, open = false) => `<details class="fold"${open ? ' open' : ''}><summary>${title}</summary><div class="guide-content fold-body">${body}</div></details>`;

export const importGuideHTML = () => `<a class="link-btn back-link" href="#help">‹ Help</a>
  <div class="ig">
    <div class="ig-col">
      <section class="panel guide-content">
        <h2>Bring in rounds from another app</h2>
        <p>Handi reads one kind of file. An AI such as Claude or ChatGPT can make it from whatever your old app gives you: a spreadsheet, a CSV or PDF export, or screenshots.</p>
        <ol class="ig-steps">
          <li>Export your rounds from the other app, or take screenshots of them.</li>
          <li>Press <strong>Copy instructions for an AI</strong>, paste them into the AI, and add your data.</li>
          <li>Give it the course names as Handi spells them. Look them up on <a href="#courses">Courses</a>, under <strong>Find courses</strong>.</li>
          <li>Save what it makes as a file that ends in <strong>.json</strong>.</li>
          <li>If you already have rounds here, press <strong>Export backup</strong> on <a href="#account">Account</a> first, to have a copy.</li>
          <li>On <a href="#account">Account</a>, press <strong>Import backup…</strong> and choose the file. Handi says what is in it before anything is saved.</li>
        </ol>
        <div class="set-actions"><button type="button" class="btn primary" id="copyImportText">Copy instructions for an AI</button></div>
        <div class="set-msg" id="copyImportMsg" role="status"></div>
        <p>Check the number of rounds and of <strong>new courses</strong> before you press Import. A new course you did not expect is usually a name spelled differently: press Cancel and correct the file. Afterwards, compare a few rounds, because an AI can make mistakes.</p>
        <p>Your data goes to the company behind the AI you use. Take out anything you would rather not share.</p>
      </section>
      <section class="panel ig-folds">
        <h2>The exact format</h2>
        ${fold('Rules for the whole file', `<ul>${RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`)}
        ${fold('The file', rows(TOP))}
        ${fold('Each round', rows(ROUND))}
        ${fold('Each club', rows(CLUB))}
        ${fold('Settings', `${rows(SETTINGS)}<p>Importing sets these in your account, so fill in what you use now. You can change them again in <a href="#settings">Settings</a>.</p>`)}
        ${fold('Only add hole scores to rounds you have', `<p>A second kind of file adds hole scores to 18-hole rounds that are already in Handi. It makes no new rounds. Here <code>scores</code> are the real strokes, not strokes against par, and they have to add up to the score you saved. The date and course have to match, and every course needs its 18 <code>pars</code>. <code>strokeIndex</code> is optional: 1 to 18, each once.</p>${code(CARDS_EXAMPLE, 'Example of a scorecard file')}`)}
      </section>
    </div>
    <div class="ig-col">
      <section class="panel ig-folds">
        <h2>Example file</h2>
        <p class="hint">Made up, with every field that can be used. Do not import it as it is: it would add its course for everybody.</p>
        ${code(EXAMPLE, 'Example of an import file')}
        ${fold('Read the instructions for an AI', code(aiText(), 'Instructions for an AI'))}
      </section>
    </div>
  </div>`;

export function initImportGuide(root, { toast }) {
  root.innerHTML = importGuideHTML();
  const message = root.querySelector('#copyImportMsg');
  root.querySelector('#copyImportText').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(aiText());
      message.textContent = 'Copied. Paste it into the AI and add your data.';
      toast('Instructions copied');
    } catch {
      message.textContent = 'Could not copy automatically. Open “Read the instructions for an AI” on this page, select the text and copy it.';
    }
  });
}
