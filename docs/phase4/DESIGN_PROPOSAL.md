# Phase 4: a simpler, cleaner UI

**Proposal, 2026-12-19. Nothing here is in the app.** It waits for architectural review. The pictures labelled "Proposed" are mockups with made-up data; those labelled "Now" are the real app with a made-up person, since removed. The mockups use the app's own colour tokens, body figure, exercise library and filter rules.

## The direction: one screen, one main action

The same Slate & Mist colours, logo and layout, with less on each screen. Five rules:

1. **One filled button per screen:** the thing you came to do. Everything else is quieter.
2. **Say each thing once.** Repeated totals, statuses and instructions go.
3. **Lists are rows in one card,** not a card for each item.
4. **Occasional actions sit behind a clear label:** Filters, New, Change.
5. **Anything you touch is at least 44px.**

This builds on the direction already chosen in Phase 2 (Option C on the phone), without its −/+ steppers or one-set-at-a-time view, which nobody has tried.

## Before and after

| Screen | Phone, 375px | Desktop |
|---|---|---|
| Today | [picture](screens/compare/today-phone.png) | [picture](screens/compare/today-desktop.png) |
| Active workout | [picture](screens/compare/logger-phone.png), [resting and a mistake](screens/compare/logger-states.png) | [picture](screens/compare/logger-desktop.png) |
| Nutrition | [picture](screens/compare/nutrition-phone.png) | [picture](screens/compare/nutrition-desktop.png) |
| Exercise Explorer | [picture](screens/compare/exercises-phone.png), [filters and body muscles](screens/compare/exercises-states.png) | [picture](screens/compare/exercises-desktop.png) |
| Workouts, schedule | [Workouts](screens/compare/workouts-phone.png), [schedule](screens/compare/schedule-phone.png) | |
| Progress, food search | [Progress](screens/compare/progress-phone.png), [food search](screens/compare/food-search-phone.png) | |
| Dark mode | [four screens](screens/compare/dark.png) | |

All current screens, whole pages included: [screens/before](screens/before/).

## What was measured

At 375 × 812, with the same made-up day. "Too small" means under 44px high.

| Screen | Screens long: now → proposed | Too small: now → proposed | Also |
|---|---|---|---|
| Today | 1.1 → 1.0 | 1 → 0 | |
| Active workout | 1.5 → 1.0 | 14 → 0 | 21 → 20 controls: shorter, not fewer |
| Nutrition | 1.8 → 1.3 | 6 → 0 | First meal starts higher |
| Exercise Explorer | — | 0 → 0 | 4 → 7 exercises in sight at first |
| Workouts | 2.2 → 1.2 | 18 → 0 | 30 → 10 controls |
| Weekly schedule | 1.8 → 1.0 | 16 → 0 | 19 → 9 controls |

Every mockup was also checked at 320px: no sideways scrolling, and every control has a name. Food search and the full exercise list aren't compared by length, because the mockups show only part of them.

### Taps

| Task | Now | Proposed |
|---|---|---|
| Log a set with the suggested numbers | 1 | 1 |
| Start today's workout | 1 | 1 |
| Swap, note or rest time, to open | 1 | 1 |
| Warm-up set | 1, by tapping the set number | 1, and now labelled |
| Open Add food for a meal | 1 | 1 |
| **Filter exercises by equipment or gym** | 1 menu | **Filters, the menu, then Show** |
| **Change, move or remove a scheduled workout** | 1 to open | **2** |
| **New program or new plan** | 1 | **2** |
| **Send feedback, on a phone** | 1 | **2** |

Nothing used during a workout or a food log takes more taps, except the equipment filter when adding an exercise mid-workout.

## What to simplify or combine

| Screen | Change |
|---|---|
| Today | The ring, percentage and "2 / 3" say the same: keep "2 of 3 workouts". Sets, volume and time become one line. The goal becomes one row |
| Active workout | Last time's sets are shown twice: keep the column. "In progress" and "1/3 sets" become "1 of 3 sets". Swap, note and rest become one row, with Warm-up named. The small tick becomes **Log set 2**. Full workout becomes a link. Workout notes open on tap. Finish is filled only when every exercise is done |
| Nutrition | Calories left and calories eaten each appear twice, counting the totals card at the bottom: say each once. Macros go side by side. Add buttons turn from filled to tinted |
| Nutrition rows | With one serving, "1 × 80 g = 80 g · 300 kcal each" becomes "80 g". With more, the full line stays. Each food's macros are on its own screen, one tap away (P4-D4) |
| Exercise Explorer | Search gets the full width. Equipment, gym, part of the muscle, and main or other muscle move into **Filters**. The map sits under **Explore body muscles**, closed at first on every screen size |
| Workouts | Rest days are left out of the week. Program, plans, exercises and gyms become one list. "New program" and "New plan" become **New** |
| Programs, schedule | One row a day. Change, move, remove and reorder go behind one button per row. The long explanation opens on tap |
| Progress | Three pills on two lines become one switch |
| Food search | Two notices about the same failure become one |

### What never gets hidden

From the product review; every stage is checked against this.

- `*` on incomplete totals with its explanation, "kcal left *", "Missing…", and dashes for unknown values.
- Where a food came from, its licence credit, "May be out of date", and label warnings.
- Failed saves, unsaved notes, "already finished", and number errors.
- Delete and discard confirmations. Resume, the ended-program prompt and schedule exceptions.
- Filters in use: a count, each one by name, and Clear.
- "Needs…" on an exercise, and the note that the muscle map is a general guide.
- The date of the weight trend when it isn't today's, and the fibre line.

The mockups don't show all of these, such as a missed day or an ended program. They stay as they are now.

## Navigation

Five tabs on the phone: Today, Workouts, Nutrition, Progress, Profile. Feedback moves to the top of Profile. On a desktop it stays in the side bar.

- **A catch:** Feedback notes the page it was opened from. Reached through Profile, that would always be Profile. The app would remember the last page visited in that tab, and the form would show it so it can be corrected.
- **During a workout** the tabs stay, so you can log food and come back. The rest timer sits above them, as now.
- **To verify when built:** Back, the open keyboard, the safe area on an iPhone, and the rest timer. A mockup can't show these.

## Design system

Colours don't change. No component library is needed.

| Part | Rule |
|---|---|
| Type | 28 page title, 22 main item, 17 section, 15 text, 13 detail, 12 smallest. Sentence case; no small capitals |
| Spacing | 4, 8, 12, 16, 24. Page edge 16 on a phone, 32 on a desktop |
| Width | 1000px, or 640px for a single task such as a workout |
| Card | One style: 16px corners, 16px inside, thin border. No card inside a card |
| Buttons | Filled (one per screen), soft, text, and red-brown text for discard. 44px high, 52px for the main one |
| Fields | 48px, 16px text so iPhones don't zoom, white with a clear border |
| Icons | The existing set, at 20px. Always with a word, except arrows, +, ×, and "…" |
| Selected | Filled for a filter, raised for a switch, a word for a status. Never colour alone |
| Loading, empty, error | One pattern each: grey rows; one sentence and one action; a message beside what failed |
| Sheets | From the bottom on a phone, centred on a desktop, with one filled button. The existing sheet and dialog stay |

Shared parts in `src/components/ui.tsx`: button and field sizes, `ListRow`, one `Segmented` (there are several now), `FilterSheet`, and one `WeekStrip`.

## Plan

Each stage is approved, built, tested and put in the preview on its own, and can be undone on its own.

| Stage | What | Risk | Targeted tests |
|---|---|---|---|
| 1 | Shared parts and sizes; Exercise Explorer and the picker | Low | Exercises page, picker, gyms, program builder, plan import; accessibility |
| 2 | Nutrition, then Today; five tabs | Low to medium | Nutrition, meals, Today, feedback, navigation |
| 3 | Workouts, programs, schedule | Medium | Programs, schedule, gyms, workout life cycle |
| 4 | Progress; nutrition history's two-axis chart split in two | Low | Progress, reports, charts |
| 5 | Food search and scanning: layout only | Medium | Food search, barcode, label scan |
| 6 | Active workout, after trying it in a real workout | **High** | Logging, rest timer, notes, offline and finish cases |

Full regression runs only at an approved merge. If only one stage is built, make it stage 1, then ask both testers.

## Product review

`product-strategy-agent`: **MODIFY**, P2, after the MVP. Its order and "never hide" list are followed, except that shared sizes come with stage 1 and not before it. Its cautions:

- No tester has reported a problem, so the benefit is an assumption. Keeping the current design stays an option.
- P2-D3 says no broad redesign before the beta. Approving this reverses that, so it needs to be said explicitly.
- The last redesign (UX-01) was never formally accepted.

## Decisions

| ID | Question | Recommendation |
|---|---|---|
| P4-D1 | Accept this direction, replacing P2-D3's "no broad redesign" for these stages? | Yes |
| P4-D2 | Start with stage 1 only? | Yes, then ask both testers |
| P4-D3 | Move Feedback into Profile on phones during private testing? | Yes, with the page remembered |
| P4-D4 | Shorten single-serving lines, and show a food's macros when it's opened? This changes wording from CR-0018 | Yes |
| P4-D5 | Keep equipment in view in the workout picker, where it saves taps, and behind Filters on the Exercises page? | Yes |

## Rebuilding the pictures

`prototypes/ui-simplify/`: `capture.cjs` (now), `build.cjs` (mockups and their checks), `compare.cjs` (side by side).
