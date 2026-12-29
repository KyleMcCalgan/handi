// The privacy notice and the terms of use (pure; no DOM, so tests/legal.test.js covers it in Node).
//
// DRAFT, to be reviewed by a legal professional. The owner's details go in js/legal-details.js and nowhere else.
//
// Every statement about data was read from the code. When one of these changes, change the text and UPDATED too:
//   what is stored        js/firebase.js, js/course-data.js, js/game-firebase.js, js/rounds-firebase.js, js/scorecards-firebase.js
//   who can read it       firestore.rules, and what friends see in js/profile.js
//   what deleting leaves  js/delete-account.js
//   what a backup holds   currentBackup() in js/app.js
//   notifications         js/notify-firebase.js, notifier/
//   on the device         js/live-store.js, sw.js, and every use of localStorage

import { APP_NAME, OWNER, UPDATED } from './legal-details.js?v=20261229-6';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (href, text) => `<a href="${esc(href)}"${/^https:/.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
const list = (items) => `<ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const rows = (items) => `<dl class="lg-rows">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const section = (title, ...body) => `<section><h3>${title}</h3>${body.filter(Boolean).join('')}</section>`;
const p = (text) => `<p>${text}</p>`;

const UNDER_18 = 'Anybody can have an account. If you are under 18, a parent or guardian has to agree to it first.';
const contactLink = (o) => (/^[^\s@]+@[^\s@]+$/.test(o.contact) ? link(`mailto:${o.contact}`, esc(o.contact)) : esc(o.contact));

function privacy(app, o) {
  return [
    list([
      `${app} keeps what you enter so that it can work out your handicap and show it wherever you sign in.`,
      'Friends you have accepted see your handicap, every round, your badges and your Handi Golf statistics, but not your notes.',
      `While you play a live round, friends can see how you are doing. ${app} tells you before the first time, and you can turn it off.`,
      `${app} has no adverts, and no analytics or tracking tools.`,
      'You can download your rounds, and delete your account, at any time.',
    ]),
    section(
      'Who is responsible',
      o.legalName
        ? p(`${esc(o.legalName)} runs ${app} (“we”) and is the responsible party for your information under South Africa’s Protection of Personal Information Act (POPIA).`)
        : p(`“We” means whoever runs ${app}, the responsible party under South Africa’s Protection of Personal Information Act (POPIA). Their name and contact details still have to be added to this page.`),
      o.informationOfficer && p(`Information officer: ${esc(o.informationOfficer)}.`),
      o.address && p(`Address: ${esc(o.address)}.`),
      o.contact && p(`Questions and requests: ${contactLink(o)}.`),
    ),
    section(
      'What is kept',
      rows([
        ['Your account', `Your email address, and when you signed up and last signed in. If you use Google, also the name and picture address on your Google account. Passwords are handled by Google’s sign-in service; ${app} does not store them.`],
        ['Your profile', 'Your display name and friend code. The name starts as the one on your Google account, or the part of your email address before the @, until you change it.'],
        ['Your golf', 'Rounds (date, course, tees, score, notes, and any hole scores, putts, fairways and balls lost), your yardage book, starred courses, your own ratings, goals and settings.'],
        ['Badges', `With a round, a short note that the badges are worked out from: the way of working out your handicap in use, your handicap before and after the round and what the round counted as and, for a round from a scorecard, how many were on the card, how many of them have their own ${app}, for how many you kept score, which game was played, whether you won and how long the round and every three holes of it took. A copy of the part about the card, so that an older version of the app cannot lose it. The badges you picked to show beside your name, and whether you have seen the first summary. The badges themselves are worked out again on your device and are not stored, except for the copy your friends see: how often you earned each.`],
        ['Scorecards', 'The course, date, names and scores of everybody on a card you score live, up to four people, and when the card was made and each hole was first scored. This includes names you type for people who have no account. If a game is played on the card, also which game it is and, with handicap shots on, how many each player gets. A new card also keeps the handicap each player had at the start, if it is known.'],
        ['Joining before the start', `If you join a round that has not started, your name and handicap, until the round starts or the invite is cancelled. If neither happens, they are removed when the scorer next opens ${app} on that phone after that day.`],
        ['Friends', 'Friend requests, friendships, and a copy of your statistics and rounds for friends to see. While you are playing a live round and sharing is on: the course, how many holes you have played, your score against par, your last three holes and how many others play with you. Also whether sharing is on, and which scorer may send it for you.'],
        ['Notifications', `Only if you turn them on: for each device, an address from your browser’s maker that a notification can be sent to. Also which kinds you want there. When you invite a friend, start a round while showing friends that you play, add a round, finish a scorecard others joined, or send or accept a friend request, a note that they are to be told, with the account numbers, until it is sent, normally within minutes.`],
        ['Handi Golf', 'Your results, progress, statistics and game settings.'],
        ['Shared courses', 'Courses, tees, ratings and scorecards you add, with your account number, and in most cases your display name. Also whether you marked a rating right or wrong, and any note you wrote about it.'],
      ]),
      p('Only the email address is required. You choose what else to enter, but without rounds there is no handicap to show.'),
    ),
    section('What it is used for', p(`To provide the parts of ${app} you use: signing in, your handicap and statistics, sharing with friends, scorecards, the course library and Handi Golf. ${app} does not send it to advertisers or anybody else beyond the services named below.`)),
    section(
      'Who can see it',
      rows([
        ['Only you', 'Your settings, notes, putts, fairways, balls lost, hole scores, how long each round took, yardage book, starred courses and own ratings. Hole scores, putts, fairways, balls lost and times on a live scorecard are also seen by the people on that card.'],
        ['Friends you accepted', `Your name, handicap and Handi Golf statistics, and every round with its date, course, tees, score, rating and differential, whether it counts, and your handicap after it. A rating you kept for yourself is left out. Your badges with how often you earned each one, the joke ones too, and the up to three you picked. They do not see which round a badge came from. Hole scores stay private, but badges tell a little about them. They also see your result in the Daily game. While you are playing: the course, holes played, your score against par, your last three holes, when it was updated, and how many people you are with. They can get a notification when you start. If somebody you are with is also their friend and shares it too, ${app} shows them that you play together. Nobody else is named. If another person scores for you, that person’s phone sends it.`],
        ['Everybody signed in', 'Your display name, which can be searched. What you added to the shared courses. The number of players on each Daily score, without names.'],
        ['People on a scorecard', 'Everybody who joins a card sees all of it. Somebody signed in who has its code or link can first see the course, the date, who is scoring and the players’ names, and can then join. The scorer sees who joined, and can change or turn off the code. In a game with handicap shots, everybody on the card sees how many each player gets. Everybody on the card also sees the handicap each player had at the start: your friends’ apps share theirs with the scorer, somebody who joins before the start brings their own, and the scorer can enter or change it. This includes people who are not your friends. Nobody’s notes are on the card. Before the start, whoever has the code sees the course, the date and the players’ names; only the scorer sees the handicaps.'],
        ['Players in a nine-hole round', 'In Handi Golf rounds you are invited to, the other players see your name and finished scorecard.'],
        ['Us', `Whoever runs ${app} can open its database to keep it working, answer a request or fix a problem.`],
      ]),
    ),
    section(
      'Where it is kept',
      rows([
        ['Google', `Accounts and data are kept in Google’s Firebase service${o.dataLocation ? `. The database is ${esc(o.dataLocation)}` : ''}. Google can also handle your information outside South Africa, for example when you sign in. See ${link('https://firebase.google.com/support/privacy', 'privacy and security in Firebase')}.`],
        ['GitHub', `The app’s own files come from GitHub Pages. Your golf data does not go there. See ${link('https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement', 'GitHub’s privacy statement')}.`],
        ['Cloudflare', `A small program at Cloudflare reads such a note and sends it as a notification to the friends or players it is for, through Google and the maker of your browser or phone, such as Apple. It says who it is about, and for a round the course and your score. ${app} keeps nothing there. See ${link('https://www.cloudflare.com/privacypolicy/', 'Cloudflare’s privacy policy')}.`],
        ['Your device', `A copy of your data stays in your browser so that ${app} opens without signal. <strong>Signing out does not remove it.</strong> On a device you share, sign out and then clear this site’s data in the browser’s settings.`],
      ]),
      p(`Like any website, Google, GitHub and, when something you do is sent to friends as a notification, Cloudflare receive your internet address and browser type when your device connects to them. ${app} sets no cookies of its own; Google’s sign-in window may set some of Google’s.`),
      p('The connection is encrypted, and the database checks who is asking before it answers. No system is completely safe, so use a password you do not use anywhere else.'),
    ),
    section(
      'How long it is kept',
      p('Until you delete it. Deleting a round or a scorecard removes it from the database. Removing a friend stops them seeing your statistics and rounds.'),
      p('A device’s address for notifications is deleted when you turn them off or sign out there, or when it no longer works.'),
      p('What friends see while you play is deleted when the round is finished or discarded. If that does not happen, friends can no longer see it three hours after the last update, and the next round replaces it.'),
      p('<strong>Deleting your account</strong> removes your sign-in, profile, rounds, yardage book, settings, own ratings, starred courses, addresses for notifications, rating checks, friendships, what friends could see, also while you play, scorecards you scored, and your Handi Golf results and statistics. These stay, without your name or account number:'),
      list([
        'Courses, tees, ratings and scorecards you added to the shared library, because other players’ rounds use them.',
        'Your scores, and any handicap shots but not your handicap, on other people’s scorecards you were on with your account.',
        'Nine-hole rounds you set up for others, without the title you gave them.',
      ]),
      p('These are not changed:'),
      list([
        'A name somebody typed on a scorecard you were not on with your account. Nothing links it to you, so ask the person who scored it, or us.',
        'The copy on your own devices, until you clear it there.',
        `If you scored a round for somebody shortly before, a private note on their account with your account number, until they open ${app} again, at the latest the first time after 12 hours.`,
      ]),
    ),
    section(
      'Your rights',
      list([
        `<strong>See it and take a copy.</strong> Most of it is on screen in ${app}. Account → Export backup downloads your rounds, yardage book, own ratings and settings. Scorecards, starred courses, friends and Handi Golf are not in that file.`,
        '<strong>Correct it.</strong> Change your name on the Account page, and edit or delete rounds, clubs and scorecards where they are shown.',
        '<strong>Delete it.</strong> Account → Delete account.',
        '<strong>Stop sharing, or object.</strong> Remove a friend on the Friends page, or turn off showing when you play there. The rest of your statistics cannot be shared only in part with somebody who is your friend.',
        `<strong>Ask us</strong> for anything the app does not let you do yourself, including anything that stays after an account is deleted${o.contact ? `: ${contactLink(o)}` : ''}.`,
        `<strong>Complain</strong> to South Africa’s ${link('https://inforegulator.org.za/', 'Information Regulator')}.`,
      ]),
      p('If the privacy law of another country applies to you, such as the GDPR, you may have similar rights under it.'),
    ),
    section(
      'If your name is on somebody else’s scorecard',
      p('The person who scored it can correct the scores or delete the card, but cannot change a name on it yet. If you joined it with an account, you can also take yourself off it, but your name and scores stay on the card.'),
    ),
    section('Age', p(o.minimumAge > 0 ? `You must be at least ${Number(o.minimumAge)} to have an account.` : UNDER_18)),
    section('Changes', p('If this notice changes, the date at the top changes with it.')),
  ];
}

function terms(app, o) {
  return [
    p(`These terms are between you and ${o.legalName ? `${esc(o.legalName)}, who runs ${app}` : `whoever runs ${app}`} (“we”).`),
    section(
      'Your handicap is an estimate',
      p(`${app} works out a personal estimate from the scores you enter. It is <strong>not an official Handicap Index</strong>, and does not come from a golf association or club. Do not give it as an official handicap where one is required.`),
    ),
    section(
      'Check what matters',
      p(`Ratings, slopes and pars are often entered by other players and can be wrong or out of date. Distances, wind and height in What do I hit? are rules of thumb. Go by the course’s own scorecard, its rules and what you see in front of you.`),
    ),
    section(
      'Your account',
      list([
        'Use an email address that is yours, and keep your password to yourself.',
        o.minimumAge > 0 ? `You must be at least ${Number(o.minimumAge)}.` : UNDER_18,
        'You can delete your account at any time on the Account page.',
      ]),
    ),
    section(
      'What you add',
      list([
        'Your rounds, notes and yardage book are yours.',
        'Courses, tees, ratings and scorecards you add are shared with every player, who can use them in their own rounds. They stay, without your name, when you delete your account.',
        'Only add course details you believe are right, from a source you may use.',
        'Tell people before you put their names on a scorecard or share its code.',
        'Do not use offensive names, or put other people’s private details in names, titles or notes others can see.',
      ]),
    ),
    section(
      'Fair use',
      p(`Do not try to open other people’s data, get around ${app}’s limits, copy its data in bulk, or do anything that stops it working for others.`),
      p('We may remove shared content or an account that breaks these terms.'),
    ),
    section(
      'No guarantee',
      p(`${app} is provided as it is. It can have mistakes, be unavailable, change or stop, so export a backup from the Account page now and then. Nothing here takes away rights the law gives you.`),
    ),
    section('Privacy', p(`The ${link('#privacy', 'privacy notice')} says what is kept and who can see it.`)),
    o.governingLaw && section('Law', p(`The law of ${esc(o.governingLaw)} applies to these terms.`)),
    section('Changes', p(`If these terms change, the date at the top changes with them.${o.contact ? ` Questions: ${contactLink(o)}.` : ''}`)),
  ];
}

export const LEGAL_PAGES = { privacy: 'Privacy notice', terms: 'Terms of use' };

/** One legal page with the switch between the two. `owner` and `app` are only passed by the tests. */
export function legalHTML(page, { owner = OWNER, app = APP_NAME } = {}) {
  const name = LEGAL_PAGES[page] ? page : 'privacy';
  const tabs = Object.entries(LEGAL_PAGES)
    .map(([key, title]) => `<a href="#${key}"${key === name ? ' class="active" aria-current="page"' : ''}>${title}</a>`)
    .join('');
  const body = (name === 'terms' ? terms : privacy)(esc(app), owner).filter(Boolean).join('');
  return `<nav class="tabbar lg-tabs" aria-label="Privacy and terms">${tabs}</nav>
    <article class="panel lg-text"><h2>${LEGAL_PAGES[name]}</h2><p class="hint">Last updated ${esc(UPDATED)}</p>${body}</article>`;
}
