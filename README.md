# Lift Log

Simple gym logger for iPhone, installed as a Home Screen app (PWA). Live: https://jarvis-kanvis.github.io/lift-log/

- Log reps × kg (or minutes for cardio/stretching) per exercise per day; 2 taps per set, rest timer after each set.
- Daily rings: sets, muscle groups, cardio minutes. Body view shows which muscles haven't been trained in 7 days.
- 886 exercises from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / public domain): thumbnails self-hosted in `thumbs/`, full images from jsDelivr.
- Data stays on the phone in `localStorage["liftlog.v1"]` (v1 shape kept; v2 only adds `fav` and `v`). Export/Import in History.

## Develop
- `python3 tools/build_data.py` rebuilds `data/ex.json` and `data/how.json` from `tools/free-exercise-db.json`.
- `npm i && npx playwright install webkit && npm test` runs the e2e suite (WebKit iPhone 15, Microsoft Edge mobile + desktop).
- `node tests/media.mjs <dir>` makes screenshots and the flow recording.
- **Bump `VERSION` in `sw.js` on every deploy**, or installed phones keep the cached version.
- Deploy: push to `main` (GitHub Pages).
