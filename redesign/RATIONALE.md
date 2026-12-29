# Lift Log redesign: what changed and why

Live preview: https://jarvis-kanvis.github.io/lift-log/redesign/

It is a clickable prototype with sample data. The story is Wednesday 3 February 2027, week 6 of 13, with leg day missed on Tuesday. The lifts sit close to Hamza's real level but the numbers are made up, because this repo is public. Everything lives in memory and resets on reload.

**Quick tour:** Start workout → Log set → `···` → "Skip ahead to the last set" → Log set → Finish workout → Done. Then Coach → "Move legs to Monday" → Plan. On Today, scroll down and try "Can't train today?".

## What's clunky today

Measured on the current app, iPhone 15 width, with the real log loaded.

| Problem | Where it shows |
|---|---|
| Two homes. | Grow opens first, and Today repeats the same "Start Day 1" card. |
| Today mixes seven jobs. | Week, session, lifts, habits, rings, routines and starter plans: about 2,070 pt of scroll. |
| Grow is a report, not an answer. | Eleven sections, about 2,800 pt. The V-taper goal starts more than halfway down. |
| Muscle status is listed twice. | Grow has "Strength by muscle"; Body has all 21 muscles plus a "Needs attention" list that repeats six of them. |
| Several green buttons compete on Today. | Start Day 1, a Start per routine, and Add per plan. |
| The workout screen shows the target three times. | A target card, a "Last" card and the steppers. History is cut off behind the dock. |
| Settings and Coach sync are at the bottom of History. | Nobody looks for units or a plate calculator there. |

## New structure

| Tab | Its one question | What moved in |
|---|---|---|
| **Today** | What do I do now? | Session, missed-day changes, steps and protein, log something else |
| **Plan** | What's my week? | Week tracker, plan days, gym days, plan choice, routines, exercise library |
| **Progress** | Am I growing? | Grow, Body, charts, records, goal, waist and weight, 3-month outlook |
| **History** | What did I do? | Calendar and past workouts only |
| **Coach** | What should change? | Weekly review, one fix, stalled lifts, past reviews |

Settings (units, look, plates, sync, backup) sit behind one icon at the top of every tab. Rare actions go at the top, frequent ones at the bottom in thumb reach.

## Screen by screen

- **Today.** The title is the session. Each lift shows weight × reps and what changed since last time. Start workout stays above the tab bar. A missed day gets one plain note: where it came from and whether the week still fits. "Can't train today?" shows the new week before you accept it.
- **Workout.** One lift per screen, already filled in, so a set done as prescribed is **one tap**. Weight and reps have 58–68 pt steppers, or tap the number to type. Rest starts by itself in a strip that is always there, so no button moves under your thumb. The next lift opens after the last set, or swipe. Tap a finished set to fix it.
- **The loaded bar.** Barbell lifts draw the plates for each side in competition colours; machines show the pin. It replaces a trip to the plate calculator.
- **Finish.** Time, sets, weight lifted, and this week's bar filling in on the V. Records are listed quietly: no confetti. Only a heavier weight than ever counts, or more reps at body weight, so a record still means something.
- **Progress.** One number and one sentence answer the question. Then the V, the body map, records and measurements.
- **V-taper journey.** Thirteen weeks stacked as a V, narrow waist to wide shoulders. Each bar fills with that week's sessions, so it shows adherence without a streak that breaks after one bad week. Waist, shoulder and back trends and the 28 March estimate sit under it.
- **Muscles, muscle, lift.** One body map with Strength / Last trained. Tap a muscle for its trend, level and what to do, then a lift for its next target and history.
- **Plan.** The real week, Monday to Sunday, with rest days visible. Changing gym days re-plans it as you tap and says what won't fit.
- **History.** A calendar makes gaps visible.
- **Coach.** A verdict, a short explanation and **one** fix with a button that does it. Good news and things to watch come after.

## Look

- One accent, blue, means "progress or now". The main button is the only solid white (black in light mode). Amber stripes mean never trained. Red only deletes.
- Barlow Condensed for numbers and titles: narrow, so big weights fit beside big buttons. System font for everything else.
- Dark and light, following the phone. Almost no cards: one per screen at most, plus the moved-day note.

## What changes or goes away

- **Rings are gone from Today.** Session progress and the V do that job. The daily goals stay in Settings. If you like the rings, they can come back in History.
- **"Declining" and "new" muscle states** exist today and must be kept. The sample data just has none.
- **Shown but not wired up here:** pounds, export and import, editing routines, supersets, creating exercises, swapping an exercise, changing plan. Tapping them says so.

## If approved, what we'd build

1. New five-tab shell and Today, on the existing plan engine. No change to saved data.
2. The new workout screen, with the plate drawing.
3. Progress with the V journey, merging Grow and Body.
4. Plan and History, and Settings on its own screen.
5. Coach. This is the only part that needs something new: the weekly review has to travel from the Mac mini back to the phone. Today sync only goes one way.
6. Light mode and the new type, then an update of the existing tests.

Worth deciding first: keep or drop the rings, and blue or the current lime.

## Why the file names match

The live app's service worker answers every page under `/lift-log/` with the live app's HTML, including `/lift-log/redesign/`. On a phone that has already opened Lift Log, that HTML asks this folder for `app.js` and `app.css`. The preview uses those names and draws itself into the same `#root`, so it opens correctly, then registers its own worker limited to `/redesign/`. It uses no localStorage and leaves the live caches alone. The link needs its trailing slash.

## Checks

`node redesign/test/run.mjs webkit|msedge|desktop` clicks through every flow, and covers a 360 pt wide phone, tap-target size, and opening the preview where the live app is already installed. Playwright only: not yet tried on a physical iPhone.
