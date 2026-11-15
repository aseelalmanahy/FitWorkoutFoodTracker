/**
 * CR-0020 (exercise library addendum, owner-approved scope): other names people use for the built-in exercises, so
 * search and plan import find the right one. Reviewed by hand; nothing here is generated.
 *
 * - Keyed by the built-in exercise's name (ids differ per database). Only built-ins have aliases.
 * - `exact`: the text names that one exercise. Plan import chooses it by itself, still showing what the plan said. Only
 *   when the text implies the same equipment and the same one- or two-side form as the exercise, and no other built-in
 *   or alias reads the same. Grip, attachment and stance variants of one exercise are aliases of it (the plan's wording
 *   stays in the review), so a person's history isn't split.
 * - `suggest` (the default): the text could mean more than one exercise, or one that may be added later (a dumbbell
 *   RDL). Import only puts its targets first among the suggestions, for the person to choose. CR-0023: in the order
 *   they are listed here (the likeliest first), as one-tap choices; never chosen for the person.
 *
 * Spelling differences that the shared normalizer already treats as the same name (spacing: "Lat Pull Down", "Tricep
 * Pushdown", "Skullcrusher"; plurals: "Leg Raises") aren't listed. `src/lib/exercise-search.test.ts` checks every rule.
 */
export type AliasKind = "exact" | "suggest";
export interface ExerciseAlias { text: string; kind: AliasKind; targets: readonly string[] }

const exact = (target: string, ...texts: string[]): ExerciseAlias[] => texts.map((text) => ({ text, kind: "exact", targets: [target] }));
const suggest = (text: string, ...targets: string[]): ExerciseAlias => ({ text, kind: "suggest", targets });

export const EXERCISE_ALIASES: readonly ExerciseAlias[] = [
  ...exact("Barbell Bench Press", "Bench Press", "Flat Bench Press", "BB Bench", "BB Bench Press"),
  ...exact("Dumbbell Bench Press", "DB Bench", "DB Bench Press"),
  ...exact("Overhead Press", "OHP", "Military Press", "Barbell Shoulder Press"),
  ...exact("Romanian Deadlift", "BB RDL", "Barbell RDL"),
  ...exact("Seated Leg Curl", "Seated Hamstring Curl"),
  ...exact("Lying Leg Curl", "Lying Hamstring Curl", "Prone Leg Curl"),
  ...exact("Rear Delt Fly", "Bent-Over Dumbbell Reverse Fly", "Dumbbell Reverse Fly"),
  // CR-0023 (W-c1): one alias per reading. "Tricep Press Down" also reads as "Triceps Pressdown" (spacing, plural), so a
  // second alias for that spelling would make both ambiguous and neither would choose.
  // CR-0023 (owner's three-table plan): a V-bar is one more attachment on the same cable, like the rope and the straight bar.
  ...exact("Triceps Pushdown", "Rope Pushdown", "Rope Triceps Pushdown", "Straight-Bar Pushdown", "Straight-Bar Triceps Pushdown", "Cable Pushdown", "Tricep Press Down", "V-Bar Pushdown", "V-Bar Cable Pushdown"),
  ...exact("Bulgarian Split Squat", "Bulgarian Squat", "Rear-Foot-Elevated Split Squat"),
  // CR-0023 (W4): "front" is how the bar is pulled (to the chest), which is this exercise; the plan's wording stays in the review.
  ...exact("Lat Pulldown", "Wide-Grip Lat Pulldown", "Close-Grip Lat Pulldown", "Neutral-Grip Lat Pulldown", "Underhand Lat Pulldown", "Wide Grip Front Lat Pulldown", "Front Lat Pulldown"),
  // CR-0022: "High-to-Low Cable Fly" is the same words in another order, so the normalizer already reads it as this one.
  // CR-0023 (owner's three-table plan): the angle of a cable crossover is a variant of this exercise too ("Low-to-High
  // Cable Crossover" is the same words in another order).
  ...exact("Cable Fly", "Cable Crossover", "Low-to-High Cable Fly", "High-to-Low Cable Crossover"),
  ...exact("Push-Up", "Press-Up"),
  ...exact("Skull Crusher", "Lying Triceps Extension"),
  ...exact("Hip Thrust", "Barbell Hip Thrust"),
  ...exact("One-Arm Dumbbell Row", "Single-Arm Dumbbell Row"),
  // CR-0022 (owner-approved, CR-0021 review): a technique change on the same bar keeps one history.
  // CR-0023 (W-c1): "Barbell Bent Over Row" is also "Bent Over Barbell Row" (the same words in another order): one alias.
  ...exact("Barbell Row", "Pendlay Row", "Barbell Bent Over Row"),
  // CR-0023 (W4): the text names the one library exercise and its equipment.
  ...exact("Hammer Curl", "Dumbbell Hammer Curl"),
  ...exact("Face Pull", "Cable Face Pull"),
  // CR-0022: aliases of the 81 additions. Word-order variants ("Hip Abduction Machine") need none (review R5).
  ...exact("Pec Deck Fly", "Pec Deck", "Pec Fly Machine", "Machine Fly"),
  ...exact("Dumbbell Chest Fly", "Dumbbell Fly", "DB Fly", "Flat Dumbbell Fly"),
  ...exact("Reverse Pec Deck", "Rear Delt Machine", "Reverse Fly Machine"),
  ...exact("Cable Rope Hammer Curl", "Rope Hammer Curl"),
  ...exact("EZ-Bar Curl", "EZ Curl"),
  ...exact("Dumbbell Romanian Deadlift", "DB RDL", "Dumbbell RDL"),
  ...exact("Stiff-Leg Deadlift", "SLDL", "Stiff-Legged Deadlift"),
  ...exact("Trap-Bar Deadlift", "Hex Bar Deadlift"),
  ...exact("Machine Hip Abduction", "Hip Abductor"),
  // CR-0023 (owner's three-table plan): the inner-thigh machine is the hip adduction machine, by its other name.
  ...exact("Machine Hip Adduction", "Hip Adductor", "Inner Thigh Machine"),
  suggest("Shoulder Press", "Overhead Press", "Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press", "Machine Shoulder Press"),
  suggest("RDL", "Romanian Deadlift", "Dumbbell Romanian Deadlift", "Single-Leg Romanian Deadlift"),
  suggest("Leg Curl", "Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl"),
  suggest("Reverse Fly", "Rear Delt Fly", "Reverse Pec Deck", "Cable Rear Delt Fly"),
  suggest("Leg Raise", "Hanging Leg Raise", "Lying Leg Raise"),
  suggest("Chest Fly", "Cable Fly", "Pec Deck Fly", "Dumbbell Chest Fly"),
  suggest("Calf Raise", "Standing Calf Raise", "Seated Calf Raise", "Single-Leg Standing Calf Raise", "Dumbbell Standing Calf Raise", "Leg Press Calf Raise"),
  suggest("Lateral Raise", "Dumbbell Lateral Raise", "Cable Lateral Raise"),
  suggest("Side Raise", "Dumbbell Lateral Raise", "Cable Lateral Raise"),
  // CR-0022 (review R1, R2): the plan's name doesn't say the equipment, so the person chooses.
  suggest("Goblet Squat", "Dumbbell Goblet Squat", "Kettlebell Goblet Squat"),
  suggest("Preacher Curl", "EZ-Bar Preacher Curl", "Machine Preacher Curl"),
  suggest("Lunge", "Walking Lunge", "Forward Lunge", "Reverse Lunge"),
  suggest("Front Raise", "Dumbbell Front Raise", "Cable Front Raise"),
  suggest("Chest Press", "Machine Chest Press", "Cable Chest Press", "Incline Machine Chest Press"),
  suggest("Hip Abduction", "Machine Hip Abduction", "Cable Hip Abduction"),
  // CR-0023 (W-c14, owner W-3): one tap, never chosen for the person. "Bent-Over Row" names no equipment; a "Barbell
  // Squat" could be a front squat; "Squat" alone is usually the back squat, so that comes first. A suggest alias's
  // targets are offered in this order (W-c15).
  suggest("Bent-Over Row", "Barbell Row", "One-Arm Dumbbell Row"),
  suggest("Barbell Squat", "Back Squat", "Front Squat"),
  suggest("Squat", "Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"),
  suggest("Overhead Triceps Extension", "Dumbbell Overhead Triceps Extension", "Overhead Cable Triceps Extension"),
  suggest("Dumbbell Shoulder Press", "Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"),
  suggest("Incline Curl", "Incline Dumbbell Curl"),
  // CR-0023 (owner's three-table plan): the plan names two exercises on one line, so it is the person's choice.
  suggest("Dumbbell/Machine Chest Bench Press", "Dumbbell Bench Press", "Machine Chest Press"),
];
