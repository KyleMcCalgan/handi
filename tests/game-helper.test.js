// The help for a game on the hole screen (js/game-helper.js and js/game-helper-view.js). The expected texts are section 10 of
// docs/game-helpers-plan.md; the numbers in them are also checked against the engine (js/formats.js) on random cards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { GUIDE } from '../js/games-guide.js';
import { gameHelp, lastResult, cardBefore, teeOrder, scoreWords } from '../js/game-helper.js';
import { helpHTML, lastHoleHTML, spoken, helpOpen, setHelpOpen } from '../js/game-helper-view.js';

/* ------------------------------------------------------ the texts, word for word */

const said = (part, k) => (k[part] ? `${part.toUpperCase()}: ${k[part].main}${k[part].lines.map((x) => `\n   ${x}`).join('')}` : '');
/** One hole as section 10 prints it: tee, a Stableford table, then what is under the scores. */
function printed(title, card, i, tables = true) {
  const help = gameHelp(card, i);
  const table = tables && help.tee.table ? `\n   ${JSON.stringify(help.tee.table.map((r) => r.strokes))}` : '';
  return [`--- ${title} hole ${card.first + i}`, said('tee', help) + table, said('now', help), said('result', help)].filter(Boolean);
}
/** The blocks of a printed text, without the trailing newlines. */
const blocks = (text) => text.trim().split(/\n(?=--- |TEE:|NOW|RESULT:)/);

const EXAMPLES = `
--- match/0 hole 12
TEE: Ann can go 2 up here.
   Ben can get level.
   Ann tees off first.
   Hole 11: Halved.
RESULT: Ann wins the hole
   Ann 2 beats Ben 3.
--- match/0 hole 16
TEE: Ann can win the match here.
   Winning the hole is enough. Ben can get back to 1 down.
   Ann tees off first.
   Hole 15: Ann wins the hole.
RESULT: Ann wins the hole
   Ann 2 beats Ben 3.
NOW hole 12: Ben still to score | 1 wins the hole, 2 halves it, 3 or more loses it.
--- match/1 hole 1
TEE: Win this hole to go 1 up.
   Nobody gets a shot here.
RESULT: Ann wins the hole
   Ann 4 beats Ben 5.
--- match/1 hole 2
TEE: Ann can go 2 up here.
   Ben can get level.
   Shots here: Ben 1. Ann tees off first.
   Hole 1: Ann wins the hole.
RESULT: Ben wins the hole
   Ben net 3 (4 with a shot) beats Ann 4.
--- match/1 hole 3
TEE: Win this hole to go 1 up.
   Nobody gets a shot here. Ben tees off first.
   Hole 2: Ben wins the hole.
RESULT: Ann wins the hole
   Ann 3 beats Ben 4.
NOW hole 2: Ben still to score, with a shot | 4 or better wins the hole, 5 halves it, 6 or more loses it.
--- stableford/0 hole 1
TEE: For 2 points: Ann 4, Ben 4.
   [[3,4,5,6],[3,4,5,6]]
RESULT: Ann 2 points, Ben 1
   Ann 4 is par: 2 points.
   Ben 5 is 1 over par: 1 point.
--- stableford/0 hole 2
TEE: For 2 points: Ann 4, Ben 4.
   Tee order: Ann, Ben.
   Hole 1: Ann 2 points, Ben 1.
   [[3,4,5,6],[3,4,5,6]]
RESULT: Ann 3 points, Ben 0
   Ann 3 is 1 under par: 3 points.
   Ben 6 is 2 over par: 0 points.
--- stableford/0 hole 3
TEE: For 2 points: Ann 3, Ben 3.
   Tee order: Ann, Ben.
   Hole 2: Ann 3 points, Ben 0.
   [[2,3,4,5],[2,3,4,5]]
RESULT: Ben 3 points, Ann 2
   Ann 3 is par: 2 points.
   Ben 2 is 1 under par: 3 points.
--- stableford/1 hole 1
TEE: For 2 points: Ann 5, Ben 5.
   [[4,5,6,7],[4,5,6,7]]
RESULT: Ann 2 points, Ben 2
   Ann net 4 (5 with a shot) is par: 2 points.
   Ben net 4 (5 with a shot) is par: 2 points.
--- stableford/1 hole 2
TEE: For 2 points: Ann 5, Ben 5.
   Hole 1: Ann 2 points, Ben 2.
   [[4,5,6,7],[4,5,6,7]]
RESULT: Ann 2 points, Ben 2
   Ann net 4 (5 with a shot) is par: 2 points.
   Ben net 4 (5 with a shot) is par: 2 points.
--- stableford/1 hole 3
TEE: For 2 points: Ann 3, Ben 3.
   Hole 2: Ann 2 points, Ben 2.
   [[2,3,4,5],[2,3,4,5]]
RESULT: Ann 2 points, Ben 1
   Ann 3 is par: 2 points.
   Ben 4 is 1 over par: 1 point.
--- skins/0 hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
RESULT: Tied, so the next hole is worth 2 skins
   Ann 4 and Ben 4 share the best score.
--- skins/0 hole 2
TEE: 2 skins on this hole: this one and 1 carried.
   Win it alone to take them all; a tie makes the next hole worth 3.
   Hole 1: Tied, so the next hole is worth 2 skins.
RESULT: Tied, so the next hole is worth 3 skins
   Ben 4 and Cat 4 share the best score.
--- skins/0 hole 3
TEE: 3 skins on this hole: this one and 2 carried.
   Win it alone to take them all; a tie makes the next hole worth 4.
   Tee order: Ben, Cat, Ann.
   Hole 2: Tied, so the next hole is worth 3 skins.
RESULT: Ann takes 3 skins
   Ann 2 beats Ben 3 and Cat 3.
   1 for this hole and 2 carried.
NOW hole 2: Cat still to score | 3 or better takes 2 skins, 4 ties and carries, 5 or more leaves them to Ben.
--- skins/1 hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
RESULT: Ann takes 1 skin
   Ann 3 beats Ben 4 and Cat 5.
--- skins/1 hole 2
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann takes 1 skin.
RESULT: Tied, so the next hole is worth 2 skins
   Ann 4 and Ben 4 share the best score.
--- skins/1 hole 3
TEE: 2 skins on this hole: this one and 1 carried.
   Win it alone to take them all; a tie makes the next hole worth 3.
   Tee order: Ann, Ben, Cat.
   Hole 2: Tied, so the next hole is worth 2 skins.
RESULT: Ben takes 2 skins
   Ben 3 beats Ann 4 and Cat 4.
   1 for this hole and 1 carried.
NOW hole 2: Cat still to score | 3 or better takes 1 skin, 4 or more ties and carries.
--- stroke/0 hole 1
TEE: 9 holes left and all level.
   Shots still to come, with this hole: Ann 5, Ben 8, Cat 2.
   Shots here: Ann 1, Ben 1.
RESULT: Nobody gains a stroke
   Ann net 4 (5 with a shot), Ben net 4 (5 with a shot), Cat 4.
--- stroke/0 hole 2
TEE: 8 holes left and all level.
   Shots still to come, with this hole: Ann 4, Ben 7, Cat 2.
   Shots here: Ann 1, Ben 1, Cat 1. Cat tees off first.
   Hole 1: Nobody gains a stroke.
RESULT: Ann and Cat have the best score
   Ann net 4 (5 with a shot), Ben net 5 (6 with a shot), Cat net 4 (5 with a shot).
   Gained: 1 on Ben.
--- stroke/0 hole 3
TEE: 7 holes left: Ben has 1 stroke to make up.
   Shots still to come, with this hole: Ann 3, Ben 6, Cat 1.
   Nobody gets a shot here. Tee order: Cat, Ann, Ben.
   Hole 2: Ann and Cat have the best score.
RESULT: Ann and Cat have the best score
   Ann 3, Ben 4, Cat 3.
   Gained: 1 on Ben.
--- nassau/0 hole 2
TEE: Front nine: Win this hole to go 1 up.
   All 18: Win this hole to go 1 up.
   Hole 1: Halved.
RESULT: Ann wins the hole
   Ann 3 beats Ben 4.
   Front nine: Ann 1 up. All 18: Ann 1 up.
--- nassau/0 hole 15
TEE: Back nine: Ben can go 2 up here.
   Ann can get level.
   All 18: Win this hole to go 1 up.
   Ben tees off first.
   Hole 14: Halved.
RESULT: Ben wins the hole
   Ben 3 beats Ann 4.
   Back nine: Ben 2 up. All 18: Ben 1 up.
NOW hole 2: Ben still to score | 2 wins the hole, 3 halves it, 4 or more loses it.
--- bestball/0 hole 1
TEE: 18 holes left and all level.
   Only the better score of each side counts.
RESULT: Ann and Ben gain 1 stroke
   Ann 4 counts, Cat 5 and Dan 5 count.
--- bestball/0 hole 2
TEE: 17 holes left: Cat and Dan have 1 stroke to make up.
   Scores that counted so far: Ann 1, Ben 0; Cat 1, Dan 1.
   Ann tees off first.
   Hole 1: Ann and Ben gain 1 stroke.
RESULT: Nobody gains a stroke
   Ben 4 counts, Cat 4 counts.
--- bestball/0 hole 3
TEE: 16 holes left: Cat and Dan have 1 stroke to make up.
   Scores that counted so far: Ann 1, Ben 1; Cat 2, Dan 1.
   Tee order: Cat, Ben, Ann, Dan.
   Hole 2: Nobody gains a stroke.
RESULT: Cat and Dan gain 1 stroke
   Ann 4 and Ben 4 count, Cat 3 counts.
NOW hole 2: Only the better score counts | Cat 4 is in, so Dan counts with 3 or better.
--- sixes/0 hole 3
TEE: Ann and Ben against Cat and Dan.
   Win this hole to go 1 up.
   Hole 2: Halved.
RESULT: Ann and Ben win the hole
   Ann 2 beats Cat 3 and Dan 3.
   This six: Ann and Ben 1 up, 3 to play.
--- sixes/0 hole 14
TEE: Ann and Dan against Ben and Cat.
   Win this hole to go 1 up.
   Hole 13: Halved.
RESULT: Ben and Cat win the hole
   Cat 3 beats Ann 4 and Dan 4.
   This six: Ben and Cat 1 up, 4 to play.
NOW hole 3: Dan still to score | 1 wins the hole, 2 halves it, 3 or more loses it.
--- highlow/0 hole 1
TEE: 18 holes left and all level.
   1 point for the best score, 1 for the lower of the worst scores.
RESULT: Ann and Ben take both points
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Ben 5 beats Dan 6.
--- highlow/0 hole 2
TEE: 17 holes left: Cat and Dan have 2 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Ann tees off first.
   Hole 1: Ann and Ben take both points.
RESULT: 1 point each
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Dan 5 beats Ben 7.
--- highlow/0 hole 3
TEE: 16 holes left: Cat and Dan have 2 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Tee order: Ann, Cat, Dan, Ben.
   Hole 2: 1 point each.
RESULT: Cat and Dan take both points
   Best scores: Cat 3 beats Ann 4.
   Worst scores: Dan 4 beats Ben 5.
NOW hole 2: Dan still to score | 3 or better wins it 2–0, 4 wins it 1–0, 5 or 6 shares it 1–1, 7 loses it 0–1.
--- vegas/0 hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
RESULT: Ann and Ben win 12 points
   45 against 57, a difference of 12.
   Ann 4, Ben 5, Cat 5, Dan 7.
--- vegas/0 hole 2
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Ann tees off first.
   Hole 1: Ann and Ben win 12 points.
RESULT: Cat and Dan win 11 points
   35 against 46, a difference of 11.
   Ann 6, Ben 4, Cat 3, Dan 5.
--- vegas/0 hole 3
TEE: Two pars make 33 here.
   One birdie makes it 23, one bogey 34, two bogeys 44.
   Tee order: Cat, Ben, Dan, Ann.
   Hole 2: Cat and Dan win 11 points.
RESULT: Same number, no points
   Both sides make 34.
   Ann 3, Ben 4, Cat 4, Dan 3.
NOW hole 2: Dan still to score | 3 wins 13, 4 wins 12, 5 wins 11, 6 wins 10.
--- vegas/1 hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
RESULT: Cat and Dan win 48 points
   56 against 104, a difference of 48.
   Ann 4, Ben 10, Cat 5, Dan 6.
--- vegas/1 hole 2
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Tee order: Ann, Cat, Dan, Ben.
   Hole 1: Cat and Dan win 48 points.
RESULT: Ann and Ben win 69 points
   45 against 114, a difference of 69.
   Ann 4, Ben 5, Cat 4, Dan 11.
NOW hole 2: Dan still to score | 3 wins 11, 4 wins 1, 5 gives nobody points, 6 loses 1.
--- wolf/0 hole 1
TEE: Tee order: Ben, Cat, Dan, Ann.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
RESULT: Ann and Cat win, 2 points each
   Ann 4 beats Ben 5 and Dan 5.
--- wolf/0 hole 2
TEE: Tee order: Cat, Dan, Ann, Ben.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Cat, on hole 3.
   Hole 1: Ann and Cat win, 2 points each.
RESULT: Ann and Cat beat the wolf, 3 points each
   Ann 4 beats Ben 5 and Dan 5.
--- wolf/0 hole 3
TEE: Tee order: Dan, Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Dan, on hole 4.
   Hole 2: Ann and Cat beat the wolf, 3 points each.
RESULT: Tied, no points
   Ann 3 for the wolf’s side, Ben 3 for the others.
NOW hole 2: Dan still to score | 3 or better wins 2, 4 ties, 5 or more loses.
--- wolf/1 hole 1
TEE: Tee order: Ben, Cat, Dan, Ann.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
RESULT: Ann beats all three alone, 4 points
   Ann 3 beats Ben 4 and Dan 4.
--- wolf/1 hole 2
TEE: Tee order: Cat, Dan, Ann, Ben.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Cat, on hole 3.
   Hole 1: Ann beats all three alone, 4 points.
RESULT: Ben loses alone, 1 point each to the others
   Cat 4 beats Ben 5.
--- wolf/1 hole 3
TEE: Tee order: Dan, Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Dan, on hole 4.
   Hole 2: Ben loses alone, 1 point each to the others.
RESULT: Tied, no points
   Cat 3 for the wolf’s side, Ann 3 for the others.
--- wolf/2 hole 1
TEE: Tee order: Ann, Ben, Cat, Dan.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
RESULT: Ann beats all three blind, 8 points
   Ann 3 beats Ben 4 and Dan 4.
--- wolf/2 hole 2
TEE: Tee order: Ben, Cat, Dan, Ann.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Cat, on hole 3.
   Hole 1: Ann beats all three blind, 8 points.
RESULT: Ben loses blind, 2 points each to the others
   Cat 4 beats Ben 5.
--- nines/0 hole 1
TEE: 18 holes left and all level.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
RESULT: Ann 5 points, Ben 3, Cat 1
   Ann 4, Ben 5, Cat 6.
   All different: 5, 3 and 1.
--- nines/0 hole 2
TEE: 17 holes left: Ben has 2 points to make up, Cat 4.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann 5 points, Ben 3, Cat 1.
RESULT: Ann 4 points, Ben 4, Cat 1
   Ann 4, Ben 4, Cat 5.
   Ann and Ben tie for best and share 5 and 3: 4 each.
--- nines/0 hole 3
TEE: 16 holes left: Ben has 2 points to make up, Cat 7.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Tee order: Ann, Ben, Cat.
   Hole 2: Ann 4 points, Ben 4, Cat 1.
RESULT: Ann 5 points, Ben 2, Cat 2
   Ann 3, Ben 4, Cat 4.
   Ben and Cat tie for last and share 3 and 1: 2 each.
NOW hole 2: Cat still to score | 3 or better gets 5, 4 gets 3, 5 or more gets 1.
--- nines/1 hole 1
TEE: 18 holes left and all level.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Nobody gets a shot here.
RESULT: Ann 4 points, Ben 4, Cat 1
   Ann 4, Ben 4, Cat 5.
   Ann and Ben tie for best and share 5 and 3: 4 each.
--- nines/1 hole 2
TEE: 17 holes left: Cat has 3 points to make up.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Shots here: Ben 1, Cat 1.
   Hole 1: Ann 4 points, Ben 4, Cat 1.
RESULT: Ann 3 points, Ben 3, Cat 3
   Ann 4, Ben net 4 (5 with a shot), Cat net 4 (5 with a shot).
   All three tie, so everybody gets 3.
--- nines/1 hole 3
TEE: 16 holes left: Cat has 3 points to make up.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Nobody gets a shot here. Tee order: Ann, Ben, Cat.
   Hole 2: Ann 3 points, Ben 3, Cat 3.
RESULT: Ann 5 points, Ben 3, Cat 1
   Ann 3, Ben 4, Cat 5.
   All different: 5, 3 and 1.
NOW hole 2: Cat still to score, with a shot | 4 or better gets 5, 5 gets 3, 6 or more gets 1.
--- bingo/0 hole 1
TEE: 18 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
RESULT: Ann 2 points, Ben 1, Cat 0
   First on the green: Ann. Nearest the pin: Ben. First in the hole: Ann.
--- bingo/0 hole 2
TEE: 17 holes left: Ben has 1 point to make up, Cat 2.
   Furthest from the hole plays first, to keep the three points fair.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann 2 points, Ben 1, Cat 0.
RESULT: Cat 2 points, Ben 1, Ann 0
   First on the green: Cat. Nearest the pin: Ben. First in the hole: Cat.
--- bingo/0 hole 3
TEE: 16 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
   Tee order: Ben, Cat, Ann.
   Hole 2: Cat 2 points, Ben 1, Ann 0.
RESULT: Ben 3 points, Ann 0, Cat 0
   First on the green: Ben. Nearest the pin: Ben. First in the hole: Ben.
--- rabbit/0 hole 2
TEE: Nobody has the rabbit. It pays in 8 holes.
   Win a hole alone to catch it.
   Hole 1: Nobody catches the rabbit.
RESULT: Cat takes the rabbit
   Cat 3 is the best score, and nobody shares it.
--- rabbit/0 hole 18
TEE: Ann has the rabbit. It pays after this hole.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben, Cat.
   Hole 17: Ann keeps the rabbit.
RESULT: Cat takes the rabbit from Ann
   Cat 4 is the best score, and nobody shares it.
   That is a point for Cat.
NOW hole 2: Cat still to score | 3 or better takes the rabbit, 4 or more catches nothing.
--- par/0 hole 1
TEE: 4 beats par here.
   One stroke more halves the hole. Any more than that loses it.
RESULT: Ann +1, Ben 0
   Ann net 3 (4 with a shot) is 1 under par: +1.
   Ben net 4 (5 with a shot) is par: 0.
--- par/0 hole 2
TEE: 4 beats par here.
   One stroke more halves the hole. Any more than that loses it.
   Tee order: Ann, Ben.
   Hole 1: Ann +1, Ben 0.
RESULT: Ann +1, Ben 0
   Ann net 3 (4 with a shot) is 1 under par: +1.
   Ben net 4 (5 with a shot) is par: 0.
--- par/0 hole 3
TEE: 2 beats par here.
   One stroke more halves the hole. Any more than that loses it.
   Tee order: Ann, Ben.
   Hole 2: Ann +1, Ben 0.
RESULT: Ann 0, Ben −1
   Ann 3 is par: 0.
   Ben 4 is 1 over par: −1.
`;

const EDGES = `
--- dormie 2 | hole 17
TEE: Ann cannot lose: 2 up with 2 to play (dormie).
   A half here wins the match. Ben must win every hole left to halve it.
   Ann tees off first.
   Hole 16: Halved.
--- dormie 1 | hole 18
TEE: Ann cannot lose: 1 up with 1 to play (dormie).
   A half here wins the match. Ben must win this hole to halve it.
   Ann tees off first.
   Hole 17: Halved.
--- last AS | hole 18
TEE: All square with 1 to play.
   Whoever wins this hole wins the match. A half halves it.
   Hole 17: Halved.
--- decided | hole 17
TEE: Ann won 3 & 2.
   The holes left do not change the match.
   Hole 16: Halved.
--- won on hole | hole 16
TEE: Ann cannot lose: 3 up with 3 to play (dormie).
   A half here wins the match. Ben must win every hole left to halve it.
   Ann tees off first.
   Hole 15: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
--- pairs start shots | hole 4
TEE: The game goes on once hole 1 is complete.
   Shots here: Ann 1, Ben 2, Cat 3.
--- pairs tie low | hole 1
TEE: Win this hole to go 1 up.
   Ann and Ben against Cat and Dan.
RESULT: Ann and Ben win the hole
   Ann 4 and Ben 4 beat Cat 5.
--- missing index | hole 1
TEE: Win this hole to go 1 up.
RESULT: Enter the stroke index to see what this hole counts
--- skipped | hole 3
TEE: The game goes on once hole 2 is complete.
RESULT: This hole counts once hole 2 is complete
--- skipped, after next | hole 4
TEE: The game goes on once hole 2 is complete.
   Ben tees off first.
RESULT: This hole counts once hole 2 is complete
--- gives back | hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
   Shots here: Cat 1.
RESULT: Cat takes 1 skin
   Cat net 3 (4 with a shot) beats Ann 4 and Ben 4.
--- skins last tie | hole 9
TEE: 9 skins on this hole: this one and 8 carried.
   Win it alone to take them all; a tie leaves them with nobody.
   Hole 8: Tied, so the next hole is worth 9 skins.
RESULT: 9 skins left over
   Ann 4 and Ben 4 share the best score.
--- course neg | hole 1
TEE: For 2 points: Ann 3, Ben 4, Cat 7.
RESULT: Cat 4 points, Ben 1, Ann 0
   Ann net 6 (5, giving back a shot) is 2 over par: 0 points.
   Ben 5 is 1 over par: 1 point.
   Cat net 2 (5 with 3 shots) is 2 under par: 4 points.
--- stab pairs | hole 1
TEE: For 2 points: Ann 4, Ben 4, Cat 4, Dan 4.
NOW: Only the better score counts
   Ann 5 is in, so Ben counts with 4 or better.
   Cat 4 is in, so Dan counts with 3 or better.
--- stab pairs done | hole 1
TEE: For 2 points: Ann 4, Ben 4, Cat 4, Dan 4.
RESULT: Ann and Ben 3 points, Cat and Dan 2
   Ann 5 is 1 over par: 1 point.
   Ben 3 is 1 under par: 3 points.
   Cat 4 is par: 2 points.
   Dan 7 is 3 over par: 0 points.
--- stab no par | hole 1
TEE: Enter the par to see what each player needs.
RESULT: Enter the par to see what this hole counts
--- stab one player | hole 1
TEE: For 2 points: Ann 4.
RESULT: Ann 1 point
   Ann 5 is 1 over par: 1 point.
--- stroke last | hole 18
TEE: 1 hole left: Cat has 1 stroke to make up, Ann 2.
   Cat must beat Ben by 1 here to tie, or by 2 to win.
   Tee order: Ben, Cat, Ann.
   Hole 17: Nobody gains a stroke.
--- stroke level3 | hole 3
TEE: 16 holes left: Cat has 3 strokes to make up.
   Tee order: Ben, Ann, Cat.
   Hole 2: Ben has the best score.
--- bestball last | hole 18
TEE: 1 hole left: Cat and Dan have 1 stroke to make up.
   Cat and Dan must beat Ann and Ben by 1 here to tie, or by 2 to win.
   Scores that counted so far: Ann 17, Ben 16; Cat 17, Dan 17.
   Ann tees off first.
   Hole 17: Nobody gains a stroke.
NOW: Only the better score counts
   Cat 4 is in, so Dan counts with 3 or better.
--- bestball mate cannot | hole 1
TEE: 18 holes left and all level.
   Only the better score of each side counts.
NOW: Only the better score counts
   Ann 1 is in, so Ben cannot improve it.
--- nassau 9 | hole 9
TEE: Front nine: Ann cannot lose: 1 up with 1 to play (dormie).
   A half here wins the front nine. Ben must win this hole to halve it.
   All 18: Ann can go 2 up here.
   Ann tees off first.
   Hole 8: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Front nine: Ann won 1 up. All 18: Ann 1 up.
--- nassau 10 | hole 10
TEE: Back nine: Win this hole to go 1 up.
   All 18: Ann can go 2 up here.
   Ann tees off first.
   Hole 9: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Back nine: All square. All 18: Ann 1 up.
--- nassau front over | hole 8
TEE: All 18: Ann can go 6 up here.
   Ben can get back to 4 down.
   This hole counts for all 18 only: the front nine is decided.
   Ann tees off first.
   Hole 7: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Front nine: Ann won 5 & 4. All 18: Ann 5 up.
--- sixes 6 | hole 6
TEE: Ann and Ben against Cat and Dan.
   Ann and Ben cannot lose: 1 up with 1 to play (dormie). A half here wins this six. Cat and Dan must win this hole to halve it.
   From hole 7: Ann and Cat against Ben and Dan.
   Ann and Ben tee off first.
   Hole 5: Halved.
RESULT: Halved
   Ann 4 and Ben 4 against Cat 4 and Dan 4.
   Ann and Ben won 1 up: 1 point each.
--- sixes 7 | hole 7
TEE: New partners: Ann and Cat against Ben and Dan.
   Win this hole to go 1 up.
   Hole 6: Halved.
--- sixes decided | hole 5
TEE: Ann and Ben against Cat and Dan.
   This six is decided: Ann and Ben won 4 & 2. Holes up to 6 do not count.
   From hole 7: Ann and Cat against Ben and Dan.
   Hole 4: Ann and Ben win the hole.
--- highlow end | hole 7
TEE: 3 holes left: Cat and Dan have 8 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Cat and Dan cannot catch up any more: a hole makes up at most 2.
   Hole 6: No points.
RESULT: No points
   Best scores: Ann 4 ties Cat 4, no point.
   Worst scores: Ben 4 ties Dan 4, no point.
--- highlow | hole 1
TEE: 18 holes left and all level.
   1 point for the best score, 1 for the lower of the worst scores.
RESULT: Ann and Ben take 1 point
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Ben 5 ties Dan 5, no point.
--- vegas last | hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Shots here: Ben 1, Cat 2.
NOW: Dan still to score
   3 wins 11, 4 wins 10, 5 wins 9, 6 wins 8.
--- wolf3 no pick | hole 1
TEE: Tee order: Ben, Cat, Ann.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
RESULT: Mark the wolf’s pick to see what this hole pays
--- wolf first | hole 1
TEE: Tee order: Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
--- wolf3 lost | hole 1
TEE: Tee order: Ben, Cat, Ann.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   Next wolf: Ben, on hole 2.
RESULT: Cat beats the wolf, 3 points
   Cat 4 beats Ann 5 and Ben 5.
--- wolf last hole | hole 18
TEE: Tee order: Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others. Blind: 8, or 2 each.
   This is the last hole.
   Hole 17: Tied, no points.
--- nines last | hole 9
TEE: 1 hole left: Ben has 2 points to make up, Cat 7.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Cat cannot catch up any more: a hole makes up at most 4.
   Tee order: Ann, Ben, Cat.
   Hole 8: Ann 3 points, Ben 3, Cat 3.
RESULT: Ann 4 points, Cat 4, Ben 1
   Ann 4, Ben 5, Cat 4.
   Ann and Cat tie for best and share 5 and 3: 4 each.
--- bingo half | hole 1
TEE: 18 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
RESULT: Still to mark: nearest the pin and first in the hole
--- rabbit 9 | hole 9
TEE: Ann has the rabbit. It pays after this hole.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben.
   Hole 8: Ann keeps the rabbit.
RESULT: Ann keeps the rabbit
   Ann 4 and Ben 4 share the best score.
   That is a point for Ann.
--- rabbit nobody | hole 9
TEE: Nobody has the rabbit. It pays after this hole.
   Win a hole alone to catch it.
   Hole 8: Nobody catches the rabbit.
RESULT: Nobody catches the rabbit
   Ann 4 and Ben 4 share the best score.
   Nobody gets the point for this nine.
--- back nine first 10 | hole 11
TEE: Ann has the rabbit. It pays in 8 holes.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben.
   Hole 10: Ann takes the rabbit.
--- par shots | hole 1
TEE: To beat par: Ann 3, Ben 4, Cat 5.
   One stroke more halves the hole. Any more than that loses it.
RESULT: Ann 0, Ben 0, Cat 0
   Ann 4 is par: 0.
   Ben net 4 (5 with a shot) is par: 0.
   Cat net 4 (6 with 2 shots) is par: 0.
--- long, dup | hole 1
TEE: Win this hole to go 1 up.
RESULT: Christopher… wins the hole
   Christopher… 4 beats Christopher… (2) 5.
`;

test('the example cards of the games guide say exactly this', () => {
  const all = blocks(EXAMPLES);
  let card, title, hole, seen = 0, now = 0;
  const expected = new Map(); // 'match/0 hole 12' -> blocks
  for (const b of all) {
    if (b.startsWith('--- ')) { title = b.slice(4); expected.set(title, [b]); }
    else expected.get(title).push(b);
  }
  for (const [name, parts] of expected) {
    const [, type, n, no] = name.match(/^(\w+)\/(\d) hole (\d+)$/);
    card = GUIDE[type].examples[n].card;
    hole = Number(no) - card.first;
    const own = parts.filter((b) => !b.startsWith('NOW hole'));
    assert.deepEqual(printed(`${type}/${n}`, card, hole), own, name);
    seen++;
    // the same card without the score of the last player on that hole
    for (const b of parts.filter((v) => v.startsWith('NOW hole'))) {
      const [, k, main, lines] = b.match(/^NOW hole (\d+): (.*?) \| (.*)$/);
      const i = Number(k) - card.first;
      const last = card.players.length - 1;
      const missing = { ...card, players: card.players.map((x, p) => (p === last ? { ...x, strokes: x.strokes.map((v, h) => (h === i ? null : v)) } : x)) };
      assert.deepEqual(gameHelp(missing, i).now, { main, lines: [lines] }, `${type}/${n} ${b}`);
      now++;
    }
  }
  assert.ok(seen > 50 && now > 10, `${seen} holes, ${now} last scores`);
});

/* ------------------------------------------------------------- the edge cases */

const INDEX = [7, 3, 17, 1, 11, 9, 15, 5, 13, 8, 2, 18, 6, 12, 4, 16, 10, 14];
const N = ['Ann', 'Ben', 'Cat', 'Dan'];
const H = (s, n) => { const l = Array.isArray(s) ? s : [...s.replaceAll(' ', '')].map((c) => (c === '-' ? null : Number(c))); return [...l, ...Array(n - l.length).fill(null)]; };
const game = (type, str, { holes = 18, names = N, format = {}, ...e } = {}) => ({ holes, first: 1, status: 'playing', hole: 0, pars: Array(holes).fill(4), strokeIndex: INDEX.slice(0, holes), players: str.map((s, p) => ({ name: names[p], strokes: H(s, holes) })), format: { ...fm.newFormat(type, { players: str.length, holes }), ...format }, ...e });
const f = (n, c = '4') => c.repeat(n);

test('the edge cases say exactly this', () => {
  const got = [];
  const show = (t, card, i) => got.push(...printed(`${t} |`, card, i, false));
  show('dormie 2',game('match',['33'+f(14),f(16)]),16);
  show('dormie 1',game('match',['3'+f(16),f(17)]),17);
  show('last AS',game('match',[f(17),f(17)]),17);
  show('decided',game('match',['333'+f(14),f(17)]),16);
  show('won on hole',game('match',['333'+f(13),f(16)]),15);
  show('pairs start shots',game('match',['','','',''],{format:{shots:[5,23,40,-2]}}),3);
  show('pairs tie low',game('match',['4','4','5','6']),0);
  show('missing index',game('match',['4','4'],{format:{shots:[0,5]},strokeIndex:Array(18).fill(null)}),0);
  show('skipped',game('skins',['4-5','4-4','5-5']),2);
  show('skipped, after next',game('skins',['4-54','4-44','5-55']),3);
  show('gives back',game('skins',[f(9),f(9),f(9)],{format:{shots:[-2,0,20]}}),0);
  show('skins last tie',game('skins',[f(9),f(9)],{holes:9}),8);
  show('course neg',game('stableford',['5','5','5'],{format:{shots:[-10,0,54]},strokeIndex:Array.from({length:18},(_,i)=>18-i)}),0);
  show('stab pairs',game('stableford',['5','-','4','-'],{format:{sides:[0,0,1,1]}}),0);
  show('stab pairs done',game('stableford',['5','3','4','7'],{format:{sides:[0,0,1,1]}}),0);
  show('stab no par',game('stableford',['5','4'],{pars:Array(18).fill(null)}),0);
  show('stab one player',game('stableford',['5']),0);
  show('stroke last',game('stroke',['5'+f(16),'3'+f(16),f(17)]),17);
  show('stroke level3',game('stroke',['45','54','66']),2);
  show('bestball last',game('bestball',['3'+f(17),f(18),f(18),f(17)+'-']),17);
  show('bestball mate cannot',game('bestball',['1','-','4','4'],{pars:Array(18).fill(3)}),0);
  show('nassau 9',game('nassau',['3'+f(8),f(9)]),8);
  show('nassau 10',game('nassau',['3'+f(9),f(10)]),9);
  show('nassau front over',game('nassau',['33333'+f(3),f(8)]),7);
  show('sixes 6',game('sixes',['3'+f(5),f(6),f(6),f(6)]),5);
  show('sixes 7',game('sixes',['3'+f(5),f(6),f(6),f(6)]),6);
  show('sixes decided',game('sixes',['3333'+f(1),f(5),f(5),f(5)]),4);
  show('highlow end',game('highlow',['3333'+f(3),'3333'+f(3),f(7),f(7)],{holes:9}),6);
  show('highlow',game('highlow',['4','5','5','5']),0);
  show('vegas last',game('vegas',['4','5','5','-'],{format:{shots:[5,23,40,0]}}),0);
  show('wolf3 no pick',game('wolf',['4','5','5']),0);
  show('wolf first',game('wolf',['','',''],{format:{wolfFirst:true}}),0);
  show('wolf3 lost',game('wolf',['5','5','4'],{format:{marks:['1',...Array(17).fill('')]}}),0);
  show('wolf last hole',game('wolf',[f(17),f(17),f(17)],{format:{marks:Array(18).fill('x')}}),17);
  show('nines last',game('nines',['3'+f(8),f(8)+'5','55'+f(6)+'4'],{holes:9}),8);
  show('bingo half',game('bingo',['4','4'],{format:{marks:['0--',...Array(17).fill('')]}}),0);
  show('rabbit 9',game('rabbit',['3'+f(8),f(9)]),8);
  show('rabbit nobody',game('rabbit',[f(9),f(9)],{holes:9}),8);
  show('back nine first 10',game('rabbit',['3','4'],{holes:9,first:10}),1);
  show('par shots',game('par',['4','5','6'],{format:{shots:[0,18,36]}}),0);
  show('long, dup',game('match',['4','5'],{names:['Christopher Maximilian','Christopher Maximilian']}),0);
  assert.deepEqual(got, blocks(EDGES));
});

/* ------------------------------------------------- every game, plain and odd */

const pars = (n, v = 4) => Array(n).fill(v);
/** A card of `type` with all players on `strokes` (a list per player), level pars. */
function cardOf(type, strokes, { holes = 18, shots, pairs = false, marks } = {}) {
  const format = { ...fm.newFormat(type, { players: strokes.length, holes, pairs }) };
  if (shots && fm.hasShots(type)) format.shots = shots.slice(0, strokes.length);
  if (marks) format.marks = marks;
  return { holes, first: 1, status: 'playing', hole: 0, pars: pars(holes), strokeIndex: INDEX.slice(0, holes), players: strokes.map((s, p) => ({ name: N[p], strokes: H(s, holes) })), format };
}
const sizeOf = (f) => (f.players.includes(4) ? 4 : f.players.at(-1));
const marksOf = (type, holes) => (type === 'wolf' ? Array(holes).fill('x') : type === 'bingo' ? Array(holes).fill('010') : undefined);

test('every game has words for a plain hole, a tie, shots and the last hole', () => {
  for (const g of fm.FORMATS) {
    const holes = g.holes.includes(18) ? 18 : 9;
    const n = sizeOf(g);
    const plain = Array.from({ length: n }, (_, p) => Array.from({ length: holes }, () => 4 + p));
    const tie = Array.from({ length: n }, () => Array(holes).fill(4));
    for (const [name, strokes, shots] of [['plain', plain], ['tie', tie], ['shots', tie, [0, 6, 12, 18]]]) {
      const card = cardOf(g.type, strokes, { holes, shots, marks: marksOf(g.type, holes) });
      for (const i of [0, holes - 1]) {
        const help = gameHelp(card, i);
        const over = overBefore(card, i);
        assert.ok(help.tee.main, `${g.type} ${name} ${i}`);
        if (!over) assert.ok(help.result?.main, `${g.type} ${name} ${i}`);
      }
    }
  }
});

test('a card without a game has no help', () => {
  assert.equal(gameHelp({ ...game('match', ['4', '4']), format: null }, 0), null);
});

/* -------------------------------------------------------------- random cards */

function random(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A card of every kind: each game, size and length, with shots, pairs, gaps and picks left out. */
function* cards(seed, rounds) {
  const r = random(seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  for (let k = 0; k < rounds; k++) {
    for (const g of fm.FORMATS) {
      for (const n of g.players) {
        for (const holes of g.holes) {
          const pairs = n === 4 && g.pairs === 'either' && r() < 0.5;
          const format = fm.newFormat(g.type, { players: n, holes, pairs });
          if (fm.hasShots(g.type) && r() < 0.5) format.shots = Array.from({ length: n }, () => pick([-4, 0, 0, 3, 7, 12, 20, 40]));
          const gaps = r() < 0.4 ? 0.02 : 0;
          const par = Array.from({ length: holes }, () => (r() < gaps ? null : pick([3, 4, 4, 5])));
          if (format.marks) format.marks = format.marks.map(() => (r() < gaps * 3 ? '' : g.type === 'wolf' ? pick(['x', ...Array.from({ length: n }, (_, p) => String(p))]) : `${pick([...'0123'.slice(0, n)])}${pick([...'0123'.slice(0, n)])}${r() < gaps * 3 ? '-' : pick([...'0123'.slice(0, n)])}`));
          // the wolf is not their own partner
          if (g.type === 'wolf') format.marks = format.marks.map((m, i) => (m === String(i % n) ? 'x' : m));
          const spread = r() < 0.3 ? [0, 0, 0, 1] : [-1, 0, 0, 1, 1, 2, 3, 8];
          yield {
            holes, first: holes === 9 && r() < 0.5 ? 10 : 1, status: 'playing', hole: 0, pars: par, strokeIndex: INDEX.slice(0, holes).map((v) => (r() < gaps ? null : v)),
            players: Array.from({ length: n }, (_, p) => ({ name: N[p], strokes: par.map((v) => (r() < gaps ? null : Math.max(1, (v ?? 4) + pick(spread)))) })),
            format,
          };
        }
      }
    }
  }
}
const textsOf = (help) => [help.tee, help.now, help.result].filter(Boolean).flatMap((x) => [x.main, ...x.lines]);
const without = (card, i, p) => ({ ...card, players: card.players.map((x, q) => (p === undefined || q === p ? { ...x, strokes: x.strokes.map((v, h) => (h === i ? null : v)) } : x)) });
const BY_WINNER = ['match', 'nassau', 'sixes'];
/** Were all matches that count hole `i` over before it? */
const overBefore = (card, i) => BY_WINNER.includes(card.format.type) && fm.playGame(cardBefore(card, i)).matches.filter((m) => m.from <= i && i < m.to).every((m) => m.over);

test('every hole of random cards: a still tee card, clean texts, and a result exactly when it should', () => {
  let holes = 0;
  for (const card of cards(1, 6)) {
    const before = JSON.stringify(card);
    for (let i = 0; i < card.holes; i++, holes++) {
      const help = gameHelp(card, i);
      const where = `${card.format.type} hole ${i} ${before}`;
      for (const text of textsOf(help)) assert.ok(text && !/undefined|null|NaN|\[object|  |\.\.|^[ ,.]| [ ,.]|, ,|and and| $/.test(text), `${text} | ${where}`);
      // the same on the tee whatever is scored, picked or marked on the hole
      assert.deepEqual(gameHelp(without(card, i), i).tee, help.tee, where);
      if (card.format.marks) {
        const marks = card.format.marks.map((m, h) => (h === i ? (card.format.type === 'wolf' ? 'x' : '111') : m));
        assert.deepEqual(gameHelp({ ...card, format: { ...card.format, marks } }, i).tee, help.tee, where);
      }
      const missing = card.players.some((x) => x.strokes[i] === null);
      const ready = fm.playGame(cardBefore(card, i)).at >= i;
      assert.equal(help.result === null, missing || (ready && overBefore(card, i)), where);
    }
    assert.equal(JSON.stringify(card), before);
  }
  assert.ok(holes > 4000, `${holes} holes`);
});

/* -------------------------------------------------- numbers against the engine */

/** Hole `i` as standing() has it, with `v` for player `p`, and nothing after it. */
const engine = (card, i, p, v) => fm.standing(cardBefore({ ...card, players: card.players.map((x, q) => (q === p ? { ...x, strokes: x.strokes.map((s, h) => (h === i ? v : s)) } : x)) }, i + 1));

/** Is what a band says about player `p` true of the engine’s hole? */
function holds(text, card, i, p, now) {
  const hole = now.holes[i];
  const { type, sides } = card.format;
  const mine = () => hole.points[p];
  const theirs = () => hole.points[card.players.findIndex((_, q) => sides[q] !== sides[p])];
  if (BY_WINNER.includes(type)) return text === (!hole.winners.length ? 'halves it' : hole.winners.includes(p) ? 'wins the hole' : 'loses it');
  if (type === 'skins') return text.startsWith('ties') ? !hole.winners.length : text.startsWith('takes') ? hole.winners[0] === p && (hole.text.includes('skins') ? text.includes(hole.text.match(/(\d+) skins/)[1]) : text === 'takes 1 skin') : hole.winners.length === 1 && hole.winners[0] !== p;
  if (type === 'rabbit') {
    const takes = hole.text === `${N[p]} takes it`;
    return text === 'takes the rabbit' ? takes : text === 'keeps the rabbit' ? hole.text === `${N[p]} keeps it` : text === 'catches nothing' ? hole.text === 'Tied' : text.startsWith('leaves it with') ? hole.text === `${text.slice(15)} keeps it` : hole.text === `${text.slice('gives it to '.length)} takes it`;
  }
  if (type === 'vegas') return text === (mine() ? `wins ${mine()}` : theirs() ? `loses ${theirs()}` : 'gives nobody points');
  if (type === 'highlow') return text === `${mine() === theirs() ? 'shares' : mine() > theirs() ? 'wins' : 'loses'} it ${mine()}–${theirs()}`;
  if (type === 'wolf') return text === (mine() ? `wins ${mine()}` : hole.points.some(Boolean) ? 'loses' : 'ties');
  if (type === 'nines') return text === `gets ${mine()}`;
  return false;
}

test('every band of “still to score” is what the engine says', () => {
  const seen = new Set();
  let bands = 0;
  for (const card of cards(2, 4)) {
    for (let i = 0; i < card.holes; i++) {
      for (let p = 0; p < card.players.length; p++) {
        const open = without(card, i, p);
        if (card.players.some((x, q) => q !== p && x.strokes[i] === null)) continue;
        const { now } = gameHelp(open, i);
        if (!now || now.main === 'Only the better score counts') continue;
        const parts = now.lines[0].slice(0, -1).split(/, (?=\d)/);
        parts.forEach((part) => {
          const [, a, how, b, text] = part.match(/^(\d+)(?: (or better|or more|or|to)(?: (\d+))?)? (.*)$/);
          const from = how === 'or better' ? 1 : Number(a);
          const to = how === 'or more' ? 15 : b ? Number(b) : Number(a);
          for (let v = from; v <= to; v++, bands++) assert.ok(holds(text, card, i, p, engine(open, i, p, v)), `${v}: ${text} | ${now.lines[0]} | player ${p} hole ${i} ${JSON.stringify(open)}`);

        });
        seen.add(card.format.type);
      }
    }
  }
  assert.deepEqual([...seen].sort(), ['highlow', 'match', 'nassau', 'nines', 'rabbit', 'sixes', 'skins', 'vegas', 'wolf']);
  assert.ok(bands > 5000, `${bands} scores`);
});

test('Stableford: the strokes in the table give those points', () => {
  let tried = 0;
  for (const card of cards(3, 3)) {
    if (card.format.type !== 'stableford') continue;
    const own = { ...card, format: { ...card.format, sides: undefined } };
    delete own.format.sides;
    for (let i = 0; i < card.holes; i++) {
      const rows = gameHelp(own, i).tee.table;
      if (!rows) continue;
      for (const { p, strokes } of rows) {
        strokes.forEach((v, k) => {
          if (v < 1 || v > 15) return;
          const full = { ...own, players: own.players.map((x) => ({ ...x, strokes: x.strokes.map((s, h) => (h > i ? null : s ?? 4)) })) };
          const known = { ...full, pars: full.pars.map((x) => x ?? 4), strokeIndex: INDEX.slice(0, own.holes) };
          const now = engine({ ...known, pars: known.pars.map((x, h) => (h === i ? own.pars[i] : x)), strokeIndex: known.strokeIndex.map((x, h) => (h === i ? own.strokeIndex[i] : x)), format: { ...own.format } }, i, p, v);
          assert.equal(now.holes[i].points[p], [3, 2, 1, 0][k], `${p} ${v} ${JSON.stringify(own)}`);
          tried++;
        });
      }
    }
  }
  assert.ok(tried > 200);
});

test('“to tie” and “to win” on the last hole do so, with two players', () => {
  const r = random(4);
  let tried = 0;
  for (let k = 0; k < 300; k++) {
    for (const type of ['stroke', 'bestball']) {
      const players = type === 'stroke' ? 2 : 4;
      const card = cardOf(type, Array.from({ length: players }, () => Array.from({ length: 17 }, () => 4 + Math.floor(r() * 2 - 0.5 * r()))), { shots: r() < 0.5 ? [0, 9, 18, 27] : undefined });
      const line = gameHelp(card, 17).tee.lines.find((x) => x.includes('must beat'));
      if (!line) continue;
      const [, gap] = line.match(/ by (\d+) here to tie/);
      const before = fm.playGame(cardBefore(card, 17));
      const chaser = before.totals.indexOf(Math.max(...before.totals));
      const side = (p) => (type === 'stroke' ? (p === chaser ? 0 : 1) : card.format.sides[p] === card.format.sides[chaser] ? 0 : 1);
      // net scores on the last hole: everybody of the leading side `gap + extra` more than the chasing one
      const end = (extra) => fm.standing({
        ...card, status: 'finished',
        players: card.players.map((x, p) => ({ ...x, strokes: x.strokes.map((v, h) => (h === 17 ? 4 + (side(p) ? Number(gap) + extra : 0) + (card.format.shots ? fm.shotsOn(card, p, 17) : 0) : v)) })),
      });
      assert.match(end(0).result, /tied|level/i, line);
      assert.match(end(1).result, new RegExp(`^${type === 'stroke' ? N[chaser] : '.*' + N[chaser] + '.*'} won by 1 stroke`), line);
      tried++;
    }
  }
  assert.ok(tried > 200, `${tried}`);
});

test('playGame() agrees with standing()', () => {
  for (const card of cards(5, 3)) {
    const now = fm.standing(card);
    const at = fm.playGame(card);
    const type = card.format.type;
    if (at.totals) {
      assert.equal(at.totals.length, card.players.length);
      for (const row of now.rows) for (const p of row.players) if (row.score !== '–') assert.equal(Number(row.score.replace('−', '-')), at.totals[p], type);
    }
    if (type === 'skins' && at.at) assert.equal(Number(now.headline.match(/, (\d+) (carried|left over)/)?.[1] || 0), at.carried);
    if (type === 'rabbit' && at.at && at.at < card.holes) assert.ok(at.holder < 0 ? now.headline.startsWith('Nobody') : now.headline.startsWith(`${N[at.holder]} has the rabbit`), now.headline);
    for (const key of ['matches', 'totals', 'carried', 'holder', 'at']) assert.ok(!(key in now), key);
  }
});

/* ------------------------------------------------------------- the tee order */

test('who tees off first', () => {
  const stroke = (...s) => game('stroke', s);
  assert.equal(teeOrder(stroke('4', '5'), 0), '', 'the first tee');
  assert.equal(teeOrder(stroke('44', '44'), 2), '', 'a tie all the way back');
  assert.equal(teeOrder(stroke('344', '444', '544'), 3), 'Tee order: Ann, Ben, Cat.', 'a tie broken two holes back');
  assert.equal(teeOrder(stroke('54', '44', '44'), 2), '', 'the two first cannot be told apart');
  assert.equal(teeOrder(stroke('44', '54', '54'), 2), 'Ann tees off first.', 'only the first can be told');
  assert.equal(teeOrder(stroke('3-4', '4-4', '5-4'), 3), '', 'a hole without a score in between stops the look back');
  assert.equal(teeOrder(stroke('4-3', '4-4'), 3), 'Tee order: Ann, Ben.', 'and what comes after it still counts');
  assert.equal(teeOrder(game('match', ['4', '4', '3', '5']), 1), 'Cat and Dan tee off first.', 'a side of two');
  assert.equal(teeOrder(game('match', ['34', '44']), 2), 'Ann tees off first.', 'the winner of the last hole won');
  assert.equal(teeOrder(game('sixes', ['333333', '444444', '444444', '444444']), 6), '', 'the first hole of a new six');
  assert.equal(teeOrder(game('wolf', ['4', '5', '5']), 1), '', 'wolf has its own order');
  assert.equal(teeOrder(game('stableford', ['5']), 1), '', 'on your own');
});

/* ------------------------------------------------------------------ the view */

/** A localStorage that keeps, or one that refuses. */
function storage(blocked = false) {
  const kept = new Map();
  const refuse = () => { throw new Error('blocked'); };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: blocked ? { getItem: refuse, setItem: refuse } : { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  return kept;
}

test('names are escaped in every card', () => {
  storage();
  setHelpOpen(true);
  const names = ['<img src=x onerror=1>', 'Ben'];
  const nasty = (type, scores) => ({ ...game(type, scores, { names }), hole: 1 });
  const all = [
    helpHTML(gameHelp(nasty('stableford', ['4', '5']), 1), 'stableford').panel,
    helpHTML(gameHelp(nasty('match', ['3', '5']), 1), 'match').panel,
    lastHoleHTML(nasty('skins', ['3', '5'])),
  ];
  for (const html of all) assert.ok(html.includes('&lt;img') && !html.includes('<img'), html);
});

test('folded is hidden and says so, and the choice is kept', () => {
  const kept = storage();
  const help = gameHelp(game('skins', ['4', '4']), 1);
  setHelpOpen(false);
  assert.equal(kept.get('handi-game-help'), 'folded');
  assert.match(helpHTML(help, 'skins').button, /aria-expanded="false"/);
  assert.match(helpHTML(help, 'skins').panel, /^<div id="ghMore" class="gh-more" hidden>/);
  setHelpOpen(true);
  assert.match(helpHTML(help, 'skins').button, /aria-expanded="true"/);
  assert.match(helpHTML(help, 'skins').panel, /^<div id="ghMore" class="gh-more">/);
});

test('blocked storage keeps the choice until reload', () => {
  storage(true);
  setHelpOpen(false);
  assert.equal(helpOpen(), false);
  setHelpOpen(true);
  assert.equal(helpOpen(), true);
});

test('what is spoken, and what people who follow see', () => {
  storage();
  const card = game('match', ['34', '44']);
  assert.equal(spoken(gameHelp(card, 0)), 'Ann wins the hole. Ann 3 beats Ben 4.');
  assert.equal(spoken(gameHelp(card, 2)), '');
  assert.equal(spoken(null), '');
  assert.match(lastHoleHTML(card), /<strong>Hole 2: Halved<\/strong>/);
  assert.equal(lastHoleHTML(game('match', ['', ''])), '');
  assert.equal(lastResult(card, 5), null);
});

/* ------------------------------------------- the words under the score buttons */

test('under each score button is what the score does to the game', () => {
  const words = (type, scores, p, tries, extra) => { const said = scoreWords(game(type, scores, extra), 0, p, tries); return tries.map((v) => said[v]); };
  assert.deepEqual(words('match', ['4', '-'], 1, [3, 4, 5]), ['Win', 'Halve', 'Lose']);
  assert.deepEqual(words('skins', ['4', '5', '-'], 2, [3, 4, 5]), ['Take 1', 'Tie', 'No skin']);
  assert.deepEqual(words('stableford', ['-', '-'], 0, [3, 4, 5, 6]), ['3 pts', '2 pts', '1 pt', '0 pts']);
  assert.deepEqual(words('match', ['-', '-'], 1, [3]), [undefined], 'nothing while somebody else has no score');
  assert.deepEqual(scoreWords({ ...game('match', ['4', '4']), format: undefined }, 0, 0, [4]), {});
});

/* ---------------------------------------------------------- the wolf’s place */

test('the wolf tees off last, or first when the group chose that', () => {
  const order = (players, i, wolfFirst) => fm.wolfOrder(game('wolf', Array(players).fill(''), { format: wolfFirst ? { wolfFirst } : {} }), i).map((p) => N[p]).join(' ');
  assert.deepEqual([0, 1, 2, 3].map((i) => order(4, i)), ['Ben Cat Dan Ann', 'Cat Dan Ann Ben', 'Dan Ann Ben Cat', 'Ann Ben Cat Dan']);
  assert.deepEqual([0, 1, 2, 3].map((i) => order(4, i, true)), ['Ann Ben Cat Dan', 'Ben Cat Dan Ann', 'Cat Dan Ann Ben', 'Dan Ann Ben Cat']);
  assert.deepEqual([0, 1, 2].map((i) => order(3, i)), ['Ben Cat Ann', 'Cat Ann Ben', 'Ann Ben Cat']);
  assert.deepEqual([0, 1, 2].map((i) => order(3, i, true)), ['Ann Ben Cat', 'Ben Cat Ann', 'Cat Ann Ben']);
});

test('“wolf tees off first” is kept only for wolf, and only when it is exactly true', () => {
  const at = { players: 3, holes: 18 };
  assert.deepEqual(fm.newFormat('wolf', { ...at, wolfFirst: true }).wolfFirst, true);
  assert.ok(!('wolfFirst' in fm.newFormat('wolf', at)) && !('wolfFirst' in fm.newFormat('skins', { ...at, wolfFirst: true })));
  const wolf = fm.newFormat('wolf', at);
  assert.equal(fm.readFormat({ ...wolf, wolfFirst: true }, at).wolfFirst, true);
  for (const wolfFirst of [false, 'true', 1, null, undefined]) assert.ok(!('wolfFirst' in fm.readFormat({ ...wolf, wolfFirst }, at)), String(wolfFirst));
  assert.ok(!('wolfFirst' in fm.readFormat({ type: 'skins', wolfFirst: true }, at)));
});

/* ---------------------------------------------------------- own points */

test('with its own points the help says those', () => {
  const own = (type, scores, points, extra = {}) => game(type, scores, { ...extra, format: { ...extra.format, points } });
  const result = (card) => { const { main, lines } = gameHelp(card, 0).result; return [main, ...lines]; };
  const tee = (card, i = 0) => { const { main, lines } = gameHelp(card, i).tee; return [main, ...lines].join(' '); };
  assert.equal(result(own('nines', ['4', '4', '5'], '6,3,0')).at(-1), 'Ann and Ben tie for best and share 6 and 3: 4½ each.');
  assert.equal(result(own('nines', ['4', '5', '5'], '6,4,3')).at(-1), 'Ben and Cat tie for last and share 4 and 3: 3½ each.');
  assert.equal(result(own('nines', ['4', '4', '4'], '5,2,1')).at(-1), 'All three tie, so everybody gets 2⅔.');
  assert.match(tee(own('nines', ['', '', ''], '6,3,0')), /6, 3 and 0 points, and ties share\. The most you can gain on somebody is 6\./);
  assert.match(tee(own('highlow', ['', '', '', ''], '3,2')), /3 points for the best score, 2 for the lower of the worst scores\./);
  assert.equal(result(own('highlow', ['4', '6', '5', '5'], '3,2'))[0], 'Ann and Ben take 3 points to 2');
  assert.equal(result(own('highlow', ['4', '4', '5', '5'], '3,2'))[0], 'Ann and Ben take 5 points');
  assert.match(tee(own('bingo', ['', ''], '1,2,5')), /First on the green 1, nearest the pin 2, first in the hole 5\./);
  assert.match(tee(own('wolf', ['', '', '', ''], '1,7,11,0,22,5')), /Partner: 1 point each if you win, 7 to each of the others if you lose\. Alone: 11, or 0 to each of the others\. Blind: 22, or 5 each\./);
  assert.equal(result(own('wolf', ['6', '4', '4', '5'], '2,3,4,0,8,2', { format: { marks: ['x', ...Array(17).fill('')] } }))[0], 'Ann loses alone, 0 points each to the others');
  const stableford = own('stableford', ['', ''], '9,6,4,1,0,-2,-5');
  assert.match(tee(stableford), /^For 1 point: Ann 4, Ben 4\./);
  assert.deepEqual(gameHelp(stableford, 0).tee.heads, ['4 pts', '1 pt', '0 pts', '−2 pts']);
  assert.deepEqual(gameHelp(game('stableford', ['', '']), 0).tee.heads, ['3 pts', '2 pts', '1 pt', 'Pick up']);
  assert.deepEqual(scoreWords(stableford, 0, 0, [3, 4, 5, 6, 7]), { 3: '4 pts', 4: '1 pt', 5: '0 pts', 6: '−2 pts', 7: '−5 pts' });
  assert.deepEqual(scoreWords(own('par', ['', ''], '3,1,-1'), 0, 0, [3, 4, 5]), { 3: '3 pts', 4: '1 pt', 5: '−1 pt' });
  const six = own('sixes', ['333', '444', '444', '444'].map((x) => x + '444'), '3,1.5');
  assert.match(gameHelp(six, 3).result.lines.join(' '), /3 points each\./);
  assert.match(gameHelp(own('rabbit', ['3' + f(8), f(9)], '4,1'), 8).result.lines.join(' '), /That is 4 points for Ann\./);
});
