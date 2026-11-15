/**
 * Multi-gym: which built-in exercises can stand in for each other, by movement pattern, reviewed by hand against the
 * 47 built-in exercises. The same primary muscle isn't enough (a cable fly doesn't replace a bench press), so each
 * exercise belongs to one pattern of comparable joint actions, and an alternative must share it. Nothing here is
 * generated. An alternative is always shown and recorded as a substitution, never as the same exercise; the person's
 * own exercises have no pattern, so they're offered only when the person chose them as a swap before.
 */
import type { Equipment } from "@prisma/client";

export const PATTERNS = {
  horizontal_press: "Horizontal press",
  incline_press: "Incline press",
  chest_fly: "Chest fly",
  vertical_press: "Overhead press",
  dip: "Dip",
  vertical_pull: "Vertical pull",
  horizontal_pull: "Row",
  hip_hinge: "Hip hinge",
  squat: "Squat",
  single_leg: "Single-leg squat or lunge",
  knee_extension: "Knee extension",
  knee_flexion: "Knee flexion",
  hip_extension: "Hip extension",
  lateral_raise: "Lateral raise",
  rear_delt: "Rear delt",
  elbow_flexion: "Elbow flexion (curl)",
  elbow_extension: "Elbow extension (triceps)",
  calf_raise: "Calf raise",
  trunk_flexion: "Trunk flexion",
  anti_extension: "Anti-extension (plank)",
  hip_hinge_ballistic: "Ballistic hinge",
  // CR-0022: patterns of the 81 additions, each with at least 2 members.
  shoulder_extension: "Straight-arm pull",
  front_raise: "Front raise",
  hip_abduction: "Hip abduction",
} as const;
export type Pattern = keyof typeof PATTERNS;

/**
 * Built-in exercise name → its pattern. Every built-in exercise is listed; a test checks it against the seed. `null`
 * is a reviewed "none": nothing in the library is equivalent, so no alternatives are offered automatically.
 */
export const BUILT_IN_PATTERNS: Record<string, Pattern | null> = {
  "Barbell Bench Press": "horizontal_press", "Dumbbell Bench Press": "horizontal_press", "Machine Chest Press": "horizontal_press", "Push-Up": "horizontal_press",
  "Incline Barbell Bench Press": "incline_press", "Dumbbell Incline Press": "incline_press",
  "Cable Fly": "chest_fly",
  "Overhead Press": "vertical_press", "Seated Dumbbell Shoulder Press": "vertical_press",
  "Dip": "dip",
  "Pull-Up": "vertical_pull", "Chin-Up": "vertical_pull", "Lat Pulldown": "vertical_pull",
  "Seated Cable Row": "horizontal_pull", "Barbell Row": "horizontal_pull", "One-Arm Dumbbell Row": "horizontal_pull", "Chest-Supported Row": "horizontal_pull",
  "Deadlift": "hip_hinge", "Romanian Deadlift": "hip_hinge",
  "Back Squat": "squat", "Front Squat": "squat", "Leg Press": "squat", "Hack Squat": "squat",
  "Bulgarian Split Squat": "single_leg", "Walking Lunge": "single_leg",
  "Leg Extension": "knee_extension",
  "Seated Leg Curl": "knee_flexion", "Lying Leg Curl": "knee_flexion",
  "Hip Thrust": "hip_extension", "Cable Kickback": "hip_extension",
  "Dumbbell Lateral Raise": "lateral_raise", "Cable Lateral Raise": "lateral_raise",
  "Face Pull": "rear_delt", "Rear Delt Fly": "rear_delt",
  "Barbell Curl": "elbow_flexion", "Dumbbell Curl": "elbow_flexion", "Hammer Curl": "elbow_flexion", "Cable Curl": "elbow_flexion",
  "Triceps Pushdown": "elbow_extension", "Overhead Cable Triceps Extension": "elbow_extension", "Skull Crusher": "elbow_extension",
  "Standing Calf Raise": "calf_raise", "Seated Calf Raise": "calf_raise",
  "Cable Crunch": "trunk_flexion", "Hanging Leg Raise": "trunk_flexion",
  "Plank": "anti_extension",
  "Kettlebell Swing": "hip_hinge_ballistic",
  // CR-0022 (owner-approved, CR-0021 review R1-R9).
  "Decline Barbell Bench Press": "horizontal_press", "Decline Dumbbell Press": "horizontal_press", "Smith Machine Bench Press": "horizontal_press", "Cable Chest Press": "horizontal_press",
  "Incline Push-Up": "horizontal_press", "Close-Grip Bench Press": "horizontal_press", "Close-Grip Push-Up": "horizontal_press",
  "Incline Machine Chest Press": "incline_press", "Smith Machine Incline Press": "incline_press", "Decline Push-Up": "incline_press",
  "Pec Deck Fly": "chest_fly", "Dumbbell Chest Fly": "chest_fly", "Incline Dumbbell Fly": "chest_fly",
  "Arnold Press": "vertical_press", "Machine Shoulder Press": "vertical_press", "Standing Dumbbell Shoulder Press": "vertical_press", "Pike Push-Up": "vertical_press",
  "Single-Arm Lat Pulldown": "vertical_pull",
  "T-Bar Row": "horizontal_pull", "Single-Arm Cable Row": "horizontal_pull", "Machine High Row": "horizontal_pull", "Inverted Row": "horizontal_pull",
  "Straight-Arm Cable Pulldown": "shoulder_extension", "Dumbbell Pullover": "shoulder_extension",
  "Dumbbell Romanian Deadlift": "hip_hinge", "Single-Leg Romanian Deadlift": "hip_hinge", "Stiff-Leg Deadlift": "hip_hinge", "Good Morning": "hip_hinge",
  "Trap-Bar Deadlift": "hip_hinge", "Sumo Deadlift": "hip_hinge",
  "Dumbbell Goblet Squat": "squat", "Kettlebell Goblet Squat": "squat", "Dumbbell Squat": "squat", "Smith Machine Squat": "squat", "Bodyweight Squat": "squat",
  "Split Squat": "single_leg", "Reverse Lunge": "single_leg", "Forward Lunge": "single_leg", "Step-Up": "single_leg",
  "Nordic Hamstring Curl": "knee_flexion", "Standing Leg Curl": "knee_flexion",
  // R4: Cable Pull-Through is glute work beside the hip thrusts, not an alternative to a deadlift.
  "Glute Bridge": "hip_extension", "Machine Hip Thrust": "hip_extension", "Single-Leg Hip Thrust": "hip_extension", "Cable Pull-Through": "hip_extension",
  "Machine Hip Abduction": "hip_abduction", "Cable Hip Abduction": "hip_abduction",
  "Reverse Pec Deck": "rear_delt", "Cable Rear Delt Fly": "rear_delt",
  "Dumbbell Front Raise": "front_raise", "Cable Front Raise": "front_raise",
  "EZ-Bar Curl": "elbow_flexion", "Incline Dumbbell Curl": "elbow_flexion", "EZ-Bar Preacher Curl": "elbow_flexion", "Machine Preacher Curl": "elbow_flexion",
  "Concentration Curl": "elbow_flexion", "Bayesian Cable Curl": "elbow_flexion", "Cable Rope Hammer Curl": "elbow_flexion", "Reverse Curl": "elbow_flexion",
  "Single-Arm Cable Triceps Pushdown": "elbow_extension", "Dumbbell Overhead Triceps Extension": "elbow_extension", "Lying Dumbbell Triceps Extension": "elbow_extension",
  "Machine Triceps Extension": "elbow_extension",
  "Single-Leg Standing Calf Raise": "calf_raise", "Dumbbell Standing Calf Raise": "calf_raise", "Leg Press Calf Raise": "calf_raise",
  "Reverse Crunch": "trunk_flexion", "Bicycle Crunch": "trunk_flexion", "Decline Crunch": "trunk_flexion", "Lying Leg Raise": "trunk_flexion",
  "Dead Bug": "anti_extension", "Bird Dog": "anti_extension", "Ab Wheel Rollout": "anti_extension",
  // Reviewed "none": no automatic alternatives.
  "Wrist Curl": null, "Reverse Wrist Curl": null, "Machine Hip Adduction": null, "Pallof Press": null, "Russian Twist": null,
  "Dumbbell Thruster": null, "Burpee": null, "Medicine Ball Slam": null,
};

/**
 * CR-0022 (review item 5): built-ins whose real equipment has no enum value of its own, so they're filed under the
 * nearest one. A gym's equipment list says only "Machine" or "Barbell", which can't confirm a Smith machine or a trap
 * bar: such an alternative is never claimed as available, only as needing that equipment, for the person to check.
 */
export const EQUIPMENT_DETAIL: Record<string, string> = {
  "Smith Machine Bench Press": "a Smith machine", "Smith Machine Incline Press": "a Smith machine", "Smith Machine Squat": "a Smith machine",
  "EZ-Bar Curl": "an EZ-bar", "EZ-Bar Preacher Curl": "an EZ-bar and a preacher bench", "T-Bar Row": "a T-bar or landmine",
  "Trap-Bar Deadlift": "a trap bar", "Ab Wheel Rollout": "an ab wheel", "Medicine Ball Slam": "a medicine ball",
};

export type CandidateExercise = { id: string; name: string; userId: string | null; equipment: Equipment };
/**
 * `available`: the gym's equipment includes the exercise's kind, or nothing is set up (unknown). `needs`: specific
 * equipment the gym's list can't confirm (EQUIPMENT_DETAIL); such an alternative is never marked available while the
 * gym's equipment is known, so the app doesn't claim a Smith machine because the gym has machines.
 */
export type Alternative = CandidateExercise & { reason: "same-pattern" | "used-before"; pattern: string | null; available: boolean; needs: string | null };

/**
 * Alternatives for a planned exercise: built-in exercises of the same movement pattern, and any exercise the person
 * swapped in for it before. With a gym's equipment known, each is marked available or not (bodyweight always is);
 * available ones come first. Without equipment set up, all are shown as unknown availability (available: true).
 */
export function findAlternatives(planned: { id: string; name: string; userId: string | null }, library: CandidateExercise[], { equipment, usedBefore = [] }: { equipment: Equipment[] | null; usedBefore?: string[] }): Alternative[] {
  const pattern = planned.userId === null ? BUILT_IN_PATTERNS[planned.name] ?? null : null;
  const needsOf = (ex: CandidateExercise) => (ex.userId === null ? EQUIPMENT_DETAIL[ex.name] ?? null : null);
  const has = (ex: CandidateExercise) => equipment === null || (needsOf(ex) === null && (ex.equipment === "BODYWEIGHT" || equipment.includes(ex.equipment)));
  const patternOf = (ex: CandidateExercise) => { const p = ex.userId === null ? BUILT_IN_PATTERNS[ex.name] : null; return p ? PATTERNS[p] : null; };
  const out = new Map<string, Alternative>();
  for (const id of usedBefore) {
    const ex = library.find((x) => x.id === id);
    if (ex && ex.id !== planned.id) out.set(ex.id, { ...ex, reason: "used-before", pattern: patternOf(ex), available: has(ex), needs: needsOf(ex) });
  }
  if (pattern) {
    for (const ex of library) {
      if (ex.id === planned.id || ex.userId !== null || out.has(ex.id)) continue;
      if (BUILT_IN_PATTERNS[ex.name] === pattern) out.set(ex.id, { ...ex, reason: "same-pattern", pattern: PATTERNS[pattern], available: has(ex), needs: needsOf(ex) });
    }
  }
  return [...out.values()].sort((a, b) => Number(b.available) - Number(a.available) || Number(b.reason === "used-before") - Number(a.reason === "used-before") || a.name.localeCompare(b.name));
}

/** Where a set's history belongs: the exercise, and the specific machine if one was chosen (else the shared history). */
export const contextKey = (exerciseId: string, gymEquipmentId: string | null | undefined) => `${exerciseId}|${gymEquipmentId ?? ""}`;
