// Runs the checks a change needs, two at a time, and says how long each took. See tools/integration/README.md.
//
//   npm run check                 the unit tests, and the checks for the files that differ from GitHub
//   npm run check joining tabs    the unit tests and these parts (the names are in PARTS)
//   npm run check all             every part once: before publishing
//   npm run check full            every part at phone and desktop size, with every repeat and all 10,000 golf holes. Rarely
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './bump-version.mjs';

const LANES = 2; // a third browser makes a laptop with 8 GB so slow that checks fail for no other reason
const LIMIT_MS = 6 * 60 * 1000; // a check that hangs
const browser = (part) => ({ script: 'tools/integration/offline-check.mjs', part, browser: true });

/** Each part, and what it runs. `alone`: it is about timing, so nothing else runs beside it. */
export const PARTS = {
  rules: [{ script: 'tools/course-rules-check.mjs' }],
  notify: [{ script: 'tools/integration/notify-check.mjs' }],
  data: [{ script: 'tools/integration/data-check.mjs' }],
  app: [{ script: 'tools/integration/app-check.mjs', part: 'rest' }],
  games: [{ script: 'tools/integration/app-check.mjs', part: 'games' }, browser('games')],
  joining: [browser('joining')],
  offline: [browser('offline')],
  layout: [browser('home,stats,pages')],
  friends: [browser('friends')],
  tabs: [{ ...browser('tabs'), alone: true }],
};

// The parts for a changed file: every line that matches counts.
const NEEDS = [
  [/^firestore\.rules$/, 'rules notify data joining'],
  [/^(notifier\/|tools\/integration\/notify-check)/, 'notify'],
  [/^tools\/course-rules-check/, 'rules'],
  [/^tools\/integration\/data-check/, 'data'],
  [/^tools\/integration\/(app-check|dom|loader|stub)/, 'app games'],
  [/^(css\/|index\.html$)/, 'layout games'],
  [/^(sw\.js|manifest\.webmanifest|js\/(offline|install|update)[^/]*)$/, 'offline'],
  [/^js\/(firebase|connection|auth-ui|social|game-firebase)\.js$/, 'tabs joining offline'],
  [/^js\/(course|round)[^/]*\.js$/, 'data app'],
  [/^js\/(live|format|game-image|picture-draw)[^/]*\.js$/, 'app games joining'],
  [/^js\/(join|lobby|scorecards|scorecard-image|picture-draw|player-picker|codes)[^/]*\.js$/, 'app joining'],
  [/^js\/(home|stats|hole|account|legal|help|insights|friends|lost|profile|splash)[^/]*\.js$/, 'app layout'],
  [/^js\/(playing|friends)[^/]*\.js$/, 'friends'],
  [/^js\/badge[^/]*\.js$/, 'app layout offline friends'],
  [/^js\/played[^/]*\.js$/, 'rules app joining offline'],
  [/^js\/(stats\/|scramble)/, 'app games'],
  [/^js\/app\.js$/, 'app offline'],
  [/^js\/[^/]+\.js$/, 'app'],
];

/** The parts for some changed files, in the order of PARTS. */
export function partsFor(files) {
  const wanted = new Set(files.flatMap((f) => NEEDS.filter(([re]) => re.test(f)).flatMap(([, parts]) => parts.split(' '))));
  return Object.keys(PARTS).filter((p) => wanted.has(p));
}

/** The files in a `git diff -U0` that changed in more than the version stamp, which a bump puts in every file. */
export function realChanges(diff) {
  const files = new Set();
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) file = line.trim().split(' b/').pop();
    else if (/^[-+](?!--|\+\+)/.test(line) && !/\?v=[0-9-]+['"]|^[-+]const VERSION = /.test(line)) files.add(file);
  }
  return [...files];
}

function changedFiles() {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
  return [...realChanges(git('diff', '-U0', 'origin/main')), ...git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)];
}

/* --------------------------------------------------------------- running */

const seconds = (ms) => `${Math.round(ms / 1000)} s`;
const freePorts = async (n) => {
  const servers = await Promise.all(Array.from({ length: n }, () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => done(s)); })));
  const ports = servers.map((s) => s.address().port);
  await Promise.all(servers.map((s) => new Promise((done) => s.close(done))));
  return ports;
};
const stopTree = (child) => {
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
};

/** Runs node with these arguments: { ok, out, ms }. */
const run = (args, env = {}) =>
  new Promise((done) => {
    const began = Date.now();
    let out = '';
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    const timer = setTimeout(() => { out += '\nstopped: it took too long'; stopTree(child); }, LIMIT_MS);
    for (const from of [child.stdout, child.stderr]) from.on('data', (x) => (out += x));
    child.on('close', (code) => { clearTimeout(timer); done({ ok: code === 0, out, ms: Date.now() - began }); });
  });

/** Windows goes to sleep in the middle of a long run, and every check then runs out of time. Returns what allows it again. */
function keepAwake() {
  let last = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - last > 60000) console.log('       The computer was asleep for a while, which can make a check fail. Run it again.');
    last = Date.now();
  }, 5000);
  let holder = null;
  if (process.platform === 'win32') {
    const script = "Add-Type -Namespace W -Name P -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; [void][W.P]::SetThreadExecutionState([uint32]2147483649); [void][Console]::In.ReadLine()";
    // it ends with this process, because its input closes then
    holder = spawn('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { stdio: ['pipe', 'ignore', 'ignore'] });
    holder.on('error', () => {});
    holder.stdin.on('error', () => {});
  }
  return () => { clearInterval(timer); holder?.stdin.end(); };
}

let made = 0;
/** One check against its own emulators, on ports nobody uses. */
async function check(job, logs) {
  const n = ++made;
  const [port, websocketPort, auth, hub, logging] = await freePorts(5);
  const config = join(ROOT, `firebase.check-${process.pid}-${n}.json`); // beside firestore.rules, where the emulator looks for it
  writeFileSync(config, JSON.stringify({ firestore: { rules: 'firestore.rules' }, emulators: { firestore: { port, websocketPort }, auth: { port: auth }, hub: { port: hub }, logging: { port: logging }, ui: { enabled: false } } }));
  const { PART, SCREEN, CASE, ...clean } = process.env;
  try {
    const only = job.browser ? 'firestore,auth' : 'firestore';
    const result = await run(
      ['node_modules/firebase-tools/lib/bin/firebase.js', 'emulators:exec', '--config', config, '--only', only, '--project', 'demo-handi', `node ${job.script}`],
      { PART: job.part || '', SCREEN: job.screen || '', FULL: job.full ? '1' : '' },
    );
    const log = join(logs, `${n}.txt`);
    writeFileSync(log, result.out);
    const count = result.out.match(/\d+ [^\n]*checks? passed[^\n]*/)?.[0] || 'no result';
    console.log(`${result.ok ? '  ok  ' : 'FAILED'} ${job.name.padEnd(24)} ${seconds(result.ms).padStart(6)}   ${count}`);
    if (!result.ok) console.log(`${result.out.split('\n').filter((l) => !/^\S*\[?.*(emulators|firestore|auth|hub|logging):/.test(l)).slice(-30).join('\n')}\n       everything it said: ${log}`);
    return result.ok;
  } finally {
    rmSync(config, { force: true });
  }
}

async function main() {
  const asked = process.argv.slice(2);
  const full = asked.includes('full');
  const unknown = asked.filter((x) => !PARTS[x] && x !== 'all' && x !== 'full');
  if (unknown.length) {
    console.log(`There is no part called ${unknown.join(', ')}. Choose from: ${Object.keys(PARTS).join(', ')}, all, full.`);
    return false;
  }
  const files = changedFiles();
  const parts = full || asked.includes('all') ? Object.keys(PARTS) : asked.length ? Object.keys(PARTS).filter((p) => asked.includes(p)) : partsFor(files);
  const began = Date.now();

  const golf = full || files.some((f) => f.startsWith('js/game/')); // the golf game gets every hole when it changed itself
  const unit = await run(['--test'], { FULL: golf ? '1' : '' });
  console.log(`${unit.ok ? '  ok  ' : 'FAILED'} ${'unit tests'.padEnd(24)} ${seconds(unit.ms).padStart(6)}   ${unit.out.match(/pass (\d+)/)?.[1]} passed`);
  if (!unit.ok) {
    console.log(unit.out.slice(unit.out.indexOf('failing tests')).slice(0, 4000));
    return false; // quick to run and quick to mend, so nothing slower starts
  }
  if (!parts.length) return console.log('Nothing changed that needs the other checks.'), true;
  const missing = ['firebase-tools', 'jsdom', 'playwright-core', '@firebase/rules-unit-testing'].filter((x) => !existsSync(join(ROOT, 'node_modules', x)));
  if (missing.length) return console.log(`Not installed: ${missing.join(', ')}. See tools/integration/README.md.`), false;

  const jobs = parts.flatMap((name) =>
    PARTS[name].flatMap((job) => (job.browser ? (full ? ['phone', 'desktop'] : ['phone']) : ['']).map((screen) => ({ ...job, screen, full, name: [name, job.browser ? screen : job.part === 'games' ? 'app' : ''].filter(Boolean).join(' ') }))),
  );
  const allowSleep = keepAwake();
  const logs = mkdtempSync(join(tmpdir(), 'handi-check-'));
  const waiting = jobs.filter((j) => !j.alone);
  let ok = true;
  const lane = async () => { while (waiting.length) ok = (await check(waiting.shift(), logs)) && ok; };
  await Promise.all(Array.from({ length: LANES }, lane));
  for (const job of jobs.filter((j) => j.alone)) ok = (await check(job, logs)) && ok;
  allowSleep();
  console.log(`${ok ? 'Everything passed' : 'Something failed'}, in ${seconds(Date.now() - began)}.`);
  return ok;
}

if (process.argv[1] && import.meta.filename === process.argv[1]) process.exit((await main()) ? 0 : 1);
