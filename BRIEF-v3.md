# Lift Log v3 brief — last weight always visible + smart suggestions (Hamza, 22 Dec)
App: single static PWA, repo jarvis-kanvis/lift-log, deploys from **main** root via GitHub Pages → https://jarvis-kanvis.github.io/lift-log/. Work on branch **main** (git pull origin main first; push main = deploy, ~1 min). The real app is app.js (~692 lines), app.css, sw.js, data/, thumbs/. Data is per-phone localStorage key the app already uses; NEVER break or wipe existing saved data — migrate in place.

Hamza's words (WhatsApp, 22 Dec): "I don't think the lift log app allows me to see what was my last weight on that exercise or intelligently provide me with the weight based on similar muscle's targeted."

Current behaviour (verify in app.js: lastValues(), renderLogger(), the `.lasttime` line, bestKg(), exHist()): it prefills steppers from the last session and shows "Last time (yesterday): 60 kg × 8" — BUT only on the exercise's own logger screen, and only until the first set is logged today (then it's replaced by today's sets), and nowhere in the search/list. There is no cross-exercise suggestion.

## Build (keep it simple, native-feeling, matching the existing design system)
1. **Last weight always visible, prominently:**
   - On the exercise logger: always show last session's top set + how long ago (e.g. "Last · 60 kg × 8 · 3 days ago"), even after you've logged sets today. Don't hide it once today's sets appear.
   - In the search/exercise list rows and the body-tab muscle→exercise lists: show a small trailing hint for exercises with history, e.g. "60 kg · 2d". Nothing for never-logged ones.
   - Give each exercise a short history/trend on its screen: last ~5 sessions (date · top set · total volume) and the best. A tiny sparkline of top-set weight is welcome but optional; keep it lightweight and offline.
2. **Smart starting-weight suggestion when there's no history for THIS exercise:**
   - Estimate a sensible working weight from the user's OWN history on related exercises (same primary muscle group, then same equipment/movement), scaled by a conservative ratio, and round to the equipment's step (2.5 kg etc.). Show it as an explicit suggestion the user can accept, e.g. "Suggested ~40 kg (from your Barbell Row 60 kg)" with a tap to fill — do NOT silently prefill a number that looks like real history.
   - Must be conservative and safe. There was a past bug where advice cut an 80 kg lift to 37.5 kg — never produce a scary drop or an absurd jump. If there isn't enough related history, fall back to the current default and say "First time — start light and adjust." Cap suggestions within a reasonable band of related lifts.
   - Explain the basis in one short line; never present a guess as a logged fact.
3. Keep everything else working: offline/PWA, favourites, rest timer, body tab, backup export/import, sentence-case names, the no-overlap nav/dock fixes.

## Test & ship
- Playwright (WebKit iPhone profile + Edge): seed a history, open an exercise with history (last-time shows, persists after logging, list hint shows), open a never-logged exercise sharing a muscle (suggestion appears, is conservative, tap fills), reload offline. Zero console errors. Keep/extend the tests/ suite; run it.
- Push to main. Put 3-4 phone screenshots (logger with last-time + history; a suggestion; a list row with the hint) and a short screen recording into ~/azmuth-bridge/out/liftlog-v3/.
- End the commit message with:
Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
Then: azmuth-report "lift-log v3 live: <one-line summary + any caveat>". Work autonomously, ~1-2h, don't ask questions.
