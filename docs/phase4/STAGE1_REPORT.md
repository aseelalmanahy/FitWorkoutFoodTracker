# Phase 4, Stage 1: what was built, compared with today's app

2026-12-19. Final build `1Pfq6H3m4gssXd8_VH8TD`, in `out/p4s1c`. Approved for private owner testing, and in the private preview since 2026-12-19. Not committed. Not owner-accepted.

## Pictures

[Exercises](screens/stage1/exercises-phone.png) · [Filters and body muscles](screens/stage1/exercises-phone-states.png) · [picker](screens/stage1/picker-phone.png) · [dark](screens/stage1/dark-phone.png) · [320px](screens/stage1/narrow-320.png) · [390px](screens/stage1/phone-390.png) · [desktop](screens/stage1/exercises-desktop.png) · [desktop, dark](screens/stage1/exercises-desktop-dark.png) · [desktop picker](screens/stage1/picker-desktop.png)

## What changed

- **Shared parts:** a search field, a menu with an arrow, choice chips, list rows and headings, and loading rows. Only the Exercises page and the picker use them. Same colour tokens, no new package. **Close** on every sheet now answers within 44px, and looks the same.
- **Exercises page:** search at full width, muscle buttons, count and **Filters**, **Explore body muscles**, then rows with a line between them. Equipment and gym are in Filters. Those in use are named on the page, and each can be removed.
- **Picker:** same order and steps. Equipment and gym stay in view, now look like menus, and are outlined and bold when in use.

### Different from the mockup

- **The parts of a muscle (Rear delts, Lats) stay in view,** not inside Filters. They're the way to one muscle without the map.
- **"Main muscle only" isn't built.** It would be a new feature.
- **Feedback stays in the bottom bar** (P4-D3 deferred).

## Measured on both builds

The same made-up person and tasks, by script, in Chromium. One press is one tap or click, and choosing from a menu is two. Scrolling is the distance until the exercise is in sight. The last press opens or adds the exercise.

| Task, at 375px | Page: presses | Page: scroll, px | Picker: presses | Picker: scroll, px |
|---|---|---|---|---|
| Search "face pull" | 2 → 2 | 0 → 0 | 2 → 2 | 0 → 0 |
| Chest, then Cable Fly | 2 → 2 | 110 → 0 | 2 → 2 | 0 → 0 |
| Shoulders, Rear delts, Face Pull | 3 → 3 | 0 → 0 | 3 → 3 | 0 → 0 |
| Cable, then Face Pull | **3 → 4** | 670 → 384 | 3 → 3 | 474 → 282 |
| A gym, then Hammer Curl | **3 → 4** | 1894 → 1353 | 3 → 3 | 1698 → 1251 |
| Back + Dumbbell, One-Arm Dumbbell Row | **4 → 5** | 0 → 0 | 4 → 4 | 0 → 0 |
| No filter, Hammer Curl | 1 → 1 | 3886 → 2852 | 1 → 1 | 3690 → 2806 |

Presses are the same on a desktop, except that the body map takes one more to open there. On the phone page, two tasks need one fewer sideways swipe along the muscle buttons; none needs more.

| Whole exercises in sight | Page, at first | Page, Back + 2 filters | Picker, at first | Picker, Back + 2 filters |
|---|---|---|---|---|
| 320 × 640 | 1 → 4 | 0 → 1 | 4 → 5 | 2 → 2 |
| 375 × 812 | 3 → 7 | 2 → 3 | 6 → 8 | 4 → 5 |
| 390 × 844 | 3 → 7 | 2 → 4 | 6 → 8 | 5 → 6 |
| 1280 × 900 | 9 → 13 | 8 → 11 | 6 → 8 | 5 → 6 |

**Time isn't measured.** A script's speed says nothing about a person's. Nor is whether people notice the map or Filters: that needs the two testers.

## Trade-offs

1. **Equipment or gym on the Exercises page takes one more press.** The picker doesn't.
2. **On a desktop the map now starts closed,** as approved: one more click, and easier to miss.
3. **On a phone, equipment and gym are no longer in sight at first** on the Exercises page. Only the word Filters says they exist.
4. **Once the list is scrolled, the page's filters scroll away.** The headings still name the muscle. In the picker they stay.
5. **Until later stages, these two screens look slightly different** from the rest.

## Tests: targeted, not a full regression

On the final build, except where noted.

| Check | Result |
|---|---|
| Type check; 179 unit tests (filters, search, muscles, figure) | PASS |
| `exercises-page-e2e`, 3 browsers: 4 views, 29 muscles, Filters, focus, keyboard, names, 44px, 320 to 1280px, dark, forced colours | PASS |
| `exercise-explorer-e2e`, 3 browsers: the picker, with loading, failed and empty states | PASS |
| `gyms-e2e`, `program-builder-e2e`, `workout-import`: other users of the picker | PASS |
| 11 other screens, before and after, 19 pictures: Today, Workouts, schedule, program, logger, Nutrition, food search, nutrition history, Progress, one exercise's progress, weight | Identical, pixel for pixel |
| Profile | Differs only in the made-up person's email |

`workout-import` first failed on both builds, reading a picture: a copied build lacked the text reader's language file. With the file added it passes. The preview's folder has the file.

**Not run:** full regression; a real iPhone; a real screen reader; large text.

## Preserved

Both permanent accounts and their data: same fingerprint before and after. No migration, seed, package or colour change. Made-up people removed. The preview wasn't touched.

## Correction after owner testing (2026-12-19)

The picker now has the body map, behind **Body muscles** beside the count. Build `B_P9OZaks1po-WOrpZNYh`. Pictures: [plan](screens/picker-map/plan.png), [workout](screens/picker-map/workout.png), [320px](screens/picker-map/320.png), [dark](screens/picker-map/390-dark.png), [desktop](screens/picker-map/1280.png).

- **Other ways of choosing take the same taps as before.** By body map: open it, tap the muscle, See exercises, choose.
- While it's open, the search and filters scroll away with the page, so the body has room.
- A workout or plan page loads 6 to 7 KB more.

## Reopened: every place an exercise is chosen (2026-12-19)

Build `2026-12-20-942abc54c1`. "Saved" means the choice was found in the database, at iPhone size (WebKit) and on a desktop (Chromium).

| Place | Map on its first screen before | Test | Pictures |
|---|---|---|---|
| Empty workout: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-empty-workout-add.png), [desktop](screens/entry-points/desktop-empty-workout-add.png) |
| Workout from a plan: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-plan-workout-add.png), [desktop](screens/entry-points/desktop-plan-workout-add.png) |
| Workout: Swap exercise | **No**, two steps further in | Saved, both sizes | [phone](screens/entry-points/iphone-workout-swap.png), [desktop](screens/entry-points/desktop-workout-swap.png) |
| New plan: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-plan-new-add.png), [desktop](screens/entry-points/desktop-plan-new-add.png) |
| Edit plan: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-plan-edit-add.png), [desktop](screens/entry-points/desktop-plan-edit-add.png) |
| Program, Edit a workout: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-program-day-add.png), [desktop](screens/entry-points/desktop-program-day-add.png) |
| Build my program: Add exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-builder-add.png), [desktop](screens/entry-points/desktop-builder-add.png) |
| Build my program: Replace | **No**, two steps further in | Saved, both sizes | [phone](screens/entry-points/iphone-builder-replace.png), [desktop](screens/entry-points/desktop-builder-replace.png) |
| Import: a matched exercise's name | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-import-name.png), [desktop](screens/entry-points/desktop-import-name.png) |
| Import: Search the library / Other | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-import-other.png), [desktop](screens/entry-points/desktop-import-other.png) |
| Import: Add an exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-import-add.png), [desktop](screens/entry-points/desktop-import-add.png) |
| Build the days here: Add an exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-by-hand-add.png), [desktop](screens/entry-points/desktop-by-hand-add.png) |
| Gyms: a machine's exercise | Only as a small pill | Saved, both sizes | [phone](screens/entry-points/iphone-gym-machine.png), [desktop](screens/entry-points/desktop-gym-machine.png) |

- **Editing a plan has no Replace.** An exercise there is removed and another added. That's how it was; a Replace would be a new feature.
- **Cost:** one row fewer on the picker's first screen at 390px, and one more Tab stop before the muscle buttons.
- The [update message](screens/entry-points/new-version.png) never reloads by itself.
