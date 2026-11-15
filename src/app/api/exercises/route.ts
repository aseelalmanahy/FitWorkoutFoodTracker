import { route, parseBody, HttpError } from "@/lib/server/api";
import { exerciseSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";
import { sameNameIgnoringCase, visibleExercises } from "@/lib/server/workouts";

/**
 * The exercises the person can see: the built-in ones and their own. CR-0020 (X-2): the list without a search is
 * complete. The picker and plan import load it once and search it on the device, so a cap of 200 silently hid every
 * exercise after the 200th, from the list, its search and import matching. A search on the server (`q`) stays bounded.
 */
export const GET = route(async (req, { user }) => {
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const exercises = await prisma.exercise.findMany({
    where: { ...visibleExercises(user.id), ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
    orderBy: { name: "asc" },
    ...(q ? { take: 200 } : {}),
  });
  return { exercises };
});

export const POST = route(async (req, { user }) => {
  const input = await parseBody(req, exerciseSchema);
  // CR-0022 (review): Prisma's case-insensitive `equals` is SQL ILIKE, where "_" and "%" are wildcards ("Lat%" matched
  // Lat Pulldown). Its rows are only candidates; the name must be the same, ignoring case.
  const clash = (await prisma.exercise.findMany({
    where: { ...visibleExercises(user.id), name: { equals: input.name, mode: "insensitive" } },
  })).find((e) => sameNameIgnoringCase(e.name, input.name));
  if (clash) throw new HttpError(409, `"${clash.name}" already exists`);
  const exercise = await prisma.exercise.create({ data: { ...input, userId: user.id } });
  return { exercise };
});
