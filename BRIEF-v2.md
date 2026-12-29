# Lift Log v2 brief (Hamza, WhatsApp 8 Dec ~10:30)
App: ~/gym-lite/index.html, single static page, live at https://jarvis-kanvis.github.io/lift-log/ (repo jarvis-kanvis/lift-log, GitHub Pages, push to main = deploy, ~1 min). Hamza uses it on his iPhone in Safari.

Hamza's feedback, word for word: "A lot of exercises are missing and the UI UX usability is very off. Primarily because it's supposed to be a mobile app mimicking but that makes it feel off. Can you add all other exercises and improve UX?"
His earlier screenshot shows it inside Safari with the browser bar showing, and the logging sheet covering the page.

Context: he parked the big Flutter gym app (~/gym-app) as too detailed. He wants SIMPLE: log reps + weight per exercise each day, history saved, Apple-Fitness-style daily rings, full-body muscle list showing what he isn't targeting, plus cardio. Keep that scope. Don't bring back the old app's complexity.

## Do
1. **All exercises:** use the whole free-exercise-db (yuhonas/free-exercise-db, Unlicense, ~870 exercises; /tmp/fedb/ex.json or the repo's dist/exercises.json). Map its primaryMuscles/secondaryMuscles to our muscle list, and include cardio and stretching sensibly. Search must be instant, with filters by muscle and equipment, and recent/favourite exercises first. Load images lazily from jsDelivr (cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/...) or self-host thumbnails. Keep the attribution line.
2. **Make it feel like a real phone app, not a website pretending to be one:**
   - a proper PWA: manifest, apple-touch-icon, display standalone, plus a service worker for offline, so that from the Home Screen it opens with no Safari bar; show a one-time "Add to Home Screen" hint when it's running inside Safari
   - native-feeling navigation: push screens instead of stacked sheets where that fits (exercise → log sets), a large-title header, 44pt tap targets, no layout jumps, the number keypad for inputs, a steppers or quick +/- for weight and reps, prefilled from last time
   - logging a set should take 2 taps; show a rest timer after a set
   - the safe areas, the bottom bar and the FAB must never cover content
   Judge every screen by "would a gym-goer want to open this?" Follow ~/azmuth/knowledge/ux-playbook.md and ux-checklist.md (Hamza's rules). Hamza dislikes text-heavy, dashboard-like UIs and wants it alive: motion, feedback, haptics where Safari allows. Take inspiration from real shipped apps (Apple Fitness, Hevy, Strong), but the code and art must be original.
3. **Keep his data:** the localStorage key liftlog.v1 and its shape must keep working; migrate if you change the format.
4. **Test:** use Playwright WebKit with the iPhone 15 device profile (install webkit if it's missing), and Edge too. Cover the logging flow, search, the body view, history, offline reload and the PWA manifest. Zero console errors.

## Deliver
Push live. Put 3-4 phone screenshots plus a short screen recording (mp4, under 16 MB) of the main flow (open → find exercise → log 3 sets → rings fill → body view) into ~/azmuth-bridge/out/liftlog-v2/. Then run azmuth-report "lift-log v2 live: <summary>". Work autonomously. Aim for about 1-2 hours, and don't ask questions.
