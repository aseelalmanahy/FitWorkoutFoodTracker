// THE list of places where a person chooses an exercise. Each must lead to the shared picker with its body map, and each
// `id` has its own walk in e2e-exercise-entry-points.cjs, which fails if one is missing. A code check
// (src/components/workouts/exercise-entry-points.test.ts) fails when a new place appears that isn't listed here.
// `pickers`: how many <ExercisePicker> that file has. `firstSheet`: it opens on a short list of its own, so it must show
// <PickerEntry> (all exercises, body muscles) on that sheet.
const FILES = {
  "workout-logger.tsx": { pickers: 1 },
  "swap-sheet.tsx": { pickers: 1, firstSheet: true },
  "plan-editor.tsx": { pickers: 1 },
  "program-builder.tsx": { pickers: 2, firstSheet: true },
  "plan-import.tsx": { pickers: 1 },
  "gyms-manager.tsx": { pickers: 1 },
};
/** Lists alternatives to read about, and changes nothing. */
const BROWSE_ONLY = ["exercise-details.tsx"];
const ENTRY_POINTS = [
  { id: "empty-workout-add", where: "Empty workout: Add exercise", file: "workout-logger.tsx" },
  { id: "plan-workout-add", where: "Workout from a plan: Add exercise", file: "workout-logger.tsx" },
  { id: "workout-swap", where: "Workout: Swap exercise", file: "swap-sheet.tsx" },
  { id: "plan-new-add", where: "New plan: Add exercise", file: "plan-editor.tsx" },
  { id: "plan-edit-add", where: "Edit plan: Add exercise", file: "plan-editor.tsx" },
  { id: "program-day-add", where: "Program, Edit a workout: Add exercise", file: "plan-editor.tsx" },
  { id: "builder-add", where: "Build my program: Add exercise", file: "program-builder.tsx" },
  { id: "builder-replace", where: "Build my program: Replace", file: "program-builder.tsx" },
  { id: "import-name", where: "Import: a matched exercise's name", file: "plan-import.tsx" },
  { id: "import-other", where: "Import: Search the library / Other", file: "plan-import.tsx" },
  { id: "import-add", where: "Import: Add an exercise", file: "plan-import.tsx" },
  { id: "by-hand-add", where: "Build the days here: Add an exercise", file: "plan-import.tsx" },
  { id: "gym-machine", where: "Gyms: a machine's exercise", file: "gyms-manager.tsx" },
];
module.exports = { FILES, BROWSE_ONLY, ENTRY_POINTS };
