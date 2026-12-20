# UI/UX review and three design directions

**Proposal, 2026-12-19. Nothing here is in the app.** The concepts are static pictures with made-up data, in `prototypes/design-concepts/` (open `dist/a.html`, `b.html` or `c.html`). They use the app's own Slate & Mist colour tokens, read from `src/app/globals.css`. No layout, artwork or text was taken from another product.

**Decided (Principal Architect, 2026-12-19):** keep the current design for the beta. Option C is the future direction for the phone, with Option B's charts, in the existing brand colours. No broad redesign now. The small fixes in step 1 of the plan aren't approved yet (P2-D11).

## What the evidence is, and isn't

- **No one has reported a problem with the current design.** There is no user research or usage data. The observations below are one engineer's reading of screenshots and code, not findings from users.
- Research on other apps is from public pages, mostly vendor or affiliate sites. None of the apps was installed or tested.
- The product review recommends **postponing** a redesign ([FEATURE_DECISIONS.md](../FEATURE_DECISIONS.md)). "Keep the current design" is therefore one of the options compared.

## What other apps do

| App | Worth learning from | Sources |
|---|---|---|
| Hevy | Last time's numbers beside each set; the rest timer starts itself | [features](https://www.hevyapp.com/features/track-workouts/), [review](https://repreturn.com/hevy-app-review/) |
| Strong | Praised for being plain and fast | [review](https://repreturn.com/strong-app-review/), [review](https://prpath.app/blog/strong-app-review-2026.html) |
| Fitbod | A body map of muscle recovery. It's an estimate, and would claim more than our data supports | [help](https://help.fitbod.me/hc/en-us/articles/43492170863895-How-does-Fitbod-know-my-muscles-are-still-recovering) |
| JEFIT | Find exercises by body map, muscle and equipment | [exercises](https://www.jefit.com/exercises), [search help](https://support.jefit.com/hc/en-us/articles/201509944-How-Do-I-Search-For-Exercises-) |
| Alpha Progression | A weight and rep target for each set; sets per muscle | [site](https://alphaprogression.com/en), [fact sheet](https://alphaprogression.com/en/fact-sheet) |
| MacroFactor, MyFitnessPal | Fewer taps against a wider food database | [comparison](https://nutriscan.app/blog/posts/macrofactor-vs-myfitnesspal-2026-93f2aa703e), [review](https://gainframe.app/blog/macrofactor-review/) |

Touch size: WCAG 2.2 asks for 24px at level AA and 44px at AAA ([2.5.8](https://wcag22aa.org/new-criteria/target-size/)). Apple also advises 44.

## The current app

Screenshots, taken with a temporary made-up user who has since been removed: [screens/current/](screens/current/).

| Area | Works well | Could be better |
|---|---|---|
| Today | One clear Start button | Calories and the goal are below the first screen |
| Workout logging | Complete; shows the target and last time | Dense. Target and last time are small, and Swap sits above the sets |
| Exercise selection | Search, aliases, group filters | Muscle groups are broad: "Legs" work is split, shins and rotator cuff can't be found |
| Programs, schedule | Full control | Viewing and managing share one page; move, edit and remove repeat for every day |
| Nutrition | Never invents a value; marks incomplete totals | 36px add buttons; totals appear twice |
| Progress, weight | Detailed reports | Opens on nested lists, not on a trend |
| Navigation | Labelled | Six tabs, one of them Feedback |
| Buttons, forms | One shared set, visible focus | Small buttons and chart tabs are 32px high |
| Charts | Labelled, with legends | The nutrition history chart has **two vertical axes**, so where its lines cross means nothing. The chart colours also fail a colour-blindness check (clay against sage: ΔE 4.7, the target is 8), so they always need labels |
| Light, dark | Both complete | Nothing found |

The food-search picture was taken while it was still searching, and the nutrition pictures have no target set.

## The three directions

Each has Today, the logger, choosing an exercise, the week, nutrition, food search and progress at phone size, and one desktop page. Today, the logger and nutrition are also shown in dark. All are in [screens/concepts/](screens/concepts/).

| | A · Minimal premium | B · Data-rich dashboard | C · Fitness-first mobile |
|---|---|---|---|
| Idea | One thing per screen, lines instead of boxes, large type | Everything that matters at once | The next action at the bottom, big numbers |
| Pictures | [Today](screens/concepts/a-today-light.png), [logger](screens/concepts/a-logger-light.png), [desktop](screens/concepts/a-desktop-light.png) | [Today](screens/concepts/b-today-light.png), [logger](screens/concepts/b-logger-light.png), [desktop](screens/concepts/b-desktop-light.png) | [Today](screens/concepts/c-today-light.png), [logger](screens/concepts/c-logger-light.png), [desktop](screens/concepts/c-desktop-light.png) |

### Comparison

These are judgements, not measurements.

| | Keep current | A | B | C |
|---|---|---|---|---|
| Logging a set in the gym | Adequate | Good; one set in focus | Weakest; small fields | **Best**; large steppers and one button |
| Seeing the whole workout | **Good** | Weak | **Best** | Weak; needs "Full workout" |
| Understanding progress | Adequate | Good, one trend at a time | **Best** | Good |
| Food logging | Good | Good | Good | **Best** for repeat foods |
| Desktop | Good | Adequate; empty | **Best** | Adequate |
| New data needed | None | None | Sets by muscle needs the muscle mapping | None for what's drawn; weight steps need a setting |
| Work, and risk to tested screens | **None** | Medium | Large | Medium; most of it in the logger |

## Recommendation

**Keep the current design through the beta, and make the small fixes in step 1 below.** If the owner wants a redesign after that, use **C for the phone's logger, Today and food**, and **B's charts for Progress and the desktop**. Keep A's restraint: one filled button per screen.

Why: C improves the thing done most often, standing up, with one hand. B's density helps when sitting down to review. Neither suits both, and the logger is the screen with the most tested behaviour, so it should change last and behind a comparison with real workouts.

Unproven: that people want steppers instead of typing, and that one exercise at a time beats a list. Try both on the owner's own workouts before building.

## Recommended design system

Colours stay as they are. The rest writes down what is mostly there already.

| Part | Rule |
|---|---|
| Colour | Existing tokens only. Accent for the main action and selection; clay for rest and highlights; `up` and `down` always with a word or arrow |
| Charts | One vertical axis. One series uses `chart-1`. Two or more also get labels and a different line style. Never colour alone |
| Type | 44 / 30 / 22 / 17 / 15 / 13px. Nothing under 12px on a phone, except chart ticks and tab names at 11px. Figures line up |
| Spacing | 4, 8, 12, 16, 24, 32 |
| Corners | 12 controls, 16 cards, 24 the one feature card |
| Touch | 44px at least; 56 to 60 for the main action; 48 and up for anything used during a set |
| Buttons | One filled per screen; soft for second; text for the rest; destructive only inside a confirmation |
| Forms | Label always visible; 16px text so iPhones don't zoom; the error beside its field |
| Missing data | A dash and "not reported", and `*` on any total it affects. Never 0 |
| Motion | Short, and off when the device asks for less |

## Component strategy

Extend what exists; don't add a UI library.

| Component | Today | Proposal |
|---|---|---|
| Button, field, card | `src/components/ui.tsx` | Raise the small size to 44px; add a "main action" size |
| Row with name, detail and value | Repeated by hand | One `ListRow` for exercises, foods and programs |
| Bottom action bar | Per page | One `ActionDock`, safe-area aware |
| Number with − and + | None | `NumberStepper`; typing still works |
| Progress bar, ring | `macro-bar.tsx` | Same component, with the ring as a variant |
| Figure that may be incomplete | By hand, several places | One `Measure` that owns `*`, the dash and the spoken label. This is where QF-3 came from |
| Charts | `exercise-chart`, `weight-chart`, `history-charts` | A shared frame for axis, legend and empty state |
| Week | Two versions | One `WeekStrip` |
| Sheet, dialog | `sheet.tsx`, `confirm-dialog.tsx` | Keep |

## Plan, in order

Every step needs approval, and each can ship alone.

| Step | What | Size | Risk |
|---|---|---|---|
| 1 | Small fixes with no redesign: 44px small buttons and chart tabs, 44px add-food buttons, the two-axis chart split in two, Feedback moved into Profile | S | Low |
| 2 | `Measure`, `ListRow` and `ActionDock`, with today's look | S–M | Low |
| 3 | Today, and the week strip | M | Low |
| 4 | Progress opens on trends | M | Low |
| 5 | Food: recent foods first, the bottom bar | M | Medium |
| 6 | Programs: separate viewing from managing | M | Medium |
| 7 | The logger, tried beside the old one first | L | **High** |

Moving Feedback makes it harder to find during the beta, so it can wait until the beta ends.
