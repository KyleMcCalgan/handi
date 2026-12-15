# Round pages, friend levels, search and admin editor

What was decided and built after the UI rework (see `ui-rework-plan.md`), so the reasons are not lost.

## Decisions

| Area | Decision |
| --- | --- |
| Delete confirmations | One in-app dialog (`js/dialog.js`) replaces every browser `confirm`, `alert` and `prompt`. Deleting a round keeps its button in the footer of the edit page and also sits on the round page. After confirming, an Undo toast stays for about 6 seconds. Undo exists for deleting a round and removing a course adder. Merging courses, removing a friend, replacing a shared rating and deleting an account are not cleanly reversible, so they only get the stronger confirm. |
| Rounds page | Month blocks, one card per round, search and filters behind a **Filter** button. A label shows only when a round does not count. |
| Round page | `#rounds/<id>`: what the round counted as and why, the rating used, the handicap after it, how it compares at that course and tees, notes, earlier / later round, Edit and Delete. |
| Add round | `#add/course`, `#add/score`, `#add/review`, with dots at the bottom. Choosing one of your recent course and tees skips straight to the score. A rating is asked for on the last step, only when the tees have none. Par, "include in handicap" and notes sit under *More options*. The rating table is asked once (first time) on step 1 and then lives in Settings. After saving you land on the new round's page. Editing is one page (`#rounds/<id>/edit`). |
| Friends | Three levels on the Friends page (not Settings): **None**, **Mixed**, **Full**. The default is Mixed, which is what everyone already shared; the old four switches map to None (all off) or Mixed, never up to Full. Full shares every round (`sharedRounds/{uid}`, newest 1000, no notes) and a friend then sees what you see of yourself: every round on its own page, a course-by-course view with tees, and a handicap trend. |
| Search | A cached list of every course (name, town, tag) is searched in the browser: anywhere in a word, in the town, with a slip or two, by short form, by initials. One read per course at most every 12 hours per device. When the library passes about 1,500 courses, switch `loadVenueIndex` to an incremental refresh (courses carrying `updatedAt`). |
| Admin editor | Browse or search all courses, then edit the course, its tee sets and each rating in one place, with history. No deleting: merge is the way to remove a duplicate, because other people's rounds point at courses. |

## Rules changes to publish (`firestore.rules`)

1. `sharedStats` accepts a `level` of `none`, `mixed` or `full`.
2. New `sharedRounds/{uid}`: the owner writes (a list of at most 1000), friends read it only while the level is `full`.
3. An admin may change a tee set's `holes` as well as its name and tag.
4. An admin may replace a rating and keep any tag (an adder still replaces only with `official`).

Publish with `firebase deploy --only firestore:rules`. Until they are published, switching to **Full**, and admin edits of holes or tags on existing ratings, are rejected by the server.

## Still open

- Josh's data against 18Birdies: needs his rounds and his 18Birdies index, then a round-by-round comparison.
- A walkthrough on a real phone.
