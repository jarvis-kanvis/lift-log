# Lift Log

Simple gym logger for iPhone, installed as a Home Screen app (PWA). Live: https://jarvis-kanvis.github.io/lift-log/

- Log reps × kg (or minutes for cardio/stretching) per exercise per day; 2 taps per set, rest timer after each set.
- Last weight everywhere: list rows show your last top set ("60 kg · 2d"); each exercise shows "Last · 60 kg × 8 · 3 days ago", best set, a trend line and the last 5 sessions.
- Never-logged exercise: a tap-to-use starting weight estimated from your own related lifts (same muscle, then movement/equipment), deliberately conservative and rounded down to 2.5 kg; otherwise "First time. Start light and adjust."
- **Grow** (opens first, `coach.js`): am I growing? 4-week strength change, one move for the week, trend and level per muscle, records, stalled lifts, routine suggestions, a physique goal and a 3-month projection. All computed from the log; only the goal (`physique`) is stored.
- Coach maths: est. 1RM = Epley, best working set per session. A muscle's trend averages the relative change of its lifts (improving ≥ +2%, declining ≤ −3% over 4 weeks, untrained = no direct sets for 10 days). Stalled = no new best in the last 3 sessions. A level is 2.5% over your first weeks and never drops.
- Daily rings: sets, muscle groups, cardio minutes. Body view shows which muscles haven't been trained in 7 days.
- 886 exercises from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / public domain): thumbnails self-hosted in `thumbs/`, full images from jsDelivr.
- Starter plans (`PLANS` in `app.js`): one tap appends ready-made routines with rep ranges (`reps`–`repsMax`); adding again only restores missing days.
- Data stays on the phone in `localStorage["liftlog.v1"]` (v1 shape kept; v2 only adds `fav` and `v`). Export/Import in History.

## Develop
- `python3 tools/build_data.py` rebuilds `data/ex.json` and `data/how.json` from `tools/free-exercise-db.json`.
- `npm i && npx playwright install webkit && npm test` runs the e2e suite (WebKit iPhone 15, Microsoft Edge mobile + desktop).
- `node tests/media.mjs <dir>` makes screenshots and the flow recording; `node tests/media-v3.mjs <dir>` the v3 (last weight, suggestions) set.
- `node tests/coach.mjs webkit|msedge-mobile|msedge-desktop` tests the coach on seeded history with a fixed clock (`tests/seed-coach.mjs`); `node tests/media-coach.mjs <dir> [live url]` makes its screenshots.
- `node tests/media-janplan.mjs <dir> [live url]` the starter plan screenshots. The e2e profiles (`webkit`, `msedge-mobile`, `msedge-desktop`) can run in parallel.
- **Bump `VERSION` in `sw.js` on every deploy**, or installed phones keep the cached version.
- Deploy: push to `main` (GitHub Pages).
