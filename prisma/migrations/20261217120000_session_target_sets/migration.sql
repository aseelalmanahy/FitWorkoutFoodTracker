-- QA17-9 (MIG-TARGET): the number of sets a workout's exercise was planned with, kept with the workout. Additive and
-- backward-compatible: one nullable column with no default, so no existing row is rewritten. Null means not recorded:
-- an exercise added during the workout, or a workout from before this column whose plan has changed since.

-- AlterTable
ALTER TABLE "SessionExercise" ADD COLUMN     "targetSets" INTEGER;
