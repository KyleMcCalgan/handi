// The games with stats in a file of their own. Wolf, skins and matchplay are older and are in js/game-facts.js, js/game-card-stats.js(-view)
// and js/games-record.js(-view). Each file gives null while it has nothing, or an object:
//   facts(card, played)    what happened, from the holes that count: [{ i, hole, ...a hole of standing() }], see js/game-facts.js
//   card(card, facts)      the sums for one scorecard
//   cardHTML(sums, say)    the parts of it, drawn: [html]. `say` is { names, card, who(places), faces(places) }
//   record(games)          the sums over many cards. Only games of this type that count, at least one, see readGames()
//   recordHTML(sums, ui)   its part of the Games tab. `ui` is { who, esc, dateShort, cardRow, capped, board, company }
//   boards                 what the group can be put in order by, see js/stats/record-html.js
//   help                   { title, text } behind the "i" of its hero, with the key `games-<type>`

import stableford from './stableford.js?v=20270102-1';
import stroke from './stroke.js?v=20270102-1';
import nassau from './nassau.js?v=20270102-1';
import bestball from './bestball.js?v=20270102-1';
import sixes from './sixes.js?v=20270102-1';
import bingo from './bingo.js?v=20270102-1';
import scramble from './scramble.js?v=20270102-1';

export const STATS = Object.fromEntries(Object.entries({ stableford, stroke, nassau, bestball, sixes, bingo, scramble }).filter(([, x]) => x));
