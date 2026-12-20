# Muscle Explorer: prototype, mapping and integration plan

**The standalone prototype isn't part of the app.** Its muscle list, mapping and drawing now are, and the prototype reads the app's files. Open `prototypes/body-map/dist/muscle-explorer.html` in any browser; it's one file and works offline. To build it: `node prototypes/body-map/build.cjs`.

## What it does

- Four drawings: male and female, front and back. They were drawn for this project as points in `figure.ts`. No artwork was traced or copied.
- Tap a muscle, and it's highlighted with its exercises listed, split into "mainly works" and "also works". An exercise appears once.
- Open an exercise for its muscles, equipment, draft cues and alternatives. The alternatives come from the app's own rule (the same movement pattern).
- Filter by equipment, by a sample gym and by emphasis. Search by name or alias. Proposed exercises are hidden unless switched on, and are labelled.
- A plain list of the same muscles does everything the drawing does.

Pictures: [screens/body-map/](screens/body-map/), for example [front](screens/body-map/male-front-phone.png), [back](screens/body-map/female-back-phone.png), [results](screens/body-map/chest-results-phone.png), [details](screens/body-map/details-phone.png) and [desktop](screens/body-map/quads-desktop.png).

## The mapping

- 29 muscles in `src/lib/muscles.ts` (since Phase 3, step 1; the prototype reads the same file), with fixed ids. Both figures draw the same 29. "Upper chest" and the like are **emphases** inside a muscle, not separate muscles, and nothing says an exercise isolates one.
- `src/lib/exercise-targets.ts` gives every one of the 128 built-in exercises its main and secondary muscles, by exact name. The prototype also carries each exercise's real id.
- Coverage, muscle by muscle, is in [EXERCISE_CATALOGUE.md](EXERCISE_CATALOGUE.md).
- It's a conservative judgement by movement, checked against published studies where they apply. **No trainer or clinician has reviewed it.**

## Accessibility

Checked by `muscle-explorer.check.cjs` in Chromium and WebKit; all checks pass.

| Checked | Result |
|---|---|
| Both figures offer the same muscles | 29 of 29 |
| Every built-in exercise can be reached by muscle | 128 of 128 |
| Every drawn region answers a tap at 390px | 37 of 37 |
| Buttons, fields and list rows are 44px or taller | Yes |
| No sideways scrolling at 320, 390 and 768px | Yes |
| Keyboard alone: choose, open, close, focus returns | Yes |
| High contrast and dark | Pictures checked by eye |

**Known limits**

- **Small muscles are smaller than 24px on a phone**, before zooming: teres major 19 × 10, brachioradialis 11 × 26, upper traps from the front 26 × 18, rotator cuff 19 × 24. Zoom, "Did you mean" and the list make up for it, but the drawing alone doesn't meet the 24px guideline.
- **Not tested on a real iPhone, or with VoiceOver or another screen reader.** The WebKit used here isn't iPhone Safari.
- The instructions are drafts. Showing any in the app waits for PS-Q11 (who owns the content).

## In the app

**Built in the integration worktree. Both steps are in the private preview, for owner testing.**

| What | Where |
|---|---|
| The 29 muscles, and the mapping of the 128 exercises | `src/lib/muscles.ts`, `src/lib/exercise-targets.ts` |
| The filter rules | `src/lib/exercise-filter.ts` |
| Filters and results, shared by the picker and the page | `src/components/workouts/exercise-filters.tsx` |
| The drawing: original, from hand-placed points, with nothing traced or imported | `src/lib/body-figure.ts` |
| The map | `src/components/workouts/body-map.tsx` |
| The Exercises page and details | `/workouts/exercises`, `exercise-explorer.tsx`, `exercise-details.tsx` |

**How it works:** a muscle pressed on the map sets the same filter as its button, so the results can't differ. A muscle chosen with a button turns the body round if needed. Main muscles are filled; other muscles are striped. The figure last chosen is kept on the device only.

### Known limits

- **Muscles on the drawing are smaller than 44px.** On a 390px phone, 36 of 37 regions are under 44px in one direction, and 26 when zoomed. Every muscle is also a 44px button, and "Did you mean" offers, at 44px, every other muscle within a 44px circle of the tap. In 965 test taps up to 21px from a muscle's centre, that muscle was always chosen or offered. So a thin muscle can take two taps. No new zoom or gesture was needed.
- "Upper", "middle" and "lower" are buttons only: they're emphases, not separate muscles. The map marks the whole muscle.
- Deep muscles are marked as the area over them, and say so.
- On a phone the map starts closed, under the filters. On a wide screen it starts open.
- Filters are forgotten when you leave the page.
- Not tried on a real iPhone or with a real screen reader.

### Gaps in the library (nothing was reclassified to hide them)

- **No exercise at all:** shins, lower traps.
- **Never a main muscle:** upper traps, rotator cuff, serratus, rhomboids, teres major.

### Before release

1. A qualified person reviews the 29 muscles and 128 mappings (P2-D5).
2. A real iPhone with VoiceOver, and the owner's acceptance.
3. Decide whether the picker should also get the map. It doesn't have it now.
