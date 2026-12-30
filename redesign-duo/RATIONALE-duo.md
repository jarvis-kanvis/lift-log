# Lift Log, the path version: how it works and why

Live preview: https://jarvis-kanvis.github.io/lift-log/redesign-duo/ (keep the trailing slash)

This is the second preview, to compare with [`redesign/`](https://jarvis-kanvis.github.io/lift-log/redesign/). It is a clickable prototype with sample data: Wednesday 3 February 2027, week 6 of 13, leg day missed on Tuesday. The lifts sit close to Hamza's real level, but the numbers are made up because this repo is public. Everything resets on reload.

**Quick tour:** tap START → Log set → `···` → "Skip ahead to the last set" → Log set → Finish workout → Continue. Then reload, tap "Lower and abs" under the big button, and try "Can't train today?".

## How it differs from `redesign/`

| | `redesign/` | `redesign-duo/` |
|---|---|---|
| Home | Today's session as a list, with week, note and targets | One path, one glowing START, three small numbers |
| Tabs | Today, Plan, Progress, History, Coach | Path, Progress, Coach, You |
| Missed day | A note explains it | You see the session slide up the path |
| Motivation | The V fills with sessions | Streak, XP, 13 levels, muscle levels, badges |
| Workout | Progress segments, reason in a sentence | Each set fills the bar and pays XP; the reason is one short tag |
| Finish | Summary with the V | Level, streak and week move, then the path advances |

Both share the photos, the plate drawing, the plan logic and the lime accent.

## The game, and why it's honest

Three things are counted separately, so none can fake another.

**1. XP is the work you planned and did.**

| What | XP |
|---|---|
| A planned set in its rep range | 5 |
| A planned set that falls short | 3 |
| A planned cardio minute | 1 |
| Finishing the whole session | 20 |
| Extra sets, warm-ups and records | 0 |

- XP is worked out from the saved sets. Fix a set and its XP changes; delete it and the XP goes.
- Extra sets pay nothing, so there's no reason to add junk volume.
- **Records pay nothing on purpose.** XP should never be a reason to load a bar you're not ready for. A planned lighter day pays the same as a heavy one.

**2. Levels are the V.** There are 13 levels, one per row of the V, at 500 XP each. A full week is 515 XP, so a level is about one full week, and finishing the plan is what fills the V. In the sample, two missed sessions mean a perfect finish lands on 6,440 of 6,500 XP. The V-taper screen says so, and says one catch-up session closes the gap.

XP can't prove your body changed. The same screen therefore has "Is it working?" with shoulder, back and chest strength and waist.

**3. Muscle levels are strength.** One level is 5% stronger than day one. Only heavier weight or more reps move them. The live app uses 2.5% steps; on light cables that gave level 23 within five weeks, which means nothing.

**Streak: sessions in a row, not days.**

- Finishing a session adds 1.
- Planned rest is frozen: the snowflakes on the path.
- A missed day is frozen too, while the session still fits in the week.
- It goes back to 0 only when a week ends a session short.
- Stopping before half the sets keeps the XP, but the streak holds instead of growing.

A daily streak would punish rest, which is when muscle grows.

**Badges** are ten real milestones, such as a first record, a full week, a 70 kg squat or 2 cm off the waist. Each shows its true progress.

**Left out:** hearts, gems, leagues, random rewards, guilt messages and countdown offers.

## Where everything went

| Tab | What's inside |
|---|---|
| **Path** | The 13 weeks. Tap a session to see or start it. The streak, level and week numbers each open their detail |
| **Progress** | Strength headline and body map, then V-taper, muscles, lifts, records, waist and weight |
| **Coach** | A verdict and one fix. Full review, stalled lift and sync sit one tap below |
| **You** | Badges, plan and gym days, history, cardio and abs, exercises, routines, daily targets, settings |

## Screen by screen

- **Path.** It climbs: past below, future above, and it sways wider as the weeks go, from narrow waist to wide shoulders. It opens on today. Only this week has labels. If you scroll away, a "Today" button brings you back.
- **Path states.** Lime with a check is done, big and glowing is today, blue snowflake is rest, dashed is missed, dim is ahead. Each has its own icon, so colour is never the only signal. Tape-measure stops at weeks 3, 6 and 9 are waist check-ins.
- **Session preview.** Tap the name under START for the lifts and targets. "Can't train today?" lives here, not on home.
- **Workout.** Already filled in, so a set done as planned is one tap. A +5 flies to the counter, the bar fills and rest starts in a strip that is always there, so no button moves under your thumb. Tap a finished set to fix it. Body-weight lifts show the photo large, since there's no bar to load.
- **Finish.** One screen: XP, streak, week and the V filling. True records get a lime badge and a short glow. Then the path moves on.
- **Progress, Coach, You.** One headline, then plain rows showing their current value, so you often don't need to open them.

## Look

- Lime means do this, or done. Blue is rest, orange is the streak, and red only deletes.
- Buttons and path stops have a thick lower edge and press down, like a key.
- Rounded system type for words and Barlow Condensed for numbers. On phones without the rounded font, words fall back to the normal system font.
- Dark and light follow the phone. Most motion is 200–300 ms; the finish and the path move run a little longer. All of it is off with Reduce Motion.

## Judgement calls

- **START is in capitals**, against our own playbook, because the brief asked for it. It is the only one.
- **The path climbs**, where Duolingo's scrolls down, because the V is narrow at the bottom.
- **START skips the preview.** One tap to the first lift; the preview is one tap away for when you want it.

## Shown but not wired up

Pounds, daily goals, export and import, editing exercises and routines, creating exercises, swapping an exercise, changing plan or goal. Tapping them says so.

## If approved

XP, levels, streak and badges can all be worked out from the log the app already saves, so past workouts would count from day one with no change to the data. The path uses the existing plan engine. The coach review still needs a way back from the Mac mini to the phone, as in the first preview.

## Checks

`node redesign-duo/test/run.mjs webkit|msedge|desktop [--part=play|detail|edge] [--shots]`

It plays the whole flow and checks XP, streak and level sums, editing and deleting sets, moving a day, stopping early, a 360 pt phone, tap-target size, Reduce Motion, and opening where the live app is already installed. Playwright only: not yet tried on a physical iPhone.
