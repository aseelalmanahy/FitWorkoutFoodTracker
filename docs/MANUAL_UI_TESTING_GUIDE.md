# Manual UI testing guide

**How to try FitWorkoutFoodTracker yourself, through its real screens.** Sign in with one of the two permanent accounts, `me@fit.test` or `wife@fit.test`. The earlier demo account is retired (CR-0036): where an older section says "the demo account", use one of these, and expect your own data rather than the figures it gives. This guide holds no passwords.

Phones get a bottom bar. From 768 px a wider column, and from 1024 px a side bar with content up to 1200 px. Try it at more than one width.

## Starting the application

**There is one local application: http://localhost:3400** (ENV-01, 2026-11-09). It runs the build in the one project folder, `FitWorkoutFoodTracker`, on `fitdb_test`, with the two permanent accounts and the live USDA and Open Food Facts services. Paid AI is off. Earlier ports (3000–3003, 3401, 3402) are retired; their folders and databases are kept.

To start it, in PowerShell. Leave the window open; Ctrl+C stops it:

```powershell
cd $HOME\Desktop\FitWorkoutFoodTracker
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
npm run local
```

Before starting, it checks, only reading: the build is newer than the code; `fitdb_test` has exactly this code's migrations; both permanent accounts exist; the USDA key is in `.env.test`; and USDA and Open Food Facts answer. It never migrates, creates an account or adds data: if a migration is missing, it refuses and says which. It prints no password or key. **If the window was closed without stopping it,** this stops whatever is on port 3400:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3400 | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

**After new code arrives in that folder,** stop it, run the build in step 1 below, and start it again. The steps below are the same thing written out (`npm run local` runs step 2).

In PowerShell, from the repository root. **Don't run `npm run dev` at the same time:** it overwrites the production build these steps need. It also reads `.env` rather than `fitdb_test`, so your accounts aren't there.

**1. Once, and again after changing branches or code. Stop the app first with Ctrl+C,** as Windows won't let Prisma replace a file the running app is using:

```powershell
$env:DATABASE_URL = "postgresql://none:none@127.0.0.1:1/fitdb_test"
node node_modules/prisma/build/index.js generate
if ($LASTEXITCODE -eq 0) { node node_modules/next/dist/bin/next build }
if ($LASTEXITCODE -ne 0) { "This stopped with an error. Is the app still running?" }
Remove-Item Env:DATABASE_URL
```

That address is deliberately a closed port, so building reaches no database.

**2. To run it. Leave this window open, and press Ctrl+C to stop:**

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
node --env-file=.env.test scripts/demo-server.cjs --confirm=fitdb_test
```

Wait for `Running at http://localhost:3400, verified on fitdb_test`, and use the address it prints. If port 3400 is taken, it refuses: stop what's using it.

**3. Open that address in Chrome, Edge or Firefox.** Safari and other WebKit browsers can't stay signed in over plain `http://localhost`, as the session cookie is `Secure`.

## Signing in

Enter the email and password of either permanent account, and choose **Log in**. You go straight to the dashboard, as onboarding is already complete.

Nothing adds sample data to these accounts: what's in them is yours. `demo-account.cjs --populate` refuses to make the retired demo account again.

## What was in the demo account (retired)

| Area | Demo data |
|---|---|
| Profile | FitWorkoutFoodTracker Demo, born 1992, 5 ft 10 in, pounds and feet, goal of fat loss, target of 172 lb |
| Plans | Upper Body A, Lower Body A, Upper Body B, Lower Body B |
| Schedule | Monday, Tuesday, Thursday and Saturday. Wednesday, Friday and Sunday are rest days |
| Workouts | Finished workouts from September 12, 2026, with weights rising. Now and then a workout is missed |
| Nutrition | Most days from October 24, 2026, with two targets. Today has breakfast and lunch only |
| Weight | Most days from September 12, 2026, trending from about 190 lb to 183 lb |
| Gyms (only with the multi-gym migration) | City Gym (barbells, dumbbells, machines, cables, bodyweight; named machines "Lat pulldown station" and "Plate-loaded leg press") and Home gym (dumbbells, cables, bodyweight, bands). Workouts from October 19, 2026 are at a gym: Upper Body B at home, the rest at City Gym. The first Upper Body A from then has a swap: two bench sets, then dumbbell bench press. Earlier workouts have no gym |

All of it is made up for demonstration. **The foods aren't a nutrition reference.** Their names end in "(demo)".

## Phase 1: accounts, plans and workouts

| # | Where | Do this | What should happen |
|---|---|---|---|
| 1.1 | Login page | Enter a wrong password | "Incorrect email or password", and you stay on the page |
| 1.2 | Login page | Enter the right password | The dashboard opens |
| 1.3 | Workouts → This week | Look at it | Today's plan, or Rest, with finished days marked Done |
| 1.4 | Workouts → My plans | Open **Upper Body A** | Its exercises, with sets, reps and target weights |
| 1.5 | Workouts → This week → Edit | Look at it, or change a day | Plans by day, and "Rest day" for Wednesday, Friday and Sunday |
| 1.6 | Workouts → My plans → **Start** on a plan | Enter a weight and reps, and tap the tick | The set is saved, and a rest timer starts. "Previous" shows the last workout's sets |
| 1.7 | While logging | Tap **Finish** | It asks you to confirm, then opens the finished workout, with **Repeat this workout** |
| 1.8 | Finished workout | Tap **Repeat this workout** | A new workout opens, with the same exercises and no sets yet |
| 1.9 | While logging | Tap **Discard workout** | It asks you to confirm, and removes that workout |
| 1.10 | Workouts → History | Open a workout | Its sets, volume and time |

**Try these errors:** tap **Finish** with no sets logged, and you're told to log at least one. Starting a workout and logging a set on a very slow connection, then tapping **Finish** straight away, says a set is still saving.

## Phase 2: nutrition

| # | Where | Do this | What should happen |
|---|---|---|---|
| 2.1 | Nutrition | Look at today | Breakfast and lunch, with calories and macros against the 2,150 kcal target |
| 2.2 | Nutrition → the arrows at the top | Go back a day | That day's meals |
| 2.3 | Nutrition → add food → search "banana" | Look at the results | Your demo food, and live USDA results (on http://localhost:3400; an older stand-in setup showed a "Test data" note instead) |
| 2.4 | Add food → pick a food | Save it | It appears in that meal, and the totals rise |
| 2.5 | Nutrition → Targets | Look at it | The current target, with carbs worked out from the rest |
| 2.6 | Nutrition → History | Look at this week | Daily calories against the target, and weekly averages |
| 2.7 | Nutrition, at `/nutrition?date=2026-10-28` | Look at that day | Only an unmeasured food: **a dash, not 0,** for calories and macros |
| 2.8 | Nutrition → History | Find a day marked "incomplete" | Its totals include only what its foods report. It isn't called below target because of that alone |

**Try this error:** enter a target with very few calories for the protein and fat, and see what it says.

## The review environment: real data, real food databases

**Retired (ENV-01, 2026-11-09).** Use http://localhost:3400 instead. `fitdb_review` and its folder are kept, not deleted, and not started. This section is kept for history. It ran the redesigned app on its own database, `fitdb_review`, with the real USDA FoodData Central and Open Food Facts services. What you enter is kept, including across restarts. It's in its own folder, `FitWorkoutFoodTracker-review`, beside this one, and doesn't affect the demo on port 3000 or 3001.

| | |
|---|---|
| Address | http://localhost:3002 (only this computer can reach it) |
| Your account | Email and password in `FitWorkoutFoodTracker-review\review-account.local.md`, which Git ignores |
| Database | `fitdb_review`, on this computer. Never `fitdb` or `fitdb_test` |

**To start it,** in PowerShell. Leave the window open; Ctrl+C stops it:

```powershell
cd $HOME\Desktop\FitWorkoutFoodTracker-review
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
node --env-file=.env.review scripts/review-server.cjs --confirm=fitdb_review
```

Wait for `Running at http://localhost:3002`. **If the window was closed without stopping it,** this stops whatever is on port 3002:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3002 | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

**First time:** sign in, then fill in your profile, as a new user would. Your account starts empty: no workouts, food or measurements.

**What's real here, and what isn't:**

| | |
|---|---|
| Real | Workouts, notes, food logging, targets, weight, history, charts, export, deletion, all stored in `fitdb_review`. USDA and Open Food Facts searches, product details and barcode lookups, live |
| Limits | Open Food Facts allows each person **4 searches a minute** (10 for the whole app). Typing a long word can use several, and the app then says so. USDA allows 20 a minute. Results are the providers' own, with their order and gaps |
| Not available | Photo label scanning and meal photos (paid AI, off). Sign-up, and password reset by email (no email service). Ask for a new account if a password is lost |

**One real password-reset email (journey G), once C1 and C2 are approved.** With the three mail settings from C1 in `.env.review`, restart the review server, then create the one test account at an inbox you control. It has no known password, so only the emailed link opens it:

```powershell
cd $HOME\Desktop\FitWorkoutFoodTracker-release
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
node --env-file=.env.review scripts/review-account.cjs --mail-tester --email=<your address> --confirm=fitdb_review
```

| # | Do this | Passes when |
|---|---|---|
| G.1 | On the review server, **Forgot password**, with that address | The page says the same as for any address. The email arrives within a few minutes (if in spam, note it), from your `MAIL_FROM` |
| G.2 | In the email, **Show original** | SPF and DKIM both say pass |
| G.3 | Open the link | The reset page of the review server's own address (`http://localhost:3003`, or the tailnet name if started with `--origin`) |
| G.4 | Set a new password, then sign in with it | Sign-in works with the new password only. A second "password changed" email arrives |
| G.5 | Open the same link again | It's refused: a link works once, for 60 minutes |
| G.6 | **Forgot password** with an address that has no account | The same answer on screen, and no email |

## UX-01: food search, layout, design and notes

UX-01 is part of the build on http://localhost:3400; the separate preview below is retired (ENV-01). On `feature/ux-reliability-redesign`. To try it without disturbing the demo on port 3000, build and run it from its own folder, `FitWorkoutFoodTracker-ux`, beside this one, with the same two steps above and `--port=3001`, and with `--env-file=..\FitWorkoutFoodTracker\.env.test`, as `.env.test` stays in this folder only.

**After A1 (this computer only).** The UX-01 preview keeps its own build, but is served by the release folder's launcher, which listens on this computer only. Stop the old preview on 3001 first, then:

```powershell
cd $HOME\Desktop\FitWorkoutFoodTracker-release
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
node --env-file=..\FitWorkoutFoodTracker\.env.test scripts/demo-server.cjs --confirm=fitdb_test --port=3001 --app-dir=..\FitWorkoutFoodTracker-ux
```

It says `Running at http://localhost:3001 (127.0.0.1 only) from …FitWorkoutFoodTracker-ux`. The demo on 3000 is the same, with `--port=3000` and `--app-dir=` the folder it's served from now.

| # | Where | Do this | What should happen |
|---|---|---|---|
| X.1 | Login page, on a wide window | Look at it | A slate brand panel on the left, the same form on the right. On a phone, a small header above the form |
| X.2 | Add food, before typing | Look under the search box | "Type at least 2 characters to search", and what the chosen source means. Recent foods are listed |
| X.3 | Add food | Search **large egg** | Since BUG-02 (2026-11-10), the made-up "(demo)" foods are no longer offered in search. A custom food you make yourself with the serving "1 large" is found by it |
| X.4 | Add food | Search **egg**, then choose **USDA foods** | "No USDA results for "egg"", "Found in My foods (1)", and **Show all sources**, which brings it back |
| X.5 | Add food | Search **banana**, then try each source | Each source shows only its own results, with its count on the chip. The test-data note is shown |
| X.6 | Add food | Search **eggs** or **oatmeal** | Nothing found, and it says so plainly: the demo has no such records |
| X.7 | Add food → a USDA egg, or your own custom food | Choose 2 servings, and add it | The sheet shows the serving, and logging adds it to the meal. ("(demo)" foods are no longer offered: BUG-02) |
| X.8 | Every page, at 1440, 820 and 390 px | Look at it | Side bar on desktop, bottom bar below that. No sideways scrolling |
| X.9 | Progress → an exercise, and Progress → Weight log | Look at the charts | Muted slate charts with a legend. Improved, Matched and Down keep their icons and words |
| X.10 | Nutrition → History | Look at the charts | Calorie bars with a dashed target, and the trend with protein dashed |
| X.11 | While logging a workout | Tap **Add a note on how it felt** on an exercise, type, then **Done** | The note shows on that exercise. "Saved" confirms it |
| X.12 | While logging | Type in **Workout notes**, then Finish | The finished workout shows "Exercise note" on that exercise and "Workout notes" for the session, read-only |
| X.13 | Profile → Units, and a dark-mode system setting | Switch | Everything stays readable in light and dark |

**Logging food or finishing a workout adds rows to the demo account,** as using it always has. Nothing else changes in the demo data.

## Release completion: the candidate build on port 3003

On `feature/release-completion`, in the folder `FitWorkoutFoodTracker-release`. **It runs beside the stable review server, on the same database and with your same account,** so what you enter in either appears in both. Port 3002 keeps running the earlier, stable build. Nothing here changes the database's structure.

```powershell
cd $HOME\Desktop\FitWorkoutFoodTracker-release
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
$env:LABEL_OCR = "local"
$env:MEAL_RECOGNITION = "local"
node --env-file=.env.review scripts/review-server.cjs --confirm=fitdb_review --port=3003
```

Wait for `Running at http://localhost:3003`. **Meal photos need their model once:** if the start is refused with "the model file … is missing", run `node scripts/meal-model-fetch.cjs` in the same folder first (about 150 MB, checked against recorded hashes).

**If it says port 3003 is already held,** it names the process and whether it's this folder's own server left running. Stop only that one with `node scripts/review-server.cjs --stop --port=3003`: it refuses anything else, including the stable server on 3002, which belongs to another folder. **Sign in once on each port:** both are `localhost`, so they share a sign-in cookie; signing out on one signs you out on the other.

| # | Where | Do this | What should happen |
|---|---|---|---|
| R.1 | Add food | Type **eg**, then **egg** | With 2 letters, only My foods is searched, and it says "Type 3 or more characters to search USDA and packaged foods too". With 3, USDA and packaged foods are searched too, once you stop typing |
| R.2 | Add food | Search **egg**, **banana**, **beef**, **greek yogurt** | Plain, raw foods near the top: "Egg, whole, raw", "Banana, raw", "Beef, ground, raw". Results are the providers' own records |
| R.3 | Add food | Search the same word twice within a minute | The second answer is immediate, from the app's short-lived cache, and doesn't use your Open Food Facts allowance |
| R.4 | Add food | Search a barcode, for example **3017620422003** | One packaged product (Nutella), with its own per-100 g values. A code that doesn't exist finds nothing, and says so |
| R.5 | Nutrition → Add → **Scan label** (bottom bar, next to Scan barcode) | Photograph or upload a clear, straight nutrition label, Continue, then **Use this** | In a second or two, the review screen. It says the values were read **by text recognition on this server**. Nothing leaves this computer |
| R.6 | The review screen | Compare every number with the label | Each is either exactly what's printed or empty with a reason. **A number that's different from the label is a defect: please report it with the photo.** The product name is empty for you to type |
| R.7 | The review screen | Correct a value, type the name, check the confirmation, save, then **Add to diary** | The food is saved once, then logged like any of your foods |
| R.8 | Nutrition → Add → **Identify foods in a photo** | Upload a photo of one dish (a pizza, a bowl of pho), then **Identify foods** | In about a second: up to three guesses as buttons, marked **Experimental**, most likely first. **The name box is empty** and there's no **Find this food** yet: nothing is searched until you pick or type. No amount or calorie appears anywhere |
| R.9 | The guesses | Pick the right guess (or type the food and press **Use this name**), then **Find this food**, choose a meal and a food, type how much you had, and add it | Only the name you picked or typed is searched. The food's values come from the record you chose, for the amount you typed. Anything else on the plate: **Add a food the AI missed** |
| R.9b | A dish it doesn't know (pierogi, jollof rice) | Upload it | Wrong guesses or none: type the food yourself. Nothing is filled in either way |
| R.10 | Identify a meal | Upload a photo with no food (a document, a room) | It says it found no food, rather than naming a dish |

**What to expect from label reading (2026-11-10, round 8):** it's ordinary text recognition on this server, not AI.

**How it reads:**
- It straightens a tilted label and removes a table's lines.
- It reads the label several ways: at two or three sizes, without the lines, in black and white, and each nutrient line on its own.
- **A number is filled in only when at least two readings agree on it**, and no other number was read as often. The rest are left empty, with a reason.

**Measured:**
- **On your Real Good Foods photo:** 6 of 7 values filled in (5 servings, 170 kcal, protein 23 g, carbohydrate 5 g, fat 6 g, fibre 1 g), none wrong. Type the serving size (112 g).
- **On 40 new photos it was never adjusted on** (Open Food Facts, every value checked by eye by an independent annotator):
  - **38 of 217 printed values read right, none wrong.** The previous reader managed 18.
  - 28 of 38 legible labels recognized.
- **It still leaves most values for you.**

**Hardest cases:**
- curved bottles and jars;
- small panels on a whole package;
- glossy or blurred print;
- fonts where "g" looks like "9". Those values stay empty rather than risk a wrong number.

It never fills in a value it couldn't read.

**What to expect from meal photos:**
- **How it guesses:** the model compares the photo, and five parts of it, with a list of 116 dishes and foods. It shows up to three guesses for the main dish, and sometimes another food it saw in part of the plate, all marked **Experimental**. Nothing is filled in or searched until you pick a guess or type the food.
- **Measured on 116 new photos (2026-11-10):**
  - **Single dishes it knows:** the right dish was among its guesses for all 25 it named.
  - **First guesses:** right for 30 of 36.
  - **Meals with no guess:** 31 of 87.
  - **Dishes it doesn't know** (22 photos): no guess for 14, wrong guesses for 8.
  - **Non-meals:** 3 of 28 still got a guess.
- **It can't count or weigh:** you choose the foods and amounts.

**On your phones (not yet possible):** once Tailscale is approved and installed (tracker section 2j, group E), start the server with `--origin=https://<your-pc>.<your-tailnet>.ts.net` and open that address on the phone. The server stays on this computer only; Tailscale carries it to your own signed-in devices. While `--origin` is set, use that address on this computer too.

**Before E1, know this:** Tailscale's HTTPS certificate is public. Every certificate is published in Certificate Transparency logs, so the names `<your-pc>` and `<your-tailnet>` become publicly searchable, though the address stays reachable only from your own signed-in devices. Choose a machine name you don't mind being public. Device setup: Tailscale on this PC, the iPhone and the Android phone, all signed in to the same personal tailnet; MagicDNS and HTTPS certificates turned on in the Tailscale admin page; `tailscale serve --bg 3003` on this PC. Use review tester 2's account on the phones, not your own.

| # | iPhone, Safari | Android, Chrome | Passes when |
|---|---|---|---|
| H.1 | Open the address | Same | It loads with a padlock and no certificate warning |
| H.2 | Sign in | Same | The dashboard appears |
| H.3 | Close Safari completely, reopen the address | Close Chrome completely, reopen | Still signed in |
| H.4 | Nutrition → Scan a label → **Take photo** | Same | The phone asks for camera permission once, and the camera opens. Refusing it leaves the photo library choice working |
| H.5 | Choose a photo from the library (iPhone photos are HEIC) | Take a photo with the camera (JPEG) | It's accepted, and the label review appears (read on the server, as the screen says) |
| H.6 | Log a food from search, with a serving | Same | It appears in today's meal, with totals that add up |
| H.7 | Start a workout, log two sets, add a note, Finish | Same | It appears in history with its sets and note |
| H.8 | Every page, upright and sideways | Same | Nothing is wider than the screen; the bottom bar is reachable |
| H.9 | Sign out, then press Back | Same | You stay signed out |
| H.10 | From a phone not on your tailnet (Wi-Fi off, mobile data, Tailscale off) | Same | The address doesn't open |

Browser emulation on this computer (WebKit at phone size through a local HTTPS stand-in) passed the app's side of this, but **H.1 to H.10 only count when done on the real phones.**

## Phase 3: photo features, unavailable here

**Scan a label and Identify a meal need a paid AI service, which is off here,** so don't expect results from them. The add-food screen hides the link to scanning for that reason. They were tested against a local stand-in.

## Phase 4: account, privacy, weight and goals

| # | Where | Do this | What should happen |
|---|---|---|---|
| 4.1 | Today | Look at the goal card | "Trend" in pounds, and how far it is above your goal of 172 lb, with no prediction or praise |
| 4.2 | Progress → Weight log | Look at it | The trend, the change since about four weeks ago, a chart with a dot for each weigh-in, and the entries |
| 4.3 | Weight log | Enter a new weight for today | It says you've already logged today, and that saving replaces it. Saving does |
| 4.4 | Weight log | Enter 20 lb, or 700 lb | It's refused, with the allowed range, and nothing changes |
| 4.5 | Weight log | Delete an entry | It asks you to confirm, and removes that entry |
| 4.6 | Progress | Look at the list | Exercises marked Improved, Matched or Down |
| 4.7 | Progress → an exercise | Look at it | A chart, personal records, and every session |
| 4.8 | Profile | Tap the chosen goal, and save | The goal clears. It's optional, so the dashboard asks instead of comparing |
| 4.9 | Profile | Change units to kg / cm, and back | Weights across the app change units |
| 4.10 | Profile → your account and data | Download my data, with the password | A JSON file with your profile, workouts, food log, targets and weight log |
| 4.11 | `/privacy` and `/terms` | Open them | Each is public, and marked as a draft with its version |
| 4.12 | Profile → Log out | Do it | You're signed out. Going to `/dashboard` returns you to the login page |

**Please don't use Delete my account on the demo account.** It works, and removes everything. Populating again would rebuild the demo data from the same password, but your own additions would be gone.

**Not available here:** signing up a new account (registration stays closed while the notice is a draft, and no real email is sent), and password-reset emails.

## Multi-gym, exercise swaps and package photos

**On `feature/multi-gym-exercise-alternatives`. This build needs two migrations the owner hasn't approved yet:** `20261108120000_feedback` (MIG-FB) and `20261109120000_multi_gym` (MIG-GYM). `fitdb_test` has neither. Without them, the workout pages of this build fail there. Until you approve applying them to `fitdb_test`, use the preview on the disposable test database described in the session report, which has both. After they're applied, `demo-account.cjs --populate` adds the gyms. It says `Multi-gym rows skipped` when the migration isn't there.

| # | Where | Do this | What should happen |
|---|---|---|---|
| MG.1 | Workouts → Gyms (under "Training at") | Add "Hotel gym". Then add "hotel GYM" | The first is added. The second is refused: you already have a gym with that name |
| MG.2 | Gyms | Rename Hotel gym, and tick Dumbbells and Bodyweight | The name changes. Each box changes as you tap it, and stays after a reload |
| MG.3 | Gyms → Hotel gym | Add a machine "Smith machine", type Machines | It's listed under Machines. Remove it: it goes. A machine that workouts used can't be removed |
| MG.4 | Workouts | Choose "Training at: City Gym", then Start Upper Body A | The workout's header shows City Gym. You can change it there during the workout |
| MG.5 | The workout | Log two sets of Barbell Bench Press, then Swap exercise | A list of the same movement (Dumbbell Bench Press, Machine Chest Press, Push-Up), each marked by what City Gym has. Never Cable Fly, a different movement for the same muscle |
| MG.6 | Swap sheet | Choose Dumbbell Bench Press, leave "Also change my plan" off, and swap | The bench press says "Swapped out; its sets are kept", with your two sets. Dumbbell Bench Press follows it, "Swapped in for Barbell Bench Press" |
| MG.7 | The workout | On Lat Pulldown, before logging, choose the machine "Lat pulldown station" | It says it's compared with this machine only, and "Previous" shows only that machine's sets |
| MG.8 | Finish the workout | Look at the summary | "At City Gym", the swap on both exercises, and the machine. Comparisons and PRs are per machine |
| MG.9 | Workouts → Plans → Upper Body A | Look at it | Still Barbell Bench Press: the plan didn't change. Swapping with "Also change my plan" ticked changes that entry only |
| MG.10 | History | Tap City Gym, then Home gym | Only the workouts at that gym. Workouts from before gyms are under All only |
| MG.11 | Progress → Lat Pulldown | Look, then tap "Lat pulldown station" | First the history with no specific machine, then the machine's own sessions and records, each labelled |
| MG.12 | Today → Add food → Scan a barcode → Use a photo | Choose a photo of a package front with no barcode | Its words are read, searched once, and up to five possible products shown with their source. Here, they're marked as test data |
| MG.13 | Package matches | Tap one, then "No, show the other matches", then tap one and "Yes, choose an amount" | Nothing is logged until you choose an amount. The logged values are the product record's, not the photo's |
| MG.14 | Package matches | Change the words and Search, or "Open in food search" | It searches again in the sheet, or opens the usual search with those words. Scan the label and Create my own food stay there |
| MG.15 | Side bar (wide window), welcome page, emails | Look at the name | FitWorkoutFoodTracker everywhere. No "Forge" |

**Not here:** GPS or locations (by design), a shared gym list, and AI suggestions for swaps (alternatives are reviewed movement patterns and your own earlier swaps only).

## UI-02: Progress views

On http://localhost:3400. The Exercise progress cards and badges are meant to look and work exactly as before ([BUG_TRACKER.md](BUG_TRACKER.md) UI-02).

| # | Where | Do this | What should happen |
|---|---|---|---|
| P.1 | Progress | Open it | Three tabs: **Training programs** (selected), **Exercise progress**, **Body weight** |
| P.2 | Training programs | Look at it | Each program with its workout count and last date, then months (the latest open), then each workout's date and exercises, each with a badge. Workouts not from a program are under **Not in a program** |
| P.3 | Training programs | Tap a workout's name, then go back and tap an exercise | The finished workout opens; the exercise opens its progress detail |
| P.4 | Workouts → a program → **Remove from program** on a day, then Progress | Read the confirmation, Confirm, then look | That day's past workouts move to Not in a program, as the note under the list says. (Only on a program you don't mind changing) |
| P.5 | Exercise progress | Look at it | The same cards and badges as before: Improved green, Down orange, Matched blue, Baseline neutral. A card opens its exercise |
| P.6 | Body weight | Tap it | The weight log opens |
| P.7 | Progress, on a phone width | Look at it | All three tabs visible, and no sideways scrolling |
| P.8 | Training programs → a month → a workout date → an exercise | Tap each in turn | The exercise opens in place: its sets, the machine if any, the previous comparable workout with the change in numbers, recent history with each badge as it was then, and **View full exercise chart** |

## UI-03 to UI-08: schedule, active program, management and nutrition dates

On http://localhost:3400, once MIG-ACTIVE is applied. Your existing schedule is **left exactly as it is** until you confirm an active program, and that preview lists every change first. Choose **Cancel** in the preview if you only want to look.

| # | Where | Do this | What should happen |
|---|---|---|---|
| A.1 | Workouts | Look at it | "Choose your active program", and "No active program chosen" under This week. Nothing was chosen for you |
| A.2 | A program → **Set as active** | Look, change a day's weekday chips, then **Cancel** | Each workout with its suggested days; the exact entries that would be removed and added. Cancel changes nothing |
| A.3 | The same, then **Make “…” active** | Confirm | Workouts shows it as **Active program**; This week says "From your active program …" and matches its days |
| A.4 | Weekly schedule (Edit schedule) | Look at it | Each day: the workout's full name, its program and exercise count, and **Change**, **Move**, **Remove**; empty days say Rest day |
| A.5 | Weekly schedule → **Add workout** on a rest day | Look at the chooser | Nothing is selected; **Choose** is disabled until you pick one. Only your active program's workouts are offered, and the page says why |
| A.6 | Weekly schedule | Change one, move one, remove one; then **Discard changes** | "Unsaved changes" while editing; Discard returns to the saved week. Nothing is saved until **Save schedule** |
| A.7 | Weekly schedule, on a phone | Look at it | Names wrap; the three buttons are full-size; no sideways scrolling |
| A.8 | Workouts → an individual plan or a program day → **Delete** | Read it, then **Cancel** | It says which schedule days lose it and that logged workouts stay. Cancel deletes nothing. (Try deleting only a plan you don't need.) |
| A.9 | Workouts → a program → **Delete** | Read it, then Cancel | Its plans stay as individual plans, with their schedule and history; if active, no program will be active |
| A.10 | Weekly schedule → **Add workout** on a rest day | Press Space or an arrow key, then Cancel and open it again | No workout is highlighted or chosen by itself; Choose stays disabled; reopening is empty. **Change** on a day opens with its current workout selected |
| A.11 | Workouts → a program → **Manage** → **Remove from program** | Read it, then **Cancel** | The dialog names the program and says the plan, its exercises, its schedule days and its history are kept. Cancel changes nothing |
| A.12 | The same page on a phone (320 to 390 px) | Look at it | Each name has the row's full width; ↑, ↓, Edit and Remove from program sit on their own row and are easy to tap; no sideways scrolling |
| A.13 | A program → **Set as active** | Look under the weekday chips | "Select one or more days. Select a day again to remove it." |
| A.14 | Workouts, Today, Weekly schedule, and your active program's page | Look at Lower Body B (Mon) and Upper Body A (Wed) | Each screen calls them **Exception**s outside your active program, says nothing changes by itself, and offers how to resolve them. Nothing was changed for you |
| A.15 | Your active program → **+ Add existing workout** (or **Add to this program** on an exception) | Pick a workout and a position, read the message, then **Cancel** | Only individual plans are listed; the message says its schedule stays as it is. Cancel changes nothing. (Confirm only if you want it back in the program) |
| A.16 | Your active program → **Remove from program** on a scheduled workout | Read the two choices, then **Cancel** | "Remove from program and weekly schedule" or "Remove from program, keep it scheduled"; neither is chosen and Remove is off until you pick. Cancel changes nothing |
| A.17 | Start or resume a workout | Look at the top, log a set, type a weight without logging, press **Next ›**, then **Full workout** and back | **One exercise** shows one card with "Exercise 1 of N", the sets planned, Previous/Next and Jump to. Switching keeps the typed weight, the logged set and the rest timer. Your choice is remembered |
| A.18 | During a workout → **Swap exercise**, then **Switch back to …** before logging on the replacement | Look at it | The original is back, with any sets it had. After logging on a replacement, it explains that those sets stay |
| A.19 | Any page → **Feedback** in the bottom bar (phone) or side bar | Then **Back** | Feedback opens; Back returns to the page you were on |
| A.20 | Nutrition → add a food measured in grams → **ounces (oz)**, amount 4 | Look at the total, then Cancel or Add | "4 oz = 113.4 g (1 oz = 28.35 g)" with calories and macros. A drink measured in ml offers ml, not ounces |
| A.21 | Your program's page on a phone (320 px) | Look at the title and the bottom | The full title wraps; nothing is hidden under the bottom bar |
| A.22 | Nutrition → Add food → **Scan a label** | Choose the Realgood photo (the whole back of the bag), then **Use this** | It's read as a label: calories 170 and 5 servings per container are filled in; the other amounts are empty, marked **Couldn't read** (never "Not on label", nor "Not found on photo": they are printed; text recognition couldn't read them; changed 2026-11-10 for review GR-0008), for you to type from the photo. Nothing shows a different number |
| A.23 | Scan a label | Choose a photo that isn't a label (a workout plan, say) | "This doesn't look like a nutrition label…", as before |
| A.24 | Add food (signed in as the demo account) | Search **chicken breast**, **banana**, and look at Recent | Only USDA and Open Food Facts records (and any food you made yourself); no "(demo)" food |
| N.1 | Nutrition → the date in the middle | Pick another day, then **Jump to today** | That day's meals and totals load; Jump to today returns |
| N.2 | Nutrition → History → the period in the middle | Choose a start after the end | It says the start is after the end, and Apply is disabled |
| N.3 | The same, with a valid range of a few weeks | Apply | "Averages for this period", that period's days and chart (labelled by date); the trend still says 8 weeks, with its dates. **Back to this week** returns |

## Known limitations

- **Local only.** One Windows machine, with a local production build, on `fitdb_test`. Nothing is deployed.
- **Not verified on a real iPhone or Android phone.** Browser testing at phone size isn't the same.
- **The privacy notice and terms are drafts,** with no legal review. There's been no clinical review either.
- **Two unexplained one-off test failures are open.** Tracker T-25 (the emailed sign-up link's page) and T-27 (after Finish, the finished page didn't appear). If you see either, please report it.
- **Finished workouts can still be changed by their owner** from a page left open (K-04), and a malformed address can give a bare error on some pages (J-07).
- **Open product decisions** are in `PHASE_4_MERGE_READINESS.md`, including how much evidence a numerical weight change needs (J-05).
- **UX-01's browser suites now run on the release branch,** which contains UX-01's code, against the separate `fitdb_test_isolated`, in Chromium, Firefox and WebKit (including `responsive`: 13 views, 4 widths, 2 themes). The preview on 3001 is UX-01's own build, which those suites don't drive. **Only you can accept UX-01.**
- **The local food stand-in is small.** It has no egg, plain milk or oats, so "eggs" and "oatmeal" find nothing here. That's the demo data, not the real catalogs, which weren't called.

## Reporting a defect

Say which step from this guide, what you did, what you expected, what happened, and the browser. A screenshot helps. **Leave out the password.**

## For each new phase

New features add a section here, and demo data to `scripts/lib/demo-account-data.cjs`. A phase isn't accepted until the owner has tried it and said so. See `DEVELOPMENT_WORKFLOW.md`.

## Import fixes, round 2 (2026-11-10): what to try by hand

1. **Lost save answer.** Import a CSV plan. With the browser's developer tools set to Offline just after pressing **Save**, or by unplugging, see "We can't tell whether this was saved".
   - Reconnect and press **Save** without changes: the saved screen appears, and only one program exists.
   - Repeat, but change a value before pressing **Save**: a card says the earlier save went through, your change is still on screen, and **Save my changes as a separate program** makes a second program with it.
2. **Unclear text.** Import a photo of a plan with a misread row. It says **Unclear text**, "Read from the image, not clearly". **New exercise (type its name)** has an empty name.
3. **Coloured headings.** Import a plan image with coloured day headings: each heading is its own day.
4. **Workbook sheets.** Import an XLSX with one sheet per day: the days carry the sheet names. **Sheets to import** offers one sheet.
5. **A long day.** Import a text plan with more than 30 exercises in a day: a warning names the day. **Add as an exercise** on a full day says it wasn't added.
6. **Label values the label doesn't support.** Scan a label whose columns disagree, for example per serving and per 100 g: that value is empty in both, with "The label's columns disagree about this value".

## Round 4 (2026-11-10): what to try by hand

1. **A package in the meal photo screen.** Nutrition → Add food → Identify foods in a photo, with a photo of a food package: no dish is named. The message says to scan its barcode or nutrition label. A photo of a plated meal still gets "Possibly …".
2. **The owner's package photo in the label scan.** Calories and servings per container are filled in. Protein and carbohydrate say "Couldn't read", with a reason; serving size, fat and fibre say "Couldn't read" too ("couldn't be read from the photo"; until GR-0008 they said "Not found on photo"). Enter them from the package to save.
3. **A new exercise changed after a lost save.** Import a CSV with an exercise the library doesn't have; make it a New exercise, with a muscle. Lose the connection while saving, change its muscle, and press Save: the app says the earlier save went through, and nothing is overwritten.

## Food V2.6.1 (2026-11-10): changed foods, edits from another tab, barcode choices

**Status:** not owner-accepted. Steps the owner can follow on the local app:

| # | Where | Do | Expect |
|---|---|---|---|
| V.1 | Nutrition → Add → open a provider food. In normal use, its record changes only when the provider refreshes it (at most every 30 days), and the app has no screen to change a food, so this can't be done by hand. The automated browser check V261-CHANGED-IN-PLACE does it by changing the serving in the test database while the dialog is open | Press **Add** | **Nothing is added.** A notice says the food's details were updated, lists what changed in plain words (for example "1 cup: was 245 g, now 250 g"), and shows the current values. Press **Add** again to log the new values |
| V.2 | Nutrition → Today, in two tabs | Change an entry's amount in tab 1 and save. Then, in tab 2 (not reloaded), change the same entry and save | Tab 2 says the entry was changed **in another tab or on another device**, and keeps tab 1's change. Reload tab 2 to edit the latest |
| V.3 | Same as V.2, but press Save twice quickly on a slow connection | — | It's saved once. A repeat of your own save isn't refused |
| V.4 | Barcode lookup, only with `FOOD_RESOLVER_V2=1` (off by default) | Type a barcode with a wrong last digit | "This barcode's last digit doesn't match the others…": nothing is looked up |
| V.5 | The same, with your own food carrying a provider product's barcode, but different values | Look up that barcode | **Both** are listed, yours first; nothing is chosen for you. Values within rounding of each other (5%) aren't shown as a choice |

## CR-0014 (2026-11-10): barcode and manual search, with `FOOD_RESOLVER_V2` on

**Status:** not owner-accepted. Run on the isolated QA server (`127.0.0.1:3410`, flag on), never on 3400. These supersede V.2's "reload tab 2": the dialog now reloads in place.

| # | Do | Expect |
|---|---|---|
| B.1 | Nutrition → Add | **Scan barcode** first, then the search box. No label, meal-photo or PDF buttons (they appear only where those readers are set up) |
| B.2 | Scan barcode → type `3017620422003` → Look up | Nutella, Ferrero, Open Food Facts, 539 kcal per 100 g. "Yes, choose an amount" → pick grams, ounces or a serving → Add. The diary shows it; reload: the same |
| B.3 | Type `3017620422004` (last digit wrong) | "That isn't a valid product barcode …" on the screen; nothing is looked up |
| B.4 | Type `0000000000017` | "No product with barcode … was found." Nothing guessed; "Create my own food" offered |
| B.5 | Type `04963406` (a UPC-E, as printed on small cans) | The 12 fl oz Coca-Cola can (looked up as 049000006346) |
| B.6 | Create your own food with barcode `5449000000996` and different values; then scan that code | **Two records**, yours and Open Food Facts', none chosen. The one you pick is the one logged |
| B.7 | Scan a real package with a phone camera | It's read on the phone and the product shown. **Not yet tested on a physical phone** (BLOCKED) |
| S.1 | Search `chicken breast` | USDA and packaged results, each with its source; open one, pick a serving or grams, Add; reload; edit the amount; delete |
| S.2 | Search `xqzvtt` | "No results for "xqzvtt"", with what to try next and "Create custom food" |
| S.3 | Open an entry in two tabs; save a change in tab 1, then in tab 2 | Tab 2 shows tab 1's values in place and says so; saving again in tab 2 works |

## CR-0015 (2026-11-10): what a person can notice

**Status:** not owner-accepted. Most of CR-0015 is invisible (fewer provider requests). What can be seen:

| # | Do | Expect |
|---|---|---|
| C.1 | Look up a barcode, then look it up again (or type it in the search box) | The second time is near-instant: it comes from this app's database |
| C.2 | With the internet off (or a provider down), search for a food you opened before | A note: "Saved earlier in this app. … couldn't be searched just now, so these aren't every match." Your saved food is listed, and logs normally. One older than 30 days says "May be out of date" |

## Physical iPhone (2026-11-10): barcode → diary through Tailscale Serve

**Status:** not owner-accepted. Setup, commands and the private address: `docs/qa-evidence/PHONE-PREVIEW/README.md`.

**Correction to "On your phones" above:** `--origin` is an option of `scripts/review-server.cjs` (fitdb_review, port 3003), **not** of `scripts/demo-server.cjs`, which accepts only `--confirm=fitdb_test`, `--port` and `--app-dir`. For this test, use `scripts/qa-phone-preview.cjs --origin=https://<machine>.<tailnet>.ts.net` (fitdb_test_isolated, port 3410).

Sign in with the QA account in `qa-test-accounts.local.md`. Use real packages you have at hand.

| # | Do | Expect |
|---|---|---|
| P.1 | Open `https://<machine>.<tailnet>.ts.net/dashboard` while signed out | You land on that address's own `/login`, never `localhost` |
| P.2 | Sign in; Nutrition → + → **Scan barcode** | Safari asks for the camera once; the live picture shows with the box |
| P.3 | An **EAN-13** package (13 digits, most European products) | It's read within a few seconds; the product, brand, source and per-100 values are shown; check them against the package |
| P.4 | A **UPC-A** package (12 digits, most US/Canadian products) | Found (it may show the 13-digit form with a leading 0) |
| P.5 | A **UPC-E** package (8 digits, small cans and packs) | Found, as its 12/13-digit form |
| P.6 | A package the database doesn't know | "No product with barcode … was found", nothing guessed; Create my own food offered |
| P.7 | Found product → **Yes, choose an amount** → pick a serving, grams or ml → **Add** | The diary shows it once, with the kcal you saw. Reload: the same |
| P.8 | Tap the entry → change the amount → **Save changes**; then **Delete** | The diary updates; after Delete it's gone, also after a reload |
| P.9 | Scan the same package again | Found at once (from this app's database, no new lookup) |
| P.10 | Deny the camera once (Safari settings), then scan | A clear message, and typed entry still works |

Report anything wrong with the product name, brand, values or serving against the package itself.

## CR-0018 (2026-11-10): your iPhone feedback, what to try by hand

**Status:** not owner-accepted. Evidence and what each change does: `docs/qa-evidence/CR-0018/REVIEW_RESPONSE.md`; your checklist: `docs/qa-evidence/CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md`. On the phone, use the Tailscale preview (P.1–P.2), started with `--open-signup` so you can **create your own account** there (`docs/qa-evidence/CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md`, "Before you start": the sign-up link is a file on the PC; never paste it into Claude Code or ChatGPT). The protected demo account isn't changed in this round (the directive forbids it).

| # | Do | Expect |
|---|---|---|
| F.1 | Scan or search your ice cream; open it | Its serving is named once ("1 serving (85 g)"), with the record's values. Below **Add**: "Doesn't match your package? Create your own version" |
| F.2 | Tap that link (shown for packaged records only) | "Your own version", filled in from the record, with where each value came from, and "Still the record's values, not your label's: …". Anything the record doesn't have is empty, not 0 |
| F.3 | Change the serving size to 87 | The record's calories and macros are cleared (they were per 85 g), the record's values stay shown as a reference, and you type each from your label: kcal 100, protein, carbs, fat; servings per container 3 |
| F.3b | Look at the preview | Live: "One serving (87 g): 100 kcal …" and "Whole container (3 servings = 261 g): 300 kcal …". The changed fields are listed |
| F.4 | **Save and log it** → 3 servings → Add | "This entry · 3 × 87 g = 261 g", 300 kcal. The diary: "3 × 1 serving (87 g) = 261 g · 100 kcal each", 300 kcal |
| F.5 | Instead, **Save to my foods only** | "Saved … to your foods. It isn't logged." Nothing added to the diary |
| F.6 | Scan the same barcode again | Both your version and the record, none chosen for you (they disagree); pick yours |
| F.7 | Your earlier entries of the record | Unchanged (270 kcal stays 270 kcal: nothing is corrected silently) |
| F.8 | A drink (measured in ml) → serving size list | "US fluid ounces (fl oz)"; 8 US fl oz = 236.6 ml. A food weighed in grams offers ounces, never fl oz |
| F.9 | In the diary, **swipe a row left** | Edit and Delete appear. Delete asks first, naming the entry; Cancel keeps it. Scrolling up and down never opens a row, and closes an open one; a tap still opens the entry. Also check a swipe near the right edge doesn't make Safari go back or forward |
| F.10 | Nutrition → + → **Scan barcode** | The camera fills the screen, inside the notch and home bar, with a box to aim at, a × to close, and typing the code below. Switch to another app and back: the camera indicator goes off, then the camera restarts. Close: it goes off. Deny the camera: the reason, and typing still works |
| W.1 | Workouts → Import → your PUSH / PULL / FULL BODY plan (PDF, screenshot or photo) | "Read 15 exercises in 3 days …"; three days, each with its own exercises and sets × reps; nothing from one column joined to another |
| W.2 | The plank (30 sec) | Sets 3, reps empty, and "The plan gives a time (30 sec), not repetitions. This app counts repetitions only …". Nothing is filled in for you: type a number (counted as repetitions) or skip it |
| W.3 | Text the reader couldn't use | Under "Technical details" (closed), with nothing in it to add as an exercise. A line that names an exercise without sets is under "Found without sets and repetitions", with a day to add it to |
| W.4 | A photo too poor to read | "No exercises … could be read", and **Enter the plan by hand** |
| W.5 | Any day | **Add an exercise** adds an empty row to fill in; nothing is saved until **Save** |

### CR-0018 reconciliation: incorrect nutrition (Labne and any record)

Steps N.1–N.12 are in `docs/qa-evidence/CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md`. In short:
- Scan the Labne (0603608000931): it's flagged before you choose it.
- **Nutrition incorrect?** → **Create a corrected version** (no values prefilled from a self-contradicting record) or **Report it**.
- Your version is labelled, found by name and barcode beside the original, with nothing chosen for you.
- **Edit this food** changes it from now on; your diary keeps what was logged.
- Label photo reading is **not** fixed: on your photo it reads 6 of the 7 values, none wrong, and leaves the serving size for you. (Corrected in CR-0020: the "2 of 7" here before was an out-of-date figure.)

### CR-0020: your own foods by any barcode form, the serving-size notice, and deleting a food

On your phone preview (it runs this round's build). Any account of yours works: the protected demo account isn't changed in this round, and none of these steps needs it.

| Step | Do this | You should see |
|---|---|---|
| G.1 | Make your own version of a packaged US product from its record (**Nutrition incorrect?** → **Create a corrected version**), with values that differ from the record. Then scan the package's barcode, or type the 12 digits printed on it | Your version **and** the record, yours first, labelled, and **nothing chosen** for you. Typing the record's 13-digit code (a 0 in front) gives the same |
| G.2 | Open one of your own foods → **Edit this food** → change **Size** | The values per serving are cleared, with "The serving size changed from … g, so the values for that size don't apply …". Put the size back: they return. Type a calorie value, then change the size again: your typed value stays, the rest clear. Close without saving: the food is unchanged |
| G.3 | Open one of your own foods that you've logged → **Edit this food** → **Delete this food** | It asks first. **Keep it** does nothing. **Delete**: "Deleted "…" from your foods"; it's gone from search and Recent; **your diary still shows what you logged from it, with the same calories** |

### CR-0020 addendum: building a workout program by hand, and searching the exercise library

On your phone preview (build `LlAoLl0NY3zF-FJy1_ny2`). Any account of yours works.

| Step | Do this | You should see |
|---|---|---|
| E.1 | **Workouts → New program** | Three choices: **Build the days here**, **Group workouts you already have** (greyed if you have no single plans), **Import from a file** |
| E.2 | **Build the days here**: name the program; name Day 1 "Push"; tap the exercise and search **db bench**, then **OHP**; fill sets, reps, weight, rest; **Add an exercise** and choose **New exercise** for one the library lacks; **Move up** / **Move down**; **Add a day** "Pull" and search **lat pull down**; **Save** | Search finds Dumbbell Bench Press ("matches “DB Bench”"), Overhead Press ("matches “OHP”") and Lat Pulldown. Nothing is saved until Save. Then: "Saved the program …", "Your weekly schedule wasn't changed". On Workouts the program **isn't** marked "Imported". Open it and a day: exactly what you typed, in your order |
| E.3 | In any **Add exercise** search, try **RDL**, **seated hamstring curl**, **leg raises**, **pull down**; use the equipment filter beside the search | Each finds the right exercise, saying why when it's another name ("matches “RDL”"). The search box stays full width on the phone |
| E.4 | **Import** a file that isn't readable (e.g. a broken image) | The reason, and **Enter the plan by hand**, which opens the same editor with nothing saved. In a file's review, tapping an exercise opens the same search, with the file's suggestions first, plus **Skip** and **New exercise** |

### CR-0022: the expanded exercise library (128 built-in exercises)

On your phone preview (build `H5rCLVN2FaLorQB1jtwJP`, your private phone-preview address). Any account of yours works.

| Step | Do this | You should see |
|---|---|---|
| L.1 | **Workouts → New program → Build the days here**, tap the exercise, and search **pec deck**, **hex bar deadlift**, **pendlay row**, **goblet squat**, **preacher curl** | Pec Deck Fly; Trap-Bar Deadlift ("matches “Hex Bar Deadlift”"); Barbell Row ("matches “Pendlay Row”"); both **Dumbbell** and **Kettlebell Goblet Squat**; both **EZ-Bar** and **Machine Preacher Curl** |
| L.2 | Same search, set the equipment filter to **Machine**, then **Barbell** | Smith machine exercises under Machine; EZ-bar, T-bar and trap-bar exercises under Barbell |
| L.3 | **Remove this day** on the only day | "No days left in this program" with **Add a day**; your program name is kept |
| L.4 | Choose **New exercise**, name it **Lat Pulldown**, muscle **Shoulders**, equipment **Band** | "Needs: “Lat Pulldown” is already in the library as Back · Cable: choose it, or give the new one another name". Save stays unavailable until you change it |
| L.5 | Start a workout with Barbell Bench Press at a gym whose equipment lists Machine but not Barbell, and open **Swap** | Smith Machine Bench Press says "needs a Smith machine, which this gym's list can't confirm" and is never shown as available |
| L.6 | Open a workout or program you made before today | Unchanged: the same exercises, sets and history |

### CR-0030: build my program (ready-made splits you customize)

Use the phone preview (your private address). Any of your accounts works. It's best to use one that already has an active program, so you can check that nothing changes until you confirm.

| Step | Do this | You should see |
|---|---|---|
| T.1 | **Workouts → New program** | **Build my program** is the first choice |
| T.2 | Tap it | **Which days do you want to train?** No day is picked for you. If you have a schedule, **Use those** fills in its days. The count updates as you tap |
| T.3 | Pick **Mon, Wed, Fri**, then **Continue** | Only **Full Body** and **Push / Pull / Legs** are offered, each drawn on your days. There are no levels and no Beginner. With **5** days only **Upper / Lower + Push / Pull / Legs** appears; with **6**, **Push / Pull / Legs** |
| T.4 | Choose **Push / Pull / Legs**, **Continue**; tap **Mon**, then **Wed** | Push and Pull swap days. Putting two similar workouts on back-to-back days shows a note but doesn't block you |
| T.5 | **Continue** → the ready list → **Make it yours** | Workout tabs. Every exercise has − / + for sets and for reps, and the reps buttons move the whole range (8–12 → 9–13). Sets go 1–20 and reps 1–100; the buttons stop at the limits |
| T.6 | Raise one exercise to **9 sets** | "9 sets is more than 8 for one exercise. Keep it?" **Undo** puts it back. **Review** waits until you answer. The same question appears for reps above 30 |
| T.7 | Tap the ⇄ button on an exercise | Same-movement alternatives, marked by what your gym has, plus **Choose another exercise**. The row then says **Replaced** and keeps its sets and reps |
| T.8 | Tap an exercise's name | A sheet with sets, reps from and reps to, target weight in lb or kg, rest, **Move up** / **Move down**, **Replace** and **Remove**. Also rename a workout and use **Add exercise** |
| T.9 | **Review** → name the program → **Save** | "Saved as your program. The template is unchanged." **Your weekly schedule and active program haven't changed yet** |
| T.10 | **Yes, review and make it active** | The usual activation preview, with your chosen (and swapped) weekdays already selected, showing exactly what's removed and added. Nothing changes until **Activate program** |
| T.11 | Instead, choose **Keep it saved, not active** | The program page. When you make it active later, you choose its weekdays again in the preview |
| T.12 | Open your previous program and your history | Unchanged |

### Typed search finds what a scan finds (2026-11-16, owner: "the search should and must work similar to the scan")

On the phone, signed in as yourself. Why a typed name and a scan could disagree: a scan asks Open Food Facts for one exact product; a typed name goes through Open Food Facts' text search, which returns only its top 40 of often thousands of look-alikes, and its listing may not carry the brand (Market Basket's shaved steak appears to be listed as plain "Shaved steak").

| # | Do | Expect |
|---|---|---|
| S.1 | Add food → **Scan barcode** → scan a packaged product (e.g. Market Basket shaved steak). Close without logging. | The product is shown, as before. |
| S.2 | Type its name, e.g. `shaved steak`, then with the brand first, `market basket shaved steak`. | The scanned product is among **Packaged foods**, near the top, with no extra wait. Every product scanned once in this app is found by name from then on. |
| S.3 | Type `market basket shaved steak` before scanning anything (or another brand + product). | Products matching the product words (shaved steaks) come before the brand's unrelated products (pasta, seltzer). |
| S.4 | Type fast and retype several times within a minute. | Searching waits until you pause. If Packaged foods says "too many searches this minute", its results appear by themselves after the wait, with no retyping. USDA keeps answering. |
| S.5 | Search something packaged that isn't found. | Under the results: "Not finding a packaged food? **Scan its barcode**." The link opens the scanner. |

### CR-0036: workouts left open, one workout at a time, brands (2026-12-16)

Sign in with either of your accounts. **Each has one old workout still open, left untouched for you.** Finishing or discarding it is permanent, so look first.

| # | Do | Expect |
|---|---|---|
| L.1 | Open **Today**, then **Workouts** | The blue card says when the workout was started, "not finished" |
| L.2 | Tap it | "This workout from … is still open", with what you can do. The top says when it started, not hundreds of hours |
| L.3 | Tap **Finish** (with at least one set in it) | "When did this workout end?" Nothing is chosen for you. **Close** changes nothing |
| L.4 | Choose the last set's time, another time, or **I don't know**, then **Finish workout** | The report keeps the original day and every set. The time is what you chose, or "—, Not recorded" |
| L.5 | Look at **Today → This week** | An old workout isn't added to this week |
| L.6 | Or tap **Discard it** | It asks first, then deletes the workout and its sets |
| L.7 | With no workout open, press **Start** on two devices at about the same time | One starts it. The other offers to resume the same one |
| L.8 | Start a workout, log a set, tap **Finish** | It finishes as before, with no new question |
| L.9 | **Add food**, search `potato chips` | No brand starts with "xx:" |

### QA-1217 fixes (2026-12-17): what to try by hand

| # | Do | Expect |
|---|---|---|
| Q.1 | Log an exercise at 61.25 kg (or 46.25 lb). Next workout, leave the weight empty and tap **Log set** with the same reps | The same weight is saved, "Matched" from the first set, no false PR |
| Q.2 | With a timed program running, open it → change its weekdays → confirm | **Keep the current period** is already selected, and the period carries on. Choosing another length says it ends the current one |
| Q.3 | Schedule two workouts for today, finish one, open **Today** | The finished one, then **Still to do today** with the other and its **Start workout** |
| Q.4 | Delete a plan whose workouts were part of a finished period; open the period's report | The same counts as before |
| Q.5 | Delete the active program while its period is running | The period ends and its report is in Workouts |
| Q.6 | Swap an exercise, finish, then **Repeat this workout** | The swapped-in exercise has no target weight from the one it replaced |
| Q.7 | Add food for yesterday's dinner → **Scan label** or **Identify foods in a photo** | Back, and the food you add, are still for yesterday's dinner |
| Q.8 | Make a food: serving 13.6 g, 120 kcal, 14 g fat | Saved. 40 g with 100 g protein is still refused |
| Q.9 | Turn off the connection, then **Log out** | You stay on Profile, with a message that you may still be signed in |
| Q.10 | Import a plan with the line "Bench Press 3x8 - 60 kg" | 3 sets of 8 at 60 kg |

### QA-1217 final scope (2026-12-17): what to try by hand

| # | Do | Expect |
|---|---|---|
| Q.11 | Open a workout from before 2026-12-17 in History | Its exercises with sets say **Target not recorded**, not Completed; the summary says how many were performed |
| Q.12 | Start a workout on two phones; finish it on one; on the other, change a set, rename it, or reorder exercises | "This workout is already finished", with **See the finished workout**; the finished workout is unchanged |
| Q.13 | Finish a workout, change its plan's sets, then **Repeat this workout** | The repeat counts against the sets the first one had |
| Q.14 | Make a food: serving 1 g, fat 1.4 g | Refused. 1 g of fat in 1 g, and 14 g of fat in 13.6 g, are saved |
| Q.15 | (Combined build) Open a workout left open for days, delete its last set, then **Finish it** | "When I logged the last set" shows the set before it |
| Q.16 | (Combined build) Turn the connection off, choose an end, **Finish workout**; wait | Within about 30 s the dialog can be used again and says it can't tell; turn the connection on and try again: the report opens, finished once |

### Nutrition tab audit (2026-12-18, branch `claude/quizzical-ishizaka-c7dce3`)

**Status:** not owner-accepted. What was found and fixed: `docs/BUG_TRACKER.md`, "Nutrition tab audit" and "Nutrition audit integration". **Run on the integrated build** (worktree `claude/cool-hermann-c74964`: QA-1217 + CR-0036 + this audit), signed in as `me@fit.test` or `wife@fit.test`. Any account of yours works; steps N.1, N.4 and N.6 add entries, which you can delete afterwards.

| # | Do | Expect |
|---|---|---|
| N.1 | Log a food as **2 servings**. Open it, change **Serving size** to **grams** at once, then **Save changes** | The amount stays what you set in grams. It never jumps to dozens of servings, even on a slow connection |
| N.2 | In an entry, press **Delete** | The same sheet as swiping: "Delete this entry?", with the food, amount, kcal and meal. **Cancel** keeps it |
| N.3 | Go to yesterday (‹), then open the calendar on the date | The calendar opens on yesterday, not on the day first chosen |
| N.4 | On yesterday, **+** on Dinner → **Scan label** → read a label → **Save** → **Add to diary** | The amount step for the saved food opens, for **yesterday's Dinner**. Nothing is logged until you press Add |
| N.5 | On yesterday's Add page, **Identify foods in a photo** (where it's set up) | "Foods you add here go to Yesterday." Foods you add go to yesterday |
| N.6 | Log a food with no calories listed, plus one with calories, on a day this week. Open **History** | The day says "incomplete". **Avg calories** has a **\***, with the note that the real average may be higher |
| N.7 | History → choose a custom range → with a screen reader, the arrows | "Previous period" / "Next period" (on a week: "Previous week" / "Next week") |
| N.8 | **Report incorrect nutrition** on a food, write a reason, double-tap **Send** | One report is sent |
| N.9 | **Scan label** → choose a very large photo, then at once a small one | The small photo is the one shown and sent. No "couldn't be opened" message |
| N.10 | Search for one of your foods named "(demo)" | Not offered. Your diary's existing entries that use them still open |

### Bug hunt BH-1219 (2026-12-19, branch `claude/exciting-einstein-9e90f8`)

**Status:** not owner-accepted. These fixes are **not in the phone preview or on localhost:3400 yet**; they need this build.

| # | Do | Expect |
|---|---|---|
| B.1 | Schedule two plans today, finish one, open **Workouts** | The day isn't Done; **Start** begins the other |
| B.2 | Edit a plan: reps "8-10" in **Reps min**, or rest "1:30", then **Save plan** | A message; nothing is saved |
| B.3 | Import a plan with "Bench 3x8 60-70 kg" and "Squat 3x8 2.5 min rest" | No weight chosen, with "Weight as written: 60-70 kg"; rest 150 seconds |
| B.4 | In a workout, swap an exercise, then swap the new one | **Switch back to** names the one just before |
| B.5 | Add an exercise to a workout started with a gym setup, then **Use plan as written** | It asks before removing it |
| B.6 | History → a day → a gym | The day stays chosen |
| B.7 | Log 0.25 of a serving | The diary shows 0.25, not 0.3 |

### Phase 2 (2026-12-19, branch `claude/exciting-einstein-9e90f8`)

**Status:** not owner-accepted. P.1 to P.3 are files to open in a browser, not part of the app. P.4 to P.9 are **in the private phone preview now** (build `5834w5_u6YsajWgGuOLOt`). Sign in with your own account; nothing needs to be reset.

| # | Do | Expect |
|---|---|---|
| P.1 | Open `prototypes/body-map/dist/muscle-explorer.html`. Choose Female, Back, and tap a muscle | It's highlighted, and its exercises are listed once each |
| P.2 | There, open an exercise, then an alternative; filter by equipment; search "RDL" | Details, then the alternative's; only that equipment; Romanian deadlifts |
| P.3 | Open `prototypes/design-concepts/dist/a.html`, `b.html` and `c.html` | Three directions in the same colours. Buttons don't work |
| P.4 | With a program running, start activating another | It names the program that will end |
| P.5 | Log a food with no calories, open **Nutrition** | `*` on the meal and the day, with the reason |
| P.6 | Leave **Today** open overnight, then return | Today's plan, not yesterday's |
| P.7 | On an iPhone, tap any field | The page doesn't zoom |
| P.8 | Open a long program's report on a phone | The weekly chart scrolls inside its card |
| P.9 | When a program's period has ended, open **Workouts** and tap **Continue as ongoing** | The program stays active, and the period's report is under **Program reports**, marked Completed. Only possible once a period has really ended |

### Exercise Explorer, step 1 (2026-12-19, branch `claude/exciting-einstein-9e90f8`)

**Status:** not owner-accepted. On this PC only, at http://localhost:3402 (build `k5RFBa0gvKFUMi2HmBfoh`); the phone preview doesn't have it. Open **Workouts**, a plan, then **Add exercise**. Close without saving, and nothing changes.

| # | Do | Expect |
|---|---|---|
| X.1 | Tap **Shoulders**, then **Rear delts** | "Mainly works" and "Also works", with counts |
| X.2 | Choose an equipment, then one of your gyms | Fewer each time. A Smith machine exercise says what it needs |
| X.3 | Tap **Clear filters**, and search "lower back" | Deadlifts first, then exercises that "also" work it |
| X.4 | With **Chest** chosen, search "Plank" | It says your filters hide it, and doesn't offer to create it |
| X.5 | Use only Tab, the arrow keys and Escape | Every filter and result can be reached; Escape closes |

### Exercise Explorer, step 2 (2026-12-19)

**Status:** not owner-accepted. All of X.1 to X.12 are on the phone preview (build `nB4npceafChitSfmhYr6Q`); http://localhost:3402 is no longer used. The page only reads, so nothing can be changed.

| # | Do | Expect |
|---|---|---|
| X.6 | Open **Workouts**, then **Exercises** | Filters and all exercises. On a phone the body map is closed: press **Body map** to open it |
| X.7 | Choose **Back**, and press a shoulder | The muscle is marked, its button is chosen, and its exercises are listed |
| X.8 | Change **Female** to **Male** | The same muscle and the same exercises |
| X.9 | Press a small muscle | "Did you mean" offers its neighbours |
| X.10 | Choose **Calves**, then **Shins** | "The library has no exercise for Shins yet." |
| X.11 | Open an exercise | Main and other muscles, similar movements, and your progress if you've logged it |
| X.12 | Press **Body map** again to close it | The buttons still do everything |

## Phase 4, Stage 1: Exercises and the exercise picker (2026-12-19)

**In the preview now.** Both testers fill in [phase4/OWNER_TEST_STAGE1.md](phase4/OWNER_TEST_STAGE1.md). It replaces X.6's "Body map" button with **Explore body muscles**.

| ID | Do this | Expect |
|---|---|---|
| S1.1 | Workouts → Exercises | Search, muscle buttons, Filters, Explore body muscles, and several exercises, without scrolling |
| S1.2 | **Filters** → Cable → **Show** | Only cable exercises. "Cable ×" is on the page, and Filters shows 1 |
| S1.3 | Tap "Cable ×" | Every exercise is back |
| S1.4 | **Explore body muscles**, then tap a muscle | The map opens, and the muscle's exercises are listed |
| S1.5 | In a workout, **Add exercise** | Equipment and gym are in view. Choosing an exercise takes the same taps as before |
| S1.6 | Time yourself: find Face Pull by equipment, before and after the change | Write down both times. This is the part a script can't measure |

| ID | Do this | Expect |
|---|---|---|
| S1.7 | In a workout: **Add exercise** → **Body muscles** → tap a muscle → **See … exercises** | The list shows that muscle's exercises. Choose one, and it's added |
| S1.8 | The same from **Swap**, a plan, the program builder (add and replace), plan import, and a gym's machine | The body map is in all of them |

| ID | Do this | Expect |
|---|---|---|
| S1.9 | Close the app fully and reopen it. Profile, at the bottom | Version 2026-12-20-942abc54c1 |
| S1.10 | In a workout, **Swap exercise** | **Body muscles** is at the top, and opens on the body |
| S1.11 | Each place in FEATURE_INVENTORY, "Places to choose an exercise" | **Body muscles** is in sight at once |

## TEXT-1 (2026-12-20): less text

| ID | Do this | Expect |
|---|---|---|
| T1.1 | Open Today, Workouts, Weekly schedule, Progress and Weight | Titles and your own data, with few or no sentences between |
| T1.2 | Workouts → New program, then activate one | One short line under each choice; the changes to your week are still listed before you confirm |
| T1.3 | Log a food with a missing value | `*` or “—” with one short line saying why |
| T1.4 | Delete a plan, then cancel | It still says what's lost and what stays |
| T1.5 | Open a workout you left unfinished | “Finish or discard this one first” is said once |
| T1.6 | Open Import a plan, then Gyms | Documents aren't uploaded; no location is used |
| T1.7 | Delete your active program, then cancel | It says you'll have no active program until you choose one |
| T1.8 | Workouts → New program → Build the days here, and Import a plan | “Nothing is saved until you press Save.” |
| T1.9 | Set a program as active; in a workout, choose a machine | “Completed workouts and progress stay unchanged.”; “Results are compared only with this machine.” |

## Production readiness (2026-12-25): a short check

No screen changed. These confirm that nothing broke. They need the new build (`npm run local`); the 3410 preview is older.

1. **Nutrition, scan a label:** photograph a nutrition label. Expect the usual review screen. Do it again straight away: expect the same.
2. **Workouts, import a plan from a picture.** Expect the days and exercises to review.
3. **Try a file that isn't a photo,** such as a renamed text file. Expect a clear refusal, and the next real photo to work.

Leave each review screen without saving, so that your data doesn't change.

## The workout-only release (2026-12-26)

The normal local app still has food. To see what production will be, stop the app, then in PowerShell, from the project folder:

```powershell
$env:RELEASE_SCOPE = "workout-only"
npm run local
```

Stop it with Ctrl+C and run `Remove-Item Env:RELEASE_SCOPE` to get food back. Nothing is deleted either way.

| ID | Do this | Expect |
|---|---|---|
| WO.1 | Sign in and look at the navigation, on a phone width and on a computer | No Nutrition |
| WO.2 | Open Today, Workouts, Progress, Weight and Profile | No food, calories or food settings |
| WO.3 | Type `/nutrition` after the address | A page-not-found screen |
| WO.4 | Do a workout with one set and finish it; record a weight | Both are saved as before |
| WO.5 | Profile, download my data | Your older food records are still in the file |
| WO.6 | Open the report of a program period | Training only, with no food rows |
| WO.7 | Start again without the setting | Nutrition is back, with your diary unchanged |
