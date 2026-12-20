/**
 * Exercise Explorer: the one list of muscles. The exercise picker's filters, the exercise mapping (exercise-targets.ts)
 * and the planned body map all use these ids, so a muscle tapped on the map will be the same filter as its button here.
 * A muscle is anatomy. An `emphasis` is a training idea: the part of one muscle an exercise leans towards. No exercise
 * isolates one. Nothing here is stored: `group` is the MuscleGroup the database already has.
 */
import type { MuscleGroup } from "@prisma/client";

export type Emphasis = "upper" | "middle" | "lower";
export type Area = "Upper body" | "Core" | "Lower body";
type Muscle = { label: string; plain: string; group: MuscleGroup; area: Area; emphases?: readonly Emphasis[]; note?: string; terms?: readonly string[] };
const define = <K extends string>(m: Record<K, Muscle>) => m;

export const MUSCLES = define({
  pectoralis_major: { label: "Chest", plain: "Pectoralis major", group: "CHEST", area: "Upper body", emphases: ["upper", "middle", "lower"], note: "Upper, middle and lower are emphases of one muscle. Every chest exercise works all of it.", terms: ["pecs", "pectorals"] },
  serratus_anterior: { label: "Serratus", plain: "Serratus anterior", group: "CHEST", area: "Upper body", terms: ["serratus anterior"] },
  deltoid_anterior: { label: "Front delts", plain: "Anterior deltoid", group: "SHOULDERS", area: "Upper body", terms: ["front deltoid", "anterior deltoid", "front shoulder", "delts"] },
  deltoid_lateral: { label: "Side delts", plain: "Lateral deltoid", group: "SHOULDERS", area: "Upper body", terms: ["side deltoid", "lateral deltoid", "side shoulder", "delts"] },
  deltoid_posterior: { label: "Rear delts", plain: "Posterior deltoid", group: "SHOULDERS", area: "Upper body", terms: ["rear deltoid", "posterior deltoid", "rear shoulder", "delts"] },
  rotator_cuff: { label: "Rotator cuff", plain: "Infraspinatus, teres minor, supraspinatus, subscapularis", group: "SHOULDERS", area: "Upper body", note: "Four small muscles. Only two lie near the surface, at the back of the shoulder blade.", terms: ["infraspinatus", "teres minor", "supraspinatus", "subscapularis"] },
  trapezius: { label: "Traps", plain: "Trapezius", group: "BACK", area: "Upper body", emphases: ["upper", "middle", "lower"], terms: ["trapezius"] },
  rhomboids: { label: "Rhomboids", plain: "Rhomboid major and minor", group: "BACK", area: "Upper body", note: "Under the middle of the trapezius, and worked with it." },
  latissimus_dorsi: { label: "Lats", plain: "Latissimus dorsi", group: "BACK", area: "Upper body", terms: ["latissimus dorsi"] },
  teres_major: { label: "Teres major", plain: "Teres major", group: "BACK", area: "Upper body" },
  erector_spinae: { label: "Lower back", plain: "Erector spinae, with the deeper stabilizers", group: "BACK", area: "Core", terms: ["erector spinae", "spinal erectors"] },
  biceps_brachii: { label: "Biceps", plain: "Biceps brachii", group: "BICEPS", area: "Upper body" },
  brachialis: { label: "Brachialis", plain: "Brachialis", group: "BICEPS", area: "Upper body", note: "Under the biceps, showing at the outer side of the arm." },
  brachioradialis: { label: "Brachioradialis", plain: "Brachioradialis", group: "FOREARMS", area: "Upper body" },
  triceps_brachii: { label: "Triceps", plain: "Triceps brachii", group: "TRICEPS", area: "Upper body" },
  forearm_flexors: { label: "Forearm flexors and grip", plain: "Wrist and finger flexors", group: "FOREARMS", area: "Upper body", terms: ["forearm flexors", "wrist flexors", "grip"] },
  forearm_extensors: { label: "Forearm extensors", plain: "Wrist and finger extensors", group: "FOREARMS", area: "Upper body", terms: ["wrist extensors"] },
  rectus_abdominis: { label: "Abs", plain: "Rectus abdominis", group: "CORE", area: "Core", terms: ["abdominals", "rectus abdominis"] },
  obliques: { label: "Obliques", plain: "External and internal obliques", group: "CORE", area: "Core", note: "The internal oblique lies under the external one. Exercises work them together." },
  transverse_abdominis: { label: "Deep abs", plain: "Transverse abdominis", group: "CORE", area: "Core", note: "A deep muscle that can't be seen from outside. The map marks the area over it.", terms: ["transverse abdominis"] },
  hip_flexors: { label: "Hip flexors", plain: "Iliopsoas, with the rectus femoris", group: "OTHER", area: "Lower body", note: "Mostly deep. The map marks the front of the hip.", terms: ["iliopsoas", "psoas"] },
  quadriceps: { label: "Quads", plain: "Quadriceps femoris", group: "QUADS", area: "Lower body", terms: ["quadriceps"] },
  hip_adductors: { label: "Inner thighs", plain: "Hip adductors", group: "OTHER", area: "Lower body", terms: ["adductors"] },
  gluteus_maximus: { label: "Glutes", plain: "Gluteus maximus", group: "GLUTES", area: "Lower body", terms: ["gluteus maximus"] },
  gluteus_medius_minimus: { label: "Side glutes (abductors)", plain: "Gluteus medius and minimus", group: "GLUTES", area: "Lower body", note: "The hip abductors. The minimus lies under the medius, and exercises work them together.", terms: ["side glutes", "gluteus medius", "gluteus minimus", "abductors"] },
  hamstrings: { label: "Hamstrings", plain: "Biceps femoris, semitendinosus, semimembranosus", group: "HAMSTRINGS", area: "Lower body" },
  gastrocnemius: { label: "Calves", plain: "Gastrocnemius", group: "CALVES", area: "Lower body", terms: ["gastrocnemius"] },
  soleus: { label: "Soleus", plain: "Soleus", group: "CALVES", area: "Lower body", note: "Under the gastrocnemius. Bent-knee calf raises lean towards it." },
  tibialis_anterior: { label: "Shins", plain: "Tibialis anterior", group: "CALVES", area: "Lower body", terms: ["tibialis anterior"] },
});

export type MuscleId = keyof typeof MUSCLES;
export const MUSCLE_IDS = Object.keys(MUSCLES) as MuscleId[];
/** "pectoralis_major" or, where an exercise leans towards a part, "pectoralis_major:upper". */
export type Target = MuscleId | `${MuscleId}:${Emphasis}`;
export type ExerciseTargets = { primary: Target[]; secondary: Target[] };

export const muscleOf = (t: Target) => t.split(":")[0] as MuscleId;
export const emphasisOf = (t: Target) => (t.split(":")[1] ?? null) as Emphasis | null;
/** "Upper chest" for an emphasis, "Chest" for the whole muscle. */
export function targetName(t: Target): string {
  const emphasis = emphasisOf(t), { label } = MUSCLES[muscleOf(t)];
  return emphasis ? `${emphasis[0].toUpperCase()}${emphasis.slice(1)} ${label.toLowerCase()}` : label;
}
/** How an exercise relates to a muscle, or to one emphasis of it: then only exercises that lean towards that part count. */
export function relationTo(e: ExerciseTargets, wanted: Target): "primary" | "secondary" | null {
  const hit = (ts: readonly Target[]) => ts.some((t) => t === wanted || (emphasisOf(wanted) === null && muscleOf(t) === wanted));
  return hit(e.primary) ? "primary" : hit(e.secondary) ? "secondary" : null;
}
