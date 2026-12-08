# Ripe

A sourdough starter and bake app: track the starter's weight, log feeds with a ratio, get reminders before the jar goes hungry, keep recipes, run a bake log with step reminders, and do the dough maths.

Everything is stored on the device — no account, no server. Starter settings has **Export backup** (one JSON file, through the Android share sheet) and **Import backup**, which runs the file through the same normalization an app update uses so an older save still opens.

## What's inside

- **Starter** — weight on hand, hydration, and a feeding rhythm for each place the jar lives: 12 h on the counter, a week in the fridge. The ring counts down to the next feed on whichever rhythm applies now, and the reminders say where the jar is.
- **Feedings** — log keep / flour / water / discard with presets (1:1:1, 1:2:2, 1:5:5, 1:10:10, custom), say whether the jar goes back on the counter or into the fridge, see the new weight, and keep a by-day timeline with weekly stats. Name your jars and weigh them empty in settings: the feed sheet then takes a scale reading for the full jar and subtracts the jar for you.
- **Bakes** — start a bake from a recipe, or plan one: pick when you mix and how long the cold retard, and it lays every step forward from there — when to feed the starter, when the dough goes in the fridge, when it goes in the oven and when it comes out. Give it the dough and kitchen temperatures and it estimates the bulk ferment against the recipe's own time, with one tap to stretch the schedule to that estimate (the retard and the bake keep their lengths). Every step gets a time and, if reminders are on, a notification with Done and Snooze buttons on it. Open the bake and the top card is the step you are on: a countdown that ticks every second, what follows it, and one button to tick it off. Rate the loaf, keep notes.
- **Recipes** — eight built-in formulas (country loaf, batard, sandwich, focaccia, pizza, baguettes, rye, discard crackers) plus anything you write or import. Each has baker's percentages, a flour blend, the oven time and temperature, and a schedule in minutes from the start; "Bake this" turns a recipe into a live bake log. A batch picker (½× to 3×) scales the amounts and is saved with the recipe, so the planner weighs out the same levain build and dough while the schedule stays as written. Built-ins live in `src/data/recipes.ts` with fixed ids, so an upgrade adds new formulas to an existing install without duplicating or resurrecting the ones you deleted.
- **Fahrenheit first** — every recipe ships with the numbers a US oven dial has (475 °F, 450 °F, 400 °F) and temperatures are stored in Fahrenheit; picking Celsius in the starter settings converts them for display, and saved values are never rewritten. Notes read the same way: "internal 205 °F" shows as 96 °C in a Celsius kitchen.
- **Calculators** — dough (target weight → flour, water, levain, salt, plus a levain build), feed ratio (from kept starter or to a target weight), hydration (current %, or water needed to hit a target), bulk timing by temperature, and water temperature to hit a dough temperature.

## Updates

Ripe updates itself from this repository's GitHub releases. On launch it asks `https://api.github.com/repos/<repo>/releases/latest` for the newest tag, compares it with the version the installed APK declares (not a hardcoded string), and if the tag is newer shows a prompt under the header. **Update now** downloads the release's `.apk` asset into the app cache and hands it to Android's package installer through `UpdateInstallerPlugin.java`; on Android 8+ the first update also needs "install unknown apps" for Ripe, and the plugin opens that system screen when it is missing.

The repository is public because the check runs without a token — never embed a token in the app. Point a build at a fork with `VITE_UPDATE_REPO=owner/name`. Publishing a release is:

```bash
./gradlew assembleRelease
gh release create v1.18 android/app/build/outputs/apk/release/app-release.apk#ripe-1.18.apk \
  --title "Ripe 1.18" --notes "..."
```

Release signing lives in `android/keystore.properties` and `android/app/*.jks`, both untracked. Without them the release build is unsigned; keep the keystore — an update only installs over an APK signed with the same key.

## Recipe import

"Import a recipe from a link" sends the URL to a small server endpoint that fetches the page, reads the JSON-LD `Recipe` it publishes and returns it as JSON, because a WebView cannot read another site's HTML. The endpoint is `site/worker.js` at `/import`, deployed alongside the download page.

The address the app uses lives in one place, `src/lib/config.ts`, and is set at build time:

```bash
VITE_IMPORT_ENDPOINT=https://example.com/import npm run build
```

The value must be an absolute `http(s)` URL; anything else falls back to the deployed reader with a console warning. What the endpoint returns:

```json
{
  "name": "Beginner's Sourdough Bread",
  "description": "…",
  "ingredients": ["500 g bread flour", "…"],
  "steps": ["Mix the flour and water…", "…"],
  "style": "Bread",
  "source": "https://example.com/the-recipe"
}
```

Errors come back as `{ "error": "message shown in the app" }` with a 4xx/5xx status. The reader is deliberately narrow: public `http(s)` pages only, one page per call, redirects followed only while they stay public, 2 MB cap, 12 s upstream timeout, and a 15 s client-side deadline. It is rate limited to 12 imports per caller and 240 per edge per 10 minutes, with a 10-minute cache so repeat imports of the same link do not hit the source again. The limits are in-memory per isolate, which is enough for a download page rather than a public API.

## Run it in a browser

```bash
npm install
npm run dev
```

## Build the Android app

The app is a Vite web app wrapped with Capacitor, so it installs as a normal Android app and schedules real local notifications.

```bash
npm install
npx cap add android     # once, generates the native project in ./android
npm run sync            # builds the web app and copies it into android/
npm run android         # opens the project in Android Studio
```

Then build/run from Android Studio, or from the command line with a JDK and the Android SDK installed:

```bash
cd android && ./gradlew assembleDebug   # app/build/outputs/apk/debug/app-debug.apk
```

Notes:

- Android 13+ needs the notification permission. The plugin requests it when you switch reminders on; if you build a release, the `POST_NOTIFICATIONS` permission from the plugin's manifest is merged automatically.
- Grant the exact-alarm permission if your device restricts scheduled alarms; reminders are scheduled with `allowWhileIdle`.
- The web build in `dist/` is plain static files, so it can also be served as a PWA (`npm run build && npm run preview`).

## Layout

```
src/
  App.tsx              shell, navigation, actions, reminder scheduling
  screens/             Home, FeedLog, Bakes, Recipes, Calculators
  components/          UI primitives and the feeding sheet
  lib/calc.ts          all bakery maths
  lib/derive.ts        next feed, agenda, stats
  lib/notify.ts        native + web notifications
  lib/store.ts         localStorage persistence and seed recipes
```
