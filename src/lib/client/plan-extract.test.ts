// CR-0023 (U-c1, U-c2): from an image's answer to the review's draft, in the browser. The server's answer is the text
// alone or the text with its doubts; either way the draft is what the review shows, and a doubt always ends up on a
// row, on a day, or as a warning. No recognizer and no network here: the reading is handed in.
import { describe, expect, it } from "vitest";
import type { PlanDoubt } from "@/lib/workout-import/cross-read";
import { markUnread } from "@/lib/workout-import/parse";
import { extractPlan } from "./plan-extract";

/** A file that is an image by its first bytes (what the import goes by, not its name). */
const image = (name = "sets reps columns.png") => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], name, { type: "image/png" });
const TEXT = ["3 DAY WORKOUT ROUTINE", "SESSION 1", "BENCH PRESS                 3               6-8", markUnread("SQUAT                 8               6-8", ["sets"]), "SESSION 2", "LEG CURL                 3               10-12"].join("\n");
const doubt = (line: number, field: PlanDoubt["field"], state: PlanDoubt["state"], reason: string): PlanDoubt => ({ line, field, state, reason });

describe("an image's answer becomes the review's draft", () => {
  it("the text alone, as the server answers when nothing is doubted (and as it always did)", async () => {
    const got = await extractPlan(image(), async () => TEXT.replace(/\s*\[\?sets\]/, ""));
    expect([got.kind, got.imagesRead]).toEqual(["image", 1]);
    expect(got.draft.days.map((d) => [d.name, d.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax, e.doubt])])).toEqual([
      ["SESSION 1", [["BENCH PRESS", 3, 6, 8, undefined], ["SQUAT", 8, 6, 8, undefined]]], ["SESSION 2", [["LEG CURL", 3, 10, 12, undefined]]],
    ]);
    expect(got.draft.warnings).toEqual([]);
  });

  it("the text with its doubts: each on its row or day; a marked number is empty; one that finds no place is a warning", async () => {
    const got = await extractPlan(image(), async () => ({ text: TEXT, doubts: [
      doubt(3, "sets", "empty", "read as 8 and as 3"), doubt(2, "reps", "confirm", "read with low confidence"), doubt(4, "boundary", "confirm", "only one reading of the image found this heading (“SESSION 2”)"),
      doubt(5, "boundary", "confirm", "the image has room for a heading just above this line, and none was read there"), doubt(77, "reps", "empty", "read as 6-8 and as 6-3"),
    ] }));
    const [bench, squat] = got.draft.days[0].exercises;
    expect([squat.sets, squat.doubt]).toEqual([null, { sets: { state: "empty", reason: "read as 8 and as 3" } }]);
    expect([bench.repsMin, bench.doubt]).toEqual([6, { reps: { state: "confirm", reason: "read with low confidence" } }]);
    expect(got.draft.days[1].doubt).toEqual({ boundary: "only one reading of the image found this heading (“SESSION 2”)" });
    expect(got.draft.days[1].exercises[0].doubt).toEqual({ boundary: "the image has room for a heading just above this line, and none was read there" });
    expect(got.draft.warnings).toEqual(["A line of the image (reps): read as 6-8 and as 6-3. Check every number against your image."]);
  });

  it("the mark in the text keeps a doubted number out even when its doubt never arrives", async () => {
    const got = await extractPlan(image(), async () => ({ text: TEXT }));
    expect(got.draft.days[0].exercises[1].sets).toBeNull();
    expect(got.draft.days[0].exercises[1].doubt?.sets?.state).toBe("empty");
  });

  it("what isn't a doubt is dropped, not trusted: the answer's shape is checked", async () => {
    const bad = [null, "sets", { line: "3", field: "sets", state: "empty", reason: "x" }, { line: 3, field: "sets", state: "empty" }, doubt(2, "sets", "confirm", "read with low confidence")] as unknown as PlanDoubt[];
    const got = await extractPlan(image(), async () => ({ text: TEXT, doubts: bad }));
    expect(got.draft.days[0].exercises.map((e) => e.doubt)).toEqual([{ sets: { state: "confirm", reason: "read with low confidence" } }, { sets: { state: "empty", reason: "two readings of the image disagree" } }]);
    const none = await extractPlan(image(), async () => ({ text: TEXT, doubts: "all of it" as unknown as PlanDoubt[] }));
    expect(none.draft.warnings).toEqual([]);
  });
});

describe("U-c1: the name offered for the program", () => {
  it("a plan's own title, read and borne out by a second reading, is offered; it is never filled in by this", async () => {
    const got = await extractPlan(image(), async () => ({ text: TEXT }));
    expect([got.nameSuggestion, got.draft.programName, got.draft.programNameRead]).toEqual(["3 DAY WORKOUT ROUTINE", "3 DAY WORKOUT ROUTINE", true]);
  });

  it("not when only one reading has the title, nor when the image could be read only once", async () => {
    expect((await extractPlan(image(), async () => ({ text: TEXT, doubts: [doubt(0, "title", "confirm", "only one reading of the image has this line")] }))).nameSuggestion).toBeNull();
    expect((await extractPlan(image(), async () => ({ text: TEXT, doubts: [doubt(-1, "reading", "confirm", "This image could be read only once.")] }))).nameSuggestion).toBeNull();
  });

  it("never the file's name, a slogan or a table's labels", async () => {
    const rows = TEXT.split("\n").slice(1).join("\n");
    const noTitle = await extractPlan(image("sets reps columns.png"), async () => rows);
    expect([noTitle.draft.programName, noTitle.draft.programNameRead, noTitle.nameSuggestion]).toEqual(["sets reps columns", undefined, null]);
    expect((await extractPlan(image(), async () => `BUILD STRENGTH. BUILD MUSCLE.\n${rows}`)).nameSuggestion).toBeNull();
    expect((await extractPlan(image(), async () => `DAY WORKOUT SETS & REPS\n${rows}`)).nameSuggestion).toBeNull();
  });
});
