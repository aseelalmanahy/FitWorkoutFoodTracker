# Measurement model: time, distance and bands

**Proposal only, 2026-12-19.** No schema, migration or code was changed. It needs the owner's approval, then an approved migration.

## The problem

A logged set must have repetitions and a weight in kg; the database doesn't allow either to be empty. So a 45-second plank can only be saved as "45 reps", a 40 m carry has nowhere to put its distance, and a band needs a made-up weight. The built-in Plank already has this problem.

**Rule:** a set stores what was measured, and nothing else. What wasn't measured stays empty: never 0, and never converted from something else.

## The types

| Type | A set records | Examples | Not recorded |
|---|---|---|---|
| **Weight and reps** (today's) | Reps, kg. 0 kg still means no added weight | Bench press, push-up | |
| **Time** | Seconds; added kg is optional | Side plank, dead hang, plate pinch, hollow hold, abdominal hollowing | Reps |
| **Distance** | Metres, kg; seconds are optional | Farmer's carry, suitcase carry | Reps |
| **Band and reps** | Reps, which band | Lateral band walk, band hip flexion | kg |

- **Bands:** the person names their own ("red", "heavy"). A maker's printed tension isn't a weight, as it changes with stretch. It may be kept as a note, and is never used in a calculation.
- **The lateral band walk** could also be counted in metres. Reps (steps) is proposed, as it's easier to count.
- **Dumbbell Scaption Raise** is already weight and reps. It waits for a different reason: whether it's its own exercise or another name for the lateral raise.
- **Assisted pull-ups** aren't covered. Help isn't a load, and needs its own decision.

## What each type can be compared by

| Type | Progress | Records | Volume in kg | Estimated 1RM |
|---|---|---|---|---|
| Weight and reps | As now | As now | Yes | 2–10 reps, as now |
| Time | Longer at the same added weight, or more weight for at least as long | Longest hold at each weight | No | No |
| Distance | Farther at the same weight, or heavier for at least as far | Farthest at each weight; heaviest for at least that distance | No | No |
| Band and reps | More reps with the same band | Most reps for each band | No | No |

- Different bands are never ranked against each other, as the app can't know which is harder.
- A workout's total volume counts weight-and-reps sets only, and says so when others were left out.
- Sets of different types are never compared.

## Proposed schema (not implemented)

| Where | Change | Why |
|---|---|---|
| `Exercise` | `measurement`, default weight and reps | What its sets record |
| `SessionExercise` | `measurement`, copied when the row is made | Changing an exercise later never changes a past workout. The app already copies planned sets this way |
| `SetEntry` | `durationSeconds`, `distanceM`, `bandId`, all optional | The new values |
| `SetEntry` | **`reps` and `weightKg` may be empty** | Otherwise a 0 would have to be made up |
| `TemplateExercise` | Target seconds and metres, optional; **target reps may be empty** | Plans |
| `ResistanceBand` (new) | Owner, name, optional note | The person's bands |

Every existing row stays exactly as it is, as weight and reps. The server checks that each set has what its type needs, and nothing else. A database check is recommended too.

**This isn't a purely additive change.** Letting `reps` be empty is safe for the data, but any older version of the app would fail on such a row. So the app must first ship able to read empty values, then the migration, then the new entry fields. Going back after the first timed set is saved needs a plan for those sets.

## What it touches

Logging and editing sets; plans and their targets; plan import ("3 x 30 s" becomes a time); previous values; progress, charts and records; gym comparison; program reports; workout totals; the account export; account deletion, for bands.

**Plank:** past sets stay as reps. The app can't know whether "45" meant seconds, so it must not convert them. Its type changes only for new sets, and the two histories are shown apart.

## Suggested order

| Step | What | Size | Needs |
|---|---|---|---|
| 1 | Approve the types, the comparison rules and the Plank rule | — | Owner |
| 2 | Code that can read empty values, with no visible change | M | Approval |
| 3 | The migration, tried on a copy first | S | **Separate approval** |
| 4 | Time: logging, plans, records | M | |
| 5 | Distance | S–M | |
| 6 | Bands | M | |

Start with time: it fixes Plank, and covers 5 of the 9 exercises that wait for this.

## Decisions needed

1. Are these four types right for a first version?
2. For carries, is the weight each hand's, or both together? Recommended: each hand's, labelled "per hand".
3. May the built-in Plank change to time for new sets?
4. Bands: named by the person (recommended), or a fixed list of colours? Colours differ between makers.
