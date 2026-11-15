import { PrismaClient, type MuscleGroup, type Equipment } from "@prisma/client";

const prisma = new PrismaClient();

// Built-in exercise library (userId = null). Users can add their own.
const EXERCISES: [string, MuscleGroup, Equipment][] = [
  ["Barbell Bench Press", "CHEST", "BARBELL"],
  ["Incline Barbell Bench Press", "CHEST", "BARBELL"],
  ["Dumbbell Bench Press", "CHEST", "DUMBBELL"],
  ["Dumbbell Incline Press", "CHEST", "DUMBBELL"],
  ["Machine Chest Press", "CHEST", "MACHINE"],
  ["Cable Fly", "CHEST", "CABLE"],
  ["Push-Up", "CHEST", "BODYWEIGHT"],
  ["Dip", "TRICEPS", "BODYWEIGHT"],
  ["Pull-Up", "BACK", "BODYWEIGHT"],
  ["Chin-Up", "BACK", "BODYWEIGHT"],
  ["Lat Pulldown", "BACK", "CABLE"],
  ["Seated Cable Row", "BACK", "CABLE"],
  ["Barbell Row", "BACK", "BARBELL"],
  ["One-Arm Dumbbell Row", "BACK", "DUMBBELL"],
  ["Chest-Supported Row", "BACK", "MACHINE"],
  ["Deadlift", "BACK", "BARBELL"],
  ["Overhead Press", "SHOULDERS", "BARBELL"],
  ["Seated Dumbbell Shoulder Press", "SHOULDERS", "DUMBBELL"],
  ["Dumbbell Lateral Raise", "SHOULDERS", "DUMBBELL"],
  ["Cable Lateral Raise", "SHOULDERS", "CABLE"],
  ["Face Pull", "SHOULDERS", "CABLE"],
  ["Rear Delt Fly", "SHOULDERS", "DUMBBELL"],
  ["Barbell Curl", "BICEPS", "BARBELL"],
  ["Dumbbell Curl", "BICEPS", "DUMBBELL"],
  ["Hammer Curl", "BICEPS", "DUMBBELL"],
  ["Cable Curl", "BICEPS", "CABLE"],
  ["Triceps Pushdown", "TRICEPS", "CABLE"],
  ["Overhead Cable Triceps Extension", "TRICEPS", "CABLE"],
  ["Skull Crusher", "TRICEPS", "BARBELL"],
  ["Back Squat", "QUADS", "BARBELL"],
  ["Front Squat", "QUADS", "BARBELL"],
  ["Leg Press", "QUADS", "MACHINE"],
  ["Hack Squat", "QUADS", "MACHINE"],
  ["Bulgarian Split Squat", "QUADS", "DUMBBELL"],
  ["Walking Lunge", "QUADS", "DUMBBELL"],
  ["Leg Extension", "QUADS", "MACHINE"],
  ["Romanian Deadlift", "HAMSTRINGS", "BARBELL"],
  ["Seated Leg Curl", "HAMSTRINGS", "MACHINE"],
  ["Lying Leg Curl", "HAMSTRINGS", "MACHINE"],
  ["Hip Thrust", "GLUTES", "BARBELL"],
  ["Cable Kickback", "GLUTES", "CABLE"],
  ["Standing Calf Raise", "CALVES", "MACHINE"],
  ["Seated Calf Raise", "CALVES", "MACHINE"],
  ["Plank", "CORE", "BODYWEIGHT"],
  ["Hanging Leg Raise", "CORE", "BODYWEIGHT"],
  ["Cable Crunch", "CORE", "CABLE"],
  ["Kettlebell Swing", "FULL_BODY", "KETTLEBELL"],
  // CR-0022 (owner-approved, CR-0021 review R1-R9): 81 additions. The 47 above are unchanged, in the same order.
  // Equipment marked ≈ in movement-patterns.ts (EQUIPMENT_DETAIL) is the nearest enum: a Smith machine is MACHINE, an
  // EZ-bar, trap bar or T-bar BARBELL, an ab wheel or medicine ball OTHER.
  ["Pec Deck Fly", "CHEST", "MACHINE"],
  ["Dumbbell Chest Fly", "CHEST", "DUMBBELL"],
  ["Incline Dumbbell Fly", "CHEST", "DUMBBELL"],
  ["Incline Machine Chest Press", "CHEST", "MACHINE"],
  ["Decline Barbell Bench Press", "CHEST", "BARBELL"],
  ["Decline Dumbbell Press", "CHEST", "DUMBBELL"],
  ["Smith Machine Bench Press", "CHEST", "MACHINE"],
  ["Smith Machine Incline Press", "CHEST", "MACHINE"],
  ["Cable Chest Press", "CHEST", "CABLE"],
  ["Incline Push-Up", "CHEST", "BODYWEIGHT"],
  ["Decline Push-Up", "CHEST", "BODYWEIGHT"],
  ["Close-Grip Bench Press", "TRICEPS", "BARBELL"],
  ["Single-Arm Lat Pulldown", "BACK", "CABLE"],
  ["T-Bar Row", "BACK", "BARBELL"],
  ["Single-Arm Cable Row", "BACK", "CABLE"],
  ["Machine High Row", "BACK", "MACHINE"],
  ["Straight-Arm Cable Pulldown", "BACK", "CABLE"],
  ["Dumbbell Pullover", "BACK", "DUMBBELL"],
  ["Inverted Row", "BACK", "BODYWEIGHT"],
  ["Arnold Press", "SHOULDERS", "DUMBBELL"],
  ["Machine Shoulder Press", "SHOULDERS", "MACHINE"],
  ["Standing Dumbbell Shoulder Press", "SHOULDERS", "DUMBBELL"],
  ["Reverse Pec Deck", "SHOULDERS", "MACHINE"],
  ["Cable Rear Delt Fly", "SHOULDERS", "CABLE"],
  ["Dumbbell Front Raise", "SHOULDERS", "DUMBBELL"],
  ["Cable Front Raise", "SHOULDERS", "CABLE"],
  ["Pike Push-Up", "SHOULDERS", "BODYWEIGHT"],
  ["EZ-Bar Curl", "BICEPS", "BARBELL"],
  ["Incline Dumbbell Curl", "BICEPS", "DUMBBELL"],
  ["EZ-Bar Preacher Curl", "BICEPS", "BARBELL"],
  ["Machine Preacher Curl", "BICEPS", "MACHINE"],
  ["Concentration Curl", "BICEPS", "DUMBBELL"],
  ["Bayesian Cable Curl", "BICEPS", "CABLE"],
  ["Cable Rope Hammer Curl", "BICEPS", "CABLE"],
  ["Reverse Curl", "FOREARMS", "BARBELL"],
  ["Wrist Curl", "FOREARMS", "BARBELL"],
  ["Reverse Wrist Curl", "FOREARMS", "BARBELL"],
  ["Single-Arm Cable Triceps Pushdown", "TRICEPS", "CABLE"],
  ["Dumbbell Overhead Triceps Extension", "TRICEPS", "DUMBBELL"],
  ["Lying Dumbbell Triceps Extension", "TRICEPS", "DUMBBELL"],
  ["Close-Grip Push-Up", "TRICEPS", "BODYWEIGHT"],
  ["Machine Triceps Extension", "TRICEPS", "MACHINE"],
  ["Dumbbell Goblet Squat", "QUADS", "DUMBBELL"],
  ["Dumbbell Squat", "QUADS", "DUMBBELL"],
  ["Smith Machine Squat", "QUADS", "MACHINE"],
  ["Split Squat", "QUADS", "DUMBBELL"],
  ["Reverse Lunge", "QUADS", "DUMBBELL"],
  ["Forward Lunge", "QUADS", "DUMBBELL"],
  ["Step-Up", "QUADS", "DUMBBELL"],
  ["Dumbbell Romanian Deadlift", "HAMSTRINGS", "DUMBBELL"],
  ["Single-Leg Romanian Deadlift", "HAMSTRINGS", "DUMBBELL"],
  ["Stiff-Leg Deadlift", "HAMSTRINGS", "BARBELL"],
  ["Nordic Hamstring Curl", "HAMSTRINGS", "BODYWEIGHT"],
  ["Standing Leg Curl", "HAMSTRINGS", "MACHINE"],
  ["Good Morning", "HAMSTRINGS", "BARBELL"],
  ["Glute Bridge", "GLUTES", "BODYWEIGHT"],
  ["Machine Hip Thrust", "GLUTES", "MACHINE"],
  ["Single-Leg Hip Thrust", "GLUTES", "BODYWEIGHT"],
  ["Cable Pull-Through", "GLUTES", "CABLE"],
  ["Machine Hip Abduction", "GLUTES", "MACHINE"],
  ["Cable Hip Abduction", "GLUTES", "CABLE"],
  ["Machine Hip Adduction", "OTHER", "MACHINE"],
  ["Single-Leg Standing Calf Raise", "CALVES", "DUMBBELL"],
  ["Dumbbell Standing Calf Raise", "CALVES", "DUMBBELL"],
  ["Leg Press Calf Raise", "CALVES", "MACHINE"],
  ["Dead Bug", "CORE", "BODYWEIGHT"],
  ["Bird Dog", "CORE", "BODYWEIGHT"],
  ["Pallof Press", "CORE", "CABLE"],
  ["Ab Wheel Rollout", "CORE", "OTHER"],
  ["Reverse Crunch", "CORE", "BODYWEIGHT"],
  ["Bicycle Crunch", "CORE", "BODYWEIGHT"],
  ["Decline Crunch", "CORE", "BODYWEIGHT"],
  ["Russian Twist", "CORE", "BODYWEIGHT"],
  ["Lying Leg Raise", "CORE", "BODYWEIGHT"],
  ["Trap-Bar Deadlift", "BACK", "BARBELL"],
  ["Sumo Deadlift", "BACK", "BARBELL"],
  ["Kettlebell Goblet Squat", "QUADS", "KETTLEBELL"],
  ["Dumbbell Thruster", "FULL_BODY", "DUMBBELL"],
  ["Burpee", "FULL_BODY", "BODYWEIGHT"],
  ["Bodyweight Squat", "QUADS", "BODYWEIGHT"],
  ["Medicine Ball Slam", "FULL_BODY", "OTHER"],
];

/** Any fixed number: the advisory lock that lets only one seed run at a time, per database. */
const SEED_LOCK = 4_722_022;

/**
 * CR-0022: repeatable, duplicate-safe and concurrency-safe. Only adds: an existing built-in (any case) is never
 * renamed, changed or deleted, so ids, history, plans, alternatives and gym machines stay as they are. Built-ins have
 * no database constraint against duplicates (PostgreSQL treats every NULL userId as distinct), so two runs at once are
 * serialized by a transaction-scoped advisory lock, and names are compared without case.
 */
async function main() {
  const lower = EXERCISES.map(([name]) => name.toLowerCase());
  const twice = lower.filter((n, i) => lower.indexOf(n) !== i);
  if (twice.length) throw new Error(`The seed lists these names twice (any case): ${twice.join(", ")}`);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${SEED_LOCK})::text`;
    const have = new Set((await tx.exercise.findMany({ where: { userId: null }, select: { name: true } })).map((e) => e.name.toLowerCase()));
    const missing = EXERCISES.filter(([name]) => !have.has(name.toLowerCase()));
    if (missing.length) await tx.exercise.createMany({ data: missing.map(([name, primaryMuscle, equipment]) => ({ name, primaryMuscle, equipment })) });
    return missing.length;
  }, { maxWait: 60_000, timeout: 60_000 });
  console.log(`Seeded ${created} built-in exercises (${EXERCISES.length} total).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
