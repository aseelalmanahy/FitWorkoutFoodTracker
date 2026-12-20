// Phase 3 in real browsers, on the production build: importing a workout plan from every supported kind of file, and
// refusing hostile ones. Every request the page makes is recorded: a document must never be uploaded; an image (or a
// scanned page) goes once to the reader and comes back as text; only the confirmed draft is saved.
//   BASE_URL=… DATABASE_URL=<designated test database> node scripts/e2e-workout-import.cjs
//
// CR-0023 (W5): the review is compact days now. At this suite's 1200 px every day is on the page, as before; weight,
// unit, rest, notes, remove, move and "Start a new day here" are behind each row's "More" (opened here where a check
// needs them; open by itself when the plan gave one of those values, or the row was added by hand). A phone-size block
// (390 x 664, `phone`) checks one day at a time, the one-tap choices, "Next" and "Review and save", with the reader
// stubbed in the browser so what it "read" is fixed.
//
// Required as a module (docs/qa-evidence/CR-0023/scripts/workout-review-harness.cr23.cjs does, to run the same checks
// against the real component with no server), it only hands out its helpers: no target is checked, nothing connects.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const { docx, xlsx, screenshot, textPdf, scannedPdf, zip, PLAN_LINES, THREE_COLUMN_PLAN, threeColumnPdf, threeColumnImage, threeColumnScannedPdf } = require("./lib/plan-fixtures.cjs");
const MAIN = require.main === module;
const target = MAIN ? require("./lib/test-target-guard.cjs").requireSafeTarget() : null;

const BASE = MAIN ? target.baseUrl : null;
const prisma = MAIN ? new PrismaClient({ datasources: { db: { url: target.databaseUrl } } }) : null;
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
/** CR-0023: an iPhone 13's page size, as the phone preview reports it. Scrolling is instant, so where "Next" went can be checked at once. */
const PHONE = { viewport: { width: 390, height: 664 }, reducedMotion: "reduce" };

async function signedIn(browser, label, context = { viewport: { width: 1200, height: 900 } }) {
  const { user, token } = await createSignedInUser(prisma, `wimpe2e${label}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Importer", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  const ctx = await target.guardContext(await browser.newContext(context));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage();
  const sent = [];
  page.on("request", (r) => { if (r.method() !== "GET") sent.push({ path: new URL(r.url()).pathname, bytes: r.postDataBuffer()?.length ?? 0, head: (r.postDataBuffer() ?? Buffer.alloc(0)).subarray(0, 5).toString("latin1") }); });
  await page.goto(`${BASE}/workouts/import`);
  await page.getByTestId("import-file").waitFor();
  await page.waitForFunction(() => !document.querySelector("[data-testid=import-file]").disabled, null, { timeout: 15000 });
  assert.equal(await page.getByText("Nothing is saved until you press Save.").count(), 1, "the file chooser says when it saves");
  return { user, page, sent };
}
async function choose(page, name, buffer, mimeType) {
  await page.getByTestId("import-file").setInputFiles({ name, mimeType, buffer });
  await page.waitForFunction(() => !document.querySelector("[data-testid=import-busy]"), null, { timeout: 60000 });
}
const rows = (page) => page.getByTestId("import-row");
/**
 * CR-0020: a row's exercise is chosen in the shared exercise picker (search, the row's suggestions, Skip, New exercise),
 * no longer in a long list. `how`: { label } searches for that exercise and picks it; "skip"; or "new".
 */
async function chooseExercise(page, row, how) {
  await row.getByTestId("import-exercise").click();
  const picker = page.getByRole("dialog", { name: "Choose exercise" });
  await picker.waitFor();
  if (how === "skip") await picker.getByTestId("picker-skip").click();
  else if (how === "new") await picker.getByTestId("picker-new").click();
  else {
    await picker.getByPlaceholder("Search exercises").fill(how.label);
    await picker.getByTestId("picker-result").filter({ hasText: how.label }).first().click();
  }
  await picker.waitFor({ state: "hidden" });
}
const sources = async (page) => (await rows(page).allInnerTexts()).map((t) => /From the plan: (.*)/.exec(t)?.[1] ?? "");
/** CR-0023: a row's weight, unit, rest, notes, remove, move and "Start a new day here" are behind its "More". Opens it if it is closed. */
async function openMore(row) {
  const more = row.getByTestId("import-more");
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  await row.getByTestId("import-more-panel").waitFor();
}
const moreIsOpen = async (row) => (await row.getByTestId("import-more").getAttribute("aria-expanded")) === "true";
/**
 * CR-0023 (U-c5): one list decides what can be saved, and the status line and the bar say the same. Never "Everything
 * is filled in" while Save is held back, and never something left to check while Save is offered.
 */
async function statusAgrees(page, when) {
  const held = await page.getByTestId("import-save").isDisabled();
  const status = await page.getByTestId("import-status").innerText(), bar = await page.getByTestId("import-bar-state").innerText();
  assert.equal(/Everything is filled in/.test(status), !held, `${when}: the status line (“${status}”) agrees with Save (${held ? "held back" : "offered"})`);
  assert.equal(/Everything is filled in/.test(bar), !held, `${when}: the bar (“${bar}”) agrees with Save`);
  assert.equal(await page.getByTestId("import-next").innerText(), held ? "Next" : "Review and save", `${when}: the bar's button`);
  assert.equal(await page.getByTestId("import-save").count(), 1, `${when}: one Save`);
}
const noDocumentUploaded = (sent, label) => {
  const others = sent.filter((r) => r.path !== "/api/workouts/import" && r.path !== "/api/workouts/import/ocr");
  assert.deepEqual(others.map((r) => r.path), [], `${label}: nothing else was sent`);
  for (const r of sent) assert.ok(!["%PDF-", "PK\u0003\u0004"].includes(r.head), `${label}: no document was uploaded`);
};

async function fullImport(browser) {
  const { user, page, sent } = await signedIn(browser, "full");
  const text = PLAN_LINES.join("\n").replace("RDL 3x10", "RDL 3x10\nNotes: rest as needed\nFace Pull 3x15 @ 20").replace("Pull-Up 3x8", "Pull-Up 3xAMRAP");
  await choose(page, "strength-block.txt", Buffer.from(text), "text/plain");
  assert.equal(await page.getByTestId("import-program").inputValue(), "Strength Block");
  assert.deepEqual(await page.getByTestId("import-day-name").evaluateAll((els) => els.map((e) => e.value)), ["Monday - Upper", "Thursday - Lower"]);
  // CR-0023 (U-c10): at this width every day is on the page, each with its tab; the bar and the one Save agree.
  assert.equal(await page.getByTestId("import-day-tab").count(), 2);
  assert.deepEqual(await page.getByTestId("import-day").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height > 0)), [true, true], "both days are shown");
  await statusAgrees(page, "txt as read");
  // UI-01: nothing is scheduled unless asked; asked, the stated weekdays are proposed and shown before saving.
  assert.equal(await page.getByTestId("import-day-weekday").count(), 0, "no weekday choice until scheduling is asked for");
  assert.equal(await page.getByTestId("import-schedule").isChecked(), false);
  await page.getByTestId("import-schedule").check();
  assert.deepEqual(await page.getByTestId("import-day-weekday").evaluateAll((els) => els.map((e) => e.value)), ["0", "3"]);
  assert.match(await page.getByTestId("import-schedule-preview").innerText(), /Monday: Monday - Upper[\s\S]*Thursday: Thursday - Lower/);
  // IM-02: each exercise says where it stands.
  assert.deepEqual(await rows(page).evaluateAll((els) => els.map((e) => e.dataset.status)), ["matched", "matched", "needs", "needs", "matched"]);
  const ready = await rows(page).evaluateAll((els) => els.map((e) => e.dataset.ready));
  assert.deepEqual(ready, ["true", "false", "false", "false", "true"], "bench and Face Pull (weight optional, its unit-less value kept in notes) are ready; AMRAP, Squat and RDL need the person");
  const r = rows(page);
  assert.match(await r.nth(1).innerText(), /Needs: reps/);
  // CR-0023 (owner W-2, final): every row read from a plan starts with "More" closed; the closed row says what it holds.
  assert.deepEqual(await Promise.all([0, 1, 2, 3, 4].map((n) => moreIsOpen(r.nth(n)))), [false, false, false, false, false], "every read row starts closed");
  assert.match(await r.nth(0).getByTestId("import-row-extras").innerText(), /80 kg/, "the bench's weight is said on the closed row");
  assert.match(await r.nth(1).getByTestId("import-row-extras").innerText(), /note: Reps as written: AMRAP/, "and the AMRAP note");
  assert.match(await r.nth(2).getByTestId("import-row-extras").innerText(), /225 lb \(saved as 102\.06 kg\)/, "and the squat's weight, in both units");
  assert.match(await r.nth(4).getByTestId("import-row-extras").innerText(), /no unit: 20/, "and the unit-less weight's note");
  assert.equal(await r.nth(3).getByTestId("import-row-extras").count(), 0, "the RDL has sets and reps only: nothing more is said");
  assert.equal(await r.nth(3).getByTestId("import-weight").count(), 0);
  for (const n of [1, 2, 4]) await openMore(r.nth(n));
  assert.match(await r.nth(1).getByTestId("import-notes").inputValue(), /Reps as written: AMRAP/);
  assert.match(await r.nth(2).innerText(), /Could be more than one exercise|Not in the library/);
  assert.equal(await r.nth(2).getByTestId("import-weight").inputValue(), "225");
  assert.equal(await r.nth(2).getByTestId("import-unit").inputValue(), "lb");
  assert.match(await r.nth(2).innerText(), /Saved as 102\.06 kg/);
  assert.equal(await r.nth(4).getByTestId("import-weight").inputValue(), "", "a weight with no unit is left empty");
  assert.match(await r.nth(4).getByTestId("import-notes").inputValue(), /no unit: 20/);
  assert.equal(await page.getByTestId("import-save").isDisabled(), true, "nothing can be saved yet");
  step("txt: two days with their stated weekdays; exact matches chosen; AMRAP, an unmatched name and a unit-less weight left for the person; lb shown in kg; save held back");

  await r.nth(1).getByTestId("import-reps-min").fill("6");
  await r.nth(1).getByTestId("import-reps-max").fill("10");
  const suggestion = async (n, label) => chooseExercise(page, r.nth(n), { label });
  await suggestion(2, "Back Squat");
  await suggestion(3, "Romanian Deadlift");
  await chooseExercise(page, r.nth(4), { label: "Face Pull" });
  await r.nth(4).getByTestId("import-weight").fill("20");
  await r.nth(4).getByTestId("import-unit").selectOption("kg");
  await page.getByTestId("import-save").waitFor({ state: "visible" });
  assert.equal(await page.getByTestId("import-save").isDisabled(), false);
  await statusAgrees(page, "txt completed");
  // CR-0023 (U-c3): before saving, every day is listed with what would be saved of each exercise.
  assert.match((await page.getByTestId("import-review-list").innerText()).replace(/\s+/g, " "), /1\. Monday - Upper · 2 exercises · Monday .*Barbell Bench Press 4 × 6–8 · 80 kg .*Pull-Up 3 × 6–10 · note: Reps as written: AMRAP .*2\. Thursday - Lower · 3 exercises · Thursday .*Back Squat 5 × 5 · 225 lb \(saved as 102\.06 kg\) \(the plan says “Squat”\) .*Romanian Deadlift 3 × 10 \(the plan says “RDL”\) .*Face Pull 3 × 15 · 20 kg/);
  // IM-02: before saving, what the person chose is set out beside what the plan said.
  assert.match(await page.getByTestId("import-counts").innerText(), /3 matched · 2 chosen by you · 0 skipped/);
  assert.match(await page.getByTestId("import-choices").innerText(), /“Squat” → Back Squat[\s\S]*“RDL” → Romanian Deadlift/);
  await page.getByTestId("import-save").click();
  await page.getByTestId("import-saved").waitFor({ timeout: 15000 });
  assert.match(await page.getByTestId("import-saved-schedule").innerText(), /Monday - Upper on Monday; Thursday - Lower on Thursday/);
  const plans = await prisma.workoutTemplate.findMany({ where: { userId: user.id }, include: { exercises: { include: { exercise: true }, orderBy: { position: "asc" } }, slots: true, program: true }, orderBy: { name: "asc" } });
  assert.deepEqual(plans.map((p) => [p.program?.name, p.name, p.slots.map((s) => s.weekday)]), [["Strength Block", "Monday - Upper", [0]], ["Strength Block", "Thursday - Lower", [3]]]);
  assert.deepEqual(plans[0].exercises.map((e) => [e.exercise.name, e.targetSets, e.targetRepsMin, e.targetRepsMax, e.targetWeightKg]), [["Barbell Bench Press", 4, 6, 8, 80], ["Pull-Up", 3, 6, 10, null]]);
  assert.deepEqual(plans[1].exercises.map((e) => [e.exercise.name, e.targetWeightKg]), [["Back Squat", 102.06], ["Romanian Deadlift", null], ["Face Pull", 20]]);
  assert.equal(plans.every((p) => p.userId === user.id), true);
  noDocumentUploaded(sent, "txt");
  assert.deepEqual(sent.map((s) => s.path), ["/api/workouts/import"], "only the confirmed draft was sent, once");
  step("txt: after the person's choices (set out beside the plan's words), one program of two days saved with exactly the values shown, scheduled on their weekdays only because that was ticked; the file never left the browser");
}

async function everyFormat(browser, engine) {
  const { page, sent } = await signedIn(browser, `fmt${engine}`);
  const table = [["Strength Block"], ["Day", "Exercise", "Sets", "Reps", "Weight (kg)"], ["Upper", "Barbell Bench Press", "4", "6-8", "80"], ["Lower", "Deadlift", "3", "5", "140"]];
  const cases = [
    ["plan.csv", Buffer.from(table.map((r) => r.join(",")).join("\n")), "text/csv", 2],
    ["plan.docx", docx(["Strength Block", "Monday - Upper", "Barbell Bench Press 4x6-8 @ 80kg", "Pull-Up 3x8"]), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 2],
    ["plan.xlsx", xlsx(table), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 2],
    ["plan.pdf", textPdf(["Strength Block", "Monday - Upper", ["Barbell Bench Press", "4", "x", "8"], "Pull-Up 3x8", "Thursday - Lower", "Deadlift 3x5 @ 140kg"]), "application/pdf", 2],
  ];
  if (engine === "chromium") cases.push(
    ["screenshot.png", await screenshot(PLAN_LINES), "image/png", 3],
    ["photo.jpg", await screenshot(PLAN_LINES, { format: "jpeg" }), "image/jpeg", 3],
    ["scan.pdf", await scannedPdf(PLAN_LINES), "application/pdf", 3],
  );
  for (const [name, buffer, mime, atLeast] of cases) {
    const before = sent.length;
    await choose(page, name, buffer, mime);
    const found = await sources(page);
    assert.ok(found.length >= atLeast, `${engine} ${name}: ${found.length} exercises (${await page.locator("body").innerText().then((t) => t.slice(0, 200))})`);
    assert.ok(found.some((s) => /Bench Press/i.test(s)), `${engine} ${name}: the bench press was read`);
    const mine = sent.slice(before);
    if (/\.(png|jpg)$|scan/.test(name)) assert.deepEqual(mine.map((r) => r.path), ["/api/workouts/import/ocr"], `${name}: one image read as text`);
    else assert.deepEqual(mine, [], `${name}: nothing sent`);
  }
  noDocumentUploaded(sent, engine);
  step(`${engine}: ${cases.map((c) => c[0]).join(", ")} each read into a draft; documents never left the browser${engine === "chromium" ? "; images and the scanned page were read once each, as text" : ""}`);
}

async function hostile(browser) {
  const { page, sent } = await signedIn(browser, "hostile");
  const bomb = "a".repeat(9 * 1024 * 1024);
  const cases = [
    ["bomb.docx", zip({ "word/document.xml": bomb }, { lie: true }), /too large or damaged/],
    ["big.docx", zip({ "word/document.xml": bomb }), /too large/],
    ["locked.docx", docx(["Squat 3x5"]).length && zip({ "word/document.xml": "<w:document/>" }, { encrypt: true }), /encrypted/],
    ["program.exe.pdf", Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]), /isn't supported/],
    ["page.pdf", Buffer.from(["<html><img src=x onerror=\"window.__xss=1\"><script>window.__xss=1</script>", "Squat 3x5 <b onmouseover=window.__xss=1>x</b></html>"].join("\n")), null],
    ["huge.txt", Buffer.alloc(11 * 1024 * 1024, 65), /too large/],
    ["broken.pdf", Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\n"), /PDF/],
    ["other.zip", zip({ "readme.txt": "hello" }), /isn't a Word document or an Excel workbook/],
  ];
  for (const [name, buffer, re] of cases) {
    await choose(page, name, buffer, "application/octet-stream");
    const body = await page.locator("body").innerText();
    if (re) assert.match(body, re, name);
    else {
      // HTML named .pdf is only text: read as text, never run. Its script didn't execute.
      await page.getByTestId("import-row").first().hover();
      assert.equal(await page.evaluate(() => typeof window.__xss), "undefined", `${name}: nothing in it ran`);
      assert.ok((await sources(page)).some((s) => s.includes("<b onmouseover")), `${name}: its markup is shown as text`);
      assert.equal(await page.locator("[data-testid=import-row] img, [data-testid=import-row] b").count(), 0, `${name}: no element was made from it`);
    }
  }
  assert.deepEqual(sent, [], "nothing hostile reached the server");
  step(`chromium: a zip bomb (declared and real size), an encrypted document, a program named .pdf, HTML named .pdf (read as text, not run), an 11 MB file, a broken PDF and a stray ZIP are refused in the browser; nothing was sent`);
}

/**
 * IMG-01: a small three-day table image, laid out like the owner's real one that failed (day | exercise | sets & reps,
 * 420 px wide, text about 10 px). It's read into an editable draft, nothing is saved until confirmed, a line read
 * without its sets can be added and must then be filled in, a day can be split, and the confirmed plans are saved.
 */
async function tableImage(browser, engine) {
  const sharp = require("sharp");
  const { user, page, sent } = await signedIn(browser, `img${engine}`);
  const DAYS = [["MONDAY", ["Barbell Bench Press", "Dumbbell Incline Press", "Cable Fly"]], ["WEDNESDAY", ["Seated Cable Row", "Face Pull", "Hammer Curl", "Barbell Curl"]], ["FRIDAY", ["Romanian Deadlift", "Leg Press"]]];
  const lines = [[[10, "DAY"], [120, "WORKOUT"], [300, "SETS & REPS"]]];
  for (const [day, ex] of DAYS) ex.forEach((e, i) => lines.push([...(i === 0 ? [[10, day]] : []), [120, e], [300, "3 sets of 8-12 reps"]]));
  lines.push([[120, "Seated Leg Curl"]]); // a row whose sets weren't printed
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="${(lines.length + 3) * 16}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((cells, i) => cells.map(([x, t]) => `<text x="${x}" y="${(i + 2) * 16}" font-family="Arial" font-size="10" fill="#111">${t.replace(/&/g, "&amp;")}</text>`).join("")).join("")}</svg>`;
  await choose(page, "three-day.jpg", await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer(), "image/jpeg");

  const days = page.getByTestId("import-day");
  assert.equal(await days.count(), 3, `${engine}: three days`);
  await page.getByTestId("import-schedule").check(); // to see the proposed weekdays; unticked again before saving
  for (const [i, [day, ex]] of DAYS.entries()) {
    const d = days.nth(i);
    assert.equal(await d.getByTestId("import-day-name").inputValue(), day);
    assert.equal(await d.getByTestId("import-day-weekday").inputValue(), String([0, 2, 4][i]), `${day}: on its weekday`);
    const r = d.getByTestId("import-row");
    assert.equal(await r.count(), ex.length, `${day}: ${ex.length} exercises`);
    for (let k = 0; k < ex.length; k++) {
      const row = r.nth(k);
      assert.deepEqual([await row.getByTestId("import-sets").inputValue(), await row.getByTestId("import-reps-min").inputValue(), await row.getByTestId("import-reps-max").inputValue()], ["3", "8", "12"], `${day} ${ex[k]}: 3 x 8-12`);
      assert.match(await row.innerText(), new RegExp(`Matched: ${ex[k]}`), `${day}: ${ex[k]} matched`);
    }
  }
  assert.deepEqual(sent.map((r) => r.path), ["/api/workouts/import/ocr"], `${engine}: read once, nothing saved yet`);
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: user.id } }), 0);

  // The row without sets: listed, added on request, and then it must be filled in before anything can be saved.
  // CR-0018 P5: a line that names a library exercise is shown as something to correct, outside the technical details,
  // and is added to the day the person picks; fragments that aren't exercises are only in the (closed) details.
  const named = page.getByTestId("import-named-lines");
  assert.match(await named.innerText(), /Seated Leg Curl/, `${engine}: the line without sets is listed, not dropped or guessed`);
  const technical = page.getByTestId("import-technical");
  const top = async (locator) => (await locator.boundingBox()).y;
  if (await technical.count()) {
    assert.equal(await technical.evaluate((d) => d.open), false, `${engine}: technical details start closed`);
    assert.equal(await technical.getByTestId("import-add-line").count(), 0, `${engine}: nothing in the technical details can be added as an exercise`);
    // CR-0023 (U-c7): the list of unused text is below the days; what says text went unread stays above them.
    assert.ok(await top(technical) > await top(days.last()), `${engine}: the unused text is listed below the days`);
  }
  assert.ok(await top(page.getByTestId("import-read-summary")) < await top(days.first()), `${engine}: the read summary is above the days`);
  assert.ok(await top(named) < await top(days.first()), `${engine}: the lines found without sets are above the days`);
  const lineRow = named.locator("li", { hasText: "Seated Leg Curl" });
  assert.equal(await lineRow.getByTestId("import-add-line-day").locator("option:checked").innerText(), "FRIDAY", "offered for the last day by default");
  await lineRow.getByTestId("import-add-line").click();
  const added = days.nth(2).getByTestId("import-row").last();
  assert.match(await added.innerText(), /Matched: Seated Leg Curl/);
  assert.equal(await added.getByTestId("import-sets").inputValue(), "", "its sets aren't invented");
  assert.equal(await page.getByTestId("import-save").isDisabled(), true, "nothing can be saved with a row incomplete");
  await added.getByTestId("import-sets").fill("3");
  await added.getByTestId("import-reps-min").fill("10");
  await added.getByTestId("import-reps-max").fill("12");

  // A day split, as when a page's day labels weren't read: Wednesday's last two become their own day.
  // CR-0023: "Start a new day here" is behind the row's "More", which a row with sets and reps only starts closed.
  const splitAt = days.nth(1).getByTestId("import-row").nth(2);
  assert.equal(await moreIsOpen(splitAt), false);
  await openMore(splitAt);
  await splitAt.getByTestId("import-split-day").click();
  assert.equal(await days.count(), 4, "split into a new day");
  assert.equal(await days.nth(2).getByTestId("import-row").count(), 2);
  await days.nth(2).getByTestId("import-day-name").fill("Arms");

  // IM-02: an exercise the person won't do is skipped, said so, and left out of what's saved.
  const fly = days.nth(0).getByTestId("import-row").nth(2);
  await chooseExercise(page, fly, "skip");
  assert.equal(await fly.getAttribute("data-status"), "skipped");
  assert.match(await fly.getByTestId("import-row-status").innerText(), /Skipped by you/);
  assert.match(await page.getByTestId("import-counts").innerText(), /9 matched · 0 chosen by you · 1 skipped/);

  // UI-01: scheduling stays off, so the weekly schedule isn't touched.
  await page.getByTestId("import-schedule").uncheck();
  await page.getByTestId("import-program").fill(`Three-day ${engine}`);
  await page.getByTestId("import-save").click();
  await page.getByTestId("import-saved").waitFor({ timeout: 20000 });
  assert.match(await page.getByTestId("import-saved-schedule").innerText(), /schedule wasn't changed/);
  assert.equal(await prisma.scheduleSlot.count({ where: { userId: user.id } }), 0, "the schedule is unchanged");
  const program = await prisma.workoutProgram.findFirst({ where: { userId: user.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" }, include: { exercise: true } } } } } });
  assert.equal(program.name, `Three-day ${engine}`);
  assert.deepEqual(program.templates.map((t) => [t.name, t.exercises.map((e) => `${e.exercise.name} ${e.targetSets}x${e.targetRepsMin}-${e.targetRepsMax}`)]), [
    ["MONDAY", ["Barbell Bench Press 3x8-12", "Dumbbell Incline Press 3x8-12"]],
    ["WEDNESDAY", ["Seated Cable Row 3x8-12", "Face Pull 3x8-12"]],
    ["Arms", ["Hammer Curl 3x8-12", "Barbell Curl 3x8-12"]],
    ["FRIDAY", ["Romanian Deadlift 3x8-12", "Leg Press 3x8-12", "Seated Leg Curl 3x10-12"]],
  ]);
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: user.id } }), 4, "the program's days only, nothing else");

  // UI-01: on the Workouts page, the four days sit together under the program's one name, in order.
  await page.goto(`${BASE}/workouts`);
  const card = page.getByTestId("program").filter({ hasText: `Three-day ${engine}` });
  assert.equal(await card.count(), 1);
  if (!(await card.getByTestId("program-day").first().isVisible())) await card.locator("summary").click();
  assert.deepEqual(await card.getByTestId("program-day-name").allInnerTexts(), ["MONDAY", "WEDNESDAY", "Arms", "FRIDAY"]);
  assert.match(await card.getByTestId("program-meta").innerText(), /4 workout days · Imported · Not on your schedule/);
  assert.equal(await page.getByTestId("plan").count(), 0, "none of them is listed again as an individual plan");
  step(`${engine}: IMG-01 + UI-01 + IM-02 a small three-day table image read into 3 days at 3 x 8-12; a row added by hand, one skipped, a day split; saved as one program in order, schedule untouched, shown together on the Workouts page`);
}

// CR-0018 P4/P5: a plan in three side-by-side columns (PUSH | PULL | FULL BODY), as the owner's was. Read across the
// page, each line joined three exercises and the days merged into one; read by column, each day is intact.
async function threeColumns(browser, engine) {
  const { user, page, sent } = await signedIn(browser, `cols${engine}`);
  // Spacing and the case of the "x" are how a page or a recognizer writes it ("3x12", "3X12", "3 x 12"), not the plan's content.
  const tidy = (t) => t.replace(/\s+/g, " ").replace(/(\d)\s*[xX]\s*(\d)/g, "$1 x $2").trim();
  const want = THREE_COLUMN_PLAN.columns.map((c) => [c.day, c.rows.map(([n, sr]) => tidy(`${n} ${sr}`))]);
  const cases = [["plan-columns.pdf", threeColumnPdf(), "application/pdf"], ["plan-columns.png", await threeColumnImage(), "image/png"]];
  if (engine === "chromium") cases.push(["plan-columns.jpg", await threeColumnImage(undefined, { format: "jpeg", dividers: false, background: "#f6f4ee" }), "image/jpeg"], ["plan-columns-scan.pdf", await threeColumnScannedPdf(), "application/pdf"]);
  const days = page.getByTestId("import-day");
  for (const [name, buffer, mime] of cases) {
    await choose(page, name, buffer, mime);
    assert.equal(await days.count(), 3, `${engine} ${name}: three days, one per column`);
    const got = [];
    for (let i = 0; i < 3; i++) {
      const d = days.nth(i);
      const srcs = (await d.getByTestId("import-row").allInnerTexts()).map((t) => tidy(/From the plan: (.*)/.exec(t)?.[1] ?? ""));
      got.push([await d.getByTestId("import-day-name").inputValue(), srcs]);
    }
    assert.deepEqual(got, want, `${engine} ${name}: each exercise once, under its own day, with its sets and reps`);
    for (const line of got.flatMap(([, x]) => x)) assert.doesNotMatch(line, /Press.*Deadlift|Deadlift.*Squat|Pushdowns.*Curls/, "no neighbouring columns joined");
    const plank = days.nth(2).getByTestId("import-row").nth(4);
    assert.deepEqual([await plank.getByTestId("import-sets").inputValue(), await plank.getByTestId("import-reps-min").inputValue(), await plank.getByTestId("import-reps-max").inputValue()], ["3", "", ""], `${engine} ${name}: the plank's time isn't turned into repetitions`);
    assert.match(await plank.getByTestId("import-timed").innerText(), /30 sec\).*counts as reps/s);
    assert.equal(await page.getByTestId("import-timed-hold").count(), 0, "no repetitions are offered for a time");
    assert.match(await page.getByTestId("import-read-summary").innerText(), /^Read 15 exercises in 3 days/);
    await openMore(plank); // open by itself: the plan's time is kept in the notes
    assert.match(await plank.getByTestId("import-notes").inputValue(), /30 sec/);
    assert.equal(await page.getByTestId("import-poor").count(), 0, `${engine} ${name}: not reported as a poor read`);
    assert.equal(await page.getByTestId("import-add-line").count(), 0, `${engine} ${name}: no fragment offered as an exercise`);
  }
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: user.id } }), 0, "nothing saved by reading");

  // The person corrects the read: the plank can't be saved until they type its repetitions themselves (here 1, their own
  // entry, with the time kept in the notes), and an exercise added by hand.
  const plank = days.nth(2).getByTestId("import-row").nth(4);
  assert.match(await plank.getByTestId("import-row-problems").innerText(), /reps/);
  await plank.getByTestId("import-reps-min").fill("1");
  await plank.getByTestId("import-reps-max").fill("1");
  assert.equal(await plank.getByTestId("import-timed").count(), 0, "the hint goes once the person has entered repetitions");
  await days.nth(1).getByTestId("import-add-exercise").click();
  const manual = days.nth(1).getByTestId("import-row").last();
  assert.match(await manual.innerText(), /Added by you/);
  assert.deepEqual([await manual.getByTestId("import-sets").inputValue(), await manual.getByTestId("import-reps-min").inputValue()], ["", ""], "nothing filled in for it");
  assert.equal(await page.getByTestId("import-save").isDisabled(), true, "an empty exercise holds the save back");
  await chooseExercise(page, manual, "skip");
  // Rows the library doesn't know exactly: saved as new exercises, which the person describes.
  for (const row of await page.getByTestId("import-row").all()) {
    if ((await row.getAttribute("data-status")) !== "needs") continue;
    await chooseExercise(page, row, "new");
    await row.getByTestId("import-new-muscle").selectOption({ index: 1 });
    await row.getByTestId("import-new-equipment").selectOption({ index: 1 });
  }
  // Reps the two reads of the image disagreed on are left empty for the person (never guessed): they type what their plan
  // says, here from the row's own "From the plan" line.
  for (const row of await page.getByTestId("import-row").all()) {
    const said = await row.innerText();
    if (!/Reps left empty: read as/.test(said)) continue;
    const [, reps] = /From the plan: .*?\d+\s*x\s*(\d+)/i.exec(said) ?? [];
    assert.ok(reps, `the plan's reps are on the row: ${said.slice(0, 120)}`);
    await row.getByTestId("import-reps-min").fill(reps);
    await row.getByTestId("import-reps-max").fill(reps);
  }
  await page.getByTestId("import-program").fill(`Columns ${engine}`);
  const notReady = await page.getByTestId("import-row").evaluateAll((els) => els.filter((e) => e.dataset.ready !== "true").map((e) => `${e.dataset.status}: ${e.innerText.replace(/\s+/g, " ").slice(0, 160)}`));
  assert.equal(await page.getByTestId("import-save").isDisabled(), false, `still held back: ${await page.getByTestId("import-status").innerText()} | ${notReady.join(" || ")}`);
  await page.getByTestId("import-save").click();
  await page.getByTestId("import-saved").waitFor();
  const program = await prisma.workoutProgram.findFirst({ where: { userId: user.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" } } } } } });
  assert.deepEqual(program.templates.map((t) => [t.name, t.exercises.length]), [["PUSH", 5], ["PULL", 5], ["FULL BODY", 5]], "three separate days of five");
  const savedPlank = program.templates[2].exercises[4];
  assert.deepEqual([savedPlank.targetSets, savedPlank.targetRepsMin, savedPlank.targetRepsMax], [3, 1, 1]);
  assert.match(savedPlank.notes ?? "", /30 sec/, "the plan's time is kept with it");
  noDocumentUploaded(sent, engine);
  step(`${engine}: CR-0018 a three-column plan (${cases.map((c) => c[0]).join(", ")}) read as PUSH, PULL and FULL BODY, five exercises each with their sets and reps; the plank's 30 s kept as written, with no repetitions made up (the person typed theirs); an exercise added by hand; saved as three separate days`);

  // A read too poor to use: said plainly, with manual entry offered, and nothing saved.
  const { user: other, page: p2 } = await signedIn(browser, `poor${engine}`);
  await choose(p2, "noise.png", await screenshot(["~ ~ ~", "* * *"]), "image/png");
  await p2.getByTestId("import-poor").waitFor();
  assert.match(await p2.getByTestId("import-poor").innerText(), /No exercises with sets and repetitions could be read/);
  await p2.getByTestId("import-by-hand").click();
  assert.equal(await p2.getByTestId("import-day").count(), 1);
  assert.match(await p2.getByTestId("import-row").first().innerText(), /Added by you/);
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: other.id } }), 0);
  step(`${engine}: CR-0018 an unreadable image is reported as such, with the plan offered for entry by hand; nothing saved`);
}

/**
 * CR-0020 (owner-approved): a program built by hand, with no file, from the New program start screen. The shared search
 * finds gym shorthand ("db bench", "OHP", "lat pull down", "RDL") and says why; a new exercise is made only when the
 * program is saved; exercises are reordered and removed, a day is added; the schedule isn't touched; it's reopened.
 */
async function byHand(browser, engine) {
  const { user, page, sent } = await signedIn(browser, `hand${engine}`);
  const cap = engine[0].toUpperCase() + engine.slice(1); // a new exercise's name is shown title-cased
  const before = { slots: await prisma.scheduleSlot.count({ where: { userId: user.id } }), mine: await prisma.exercise.count({ where: { userId: user.id } }) };
  await page.goto(`${BASE}/workouts`);
  await page.getByTestId("new-program-link").click();
  await page.waitForURL("**/workouts/programs/new");
  await page.getByTestId("new-program-build").click();
  await page.waitForURL("**/workouts/programs/new/build");
  const days = page.getByTestId("import-day");
  await days.first().getByTestId("import-row").first().waitFor(); // Day 1 is there once the library has loaded
  assert.equal(await page.getByTestId("import-file").count(), 0, "no file is needed");
  assert.match(await page.getByTestId("import-hand-intro").innerText(), /Nothing is saved until you press Save\./);
  assert.equal(await page.getByTestId("import-read-summary").count(), 0, "nothing was read, and nothing says so");
  const pick = async (row, query, name, why) => {
    await row.getByTestId("import-exercise").click();
    const picker = page.getByRole("dialog", { name: "Choose exercise" });
    await picker.getByPlaceholder("Search exercises").fill(query);
    const hit = picker.getByTestId("picker-result").first();
    assert.match(await hit.innerText(), new RegExp(`^${name}`), `"${query}" finds ${name} first`);
    if (why) assert.match(await hit.getByTestId("picker-why").innerText(), why);
    else assert.equal(await hit.getByTestId("picker-why").count(), 0);
    await hit.click();
    await picker.waitFor({ state: "hidden" });
  };
  const fill = async (row, v) => {
    for (const [id, value] of Object.entries(v)) {
      if (["import-weight", "import-unit", "import-rest", "import-notes"].includes(id)) await openMore(row);
      if (id === "import-unit") await row.getByTestId(id).selectOption(value);
      else await row.getByTestId(id).fill(value);
    }
  };
  await page.getByTestId("import-program").fill(`Hand ${engine}`);
  // CR-0022 (review F1): removing every day leaves a way to add one again, not an empty page.
  await days.nth(0).getByRole("button", { name: "Remove this day" }).click();
  assert.equal(await days.count(), 0);
  await page.getByTestId("import-no-days").waitFor();
  await page.getByTestId("import-no-days").getByTestId("import-add-day").click();
  assert.equal(await days.count(), 1);
  assert.equal(await page.getByTestId("import-no-days").count(), 0);
  assert.equal(await page.getByTestId("import-program").inputValue(), `Hand ${engine}`, "the program name is kept");
  await days.nth(0).getByTestId("import-day-name").fill("Push");
  const push = days.nth(0).getByTestId("import-row");
  // CR-0023 (W5): by hand, a row opens ready to type: its weight, rest and notes are there without asking.
  assert.equal(await moreIsOpen(push.nth(0)), true, "a row added by hand has its “More” open");
  await statusAgrees(page, "by hand, nothing chosen yet");
  await pick(push.nth(0), "db bench", "Dumbbell Bench Press", /matches “DB Bench”/);
  await fill(push.nth(0), { "import-sets": "4", "import-reps-min": "8", "import-reps-max": "10", "import-weight": "30", "import-unit": "kg", "import-rest": "90", "import-notes": "Pause at the bottom" });
  await days.nth(0).getByTestId("import-add-exercise").click();
  await pick(push.nth(1), "OHP", "Overhead Press", /matches “OHP”/);
  await fill(push.nth(1), { "import-sets": "3", "import-reps-min": "6", "import-reps-max": "8" });
  // An exercise the library doesn't have: described here, made only when the program is saved.
  await days.nth(0).getByTestId("import-add-exercise").click();
  await chooseExercise(page, push.nth(2), "new");
  // CR-0022 (review F3): a new exercise named like a library one with another muscle or equipment is stopped here,
  // never saved as the library's one in its place.
  await push.nth(2).getByTestId("import-new-name").fill("lat pulldown");
  await push.nth(2).getByTestId("import-new-muscle").selectOption("SHOULDERS");
  await push.nth(2).getByTestId("import-new-equipment").selectOption("BAND");
  assert.match(await push.nth(2).innerText(), /“Lat Pulldown” is already in the library as Back · Cable/);
  await push.nth(2).getByTestId("import-new-name").fill(`Band Pull-Apart ${cap}`);
  assert.doesNotMatch(await push.nth(2).innerText(), /already in the library/);
  await fill(push.nth(2), { "import-sets": "2", "import-reps-min": "15", "import-reps-max": "20" });
  // Reorder: the press first.
  await openMore(push.nth(1));
  await push.nth(1).getByTestId("import-move-up").click();
  assert.deepEqual(await push.getByTestId("import-exercise").allInnerTexts(), ["Overhead Press", "Dumbbell Bench Press", `New exercise: Band Pull-Apart ${cap}`]);
  await openMore(push.nth(0));
  assert.equal(await push.nth(0).getByTestId("import-move-up").isDisabled(), true);
  // A second day of its own.
  await page.getByTestId("import-add-day").click();
  assert.equal(await days.count(), 2);
  await days.nth(1).getByTestId("import-day-name").fill("Pull");
  const pull = days.nth(1).getByTestId("import-row");
  await pick(pull.nth(0), "lat pull down", "Lat Pulldown", null); // the same name, spaced differently
  await fill(pull.nth(0), { "import-sets": "3", "import-reps-min": "10", "import-reps-max": "12", "import-rest": "60" });
  await days.nth(1).getByTestId("import-add-exercise").click();
  await pick(pull.nth(1), "RDL", "Romanian Deadlift", /matches “RDL”/);
  await openMore(pull.nth(1));
  await pull.nth(1).getByRole("button", { name: "Remove this exercise" }).click();
  assert.equal(await pull.count(), 1, "removed before saving");
  assert.equal(await page.getByTestId("import-save").isDisabled(), false);
  await statusAgrees(page, "by hand, completed");
  assert.equal(await page.getByTestId("import-add-day").count(), 1, "one “Add a day”");
  assert.deepEqual(sent.map((r) => r.path), [], "nothing is sent before Save: no exercise is made while choosing");
  await page.getByTestId("import-save").click();
  await page.getByTestId("import-saved").waitFor();
  assert.match(await page.getByTestId("import-saved-schedule").innerText(), /Your weekly schedule wasn't changed/);
  assert.deepEqual(sent.map((r) => r.path), ["/api/workouts/import"], "one save");

  const program = await prisma.workoutProgram.findFirst({ where: { userId: user.id, name: `Hand ${engine}` }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" }, include: { exercise: true } } } } } });
  assert.equal(program.origin, "manual", "the person's own program, not \"Imported\"");
  assert.deepEqual(program.templates.map((t) => t.name), ["Push", "Pull"]);
  const row = (e) => [e.exercise.name, e.targetSets, e.targetRepsMin, e.targetRepsMax, e.targetWeightKg, e.restSeconds, e.notes];
  assert.deepEqual(program.templates[0].exercises.map(row), [
    ["Overhead Press", 3, 6, 8, null, null, null],
    ["Dumbbell Bench Press", 4, 8, 10, 30, 90, "Pause at the bottom"],
    [`Band Pull-Apart ${cap}`, 2, 15, 20, null, null, null],
  ], "exactly what was typed, in the chosen order");
  assert.deepEqual(program.templates[1].exercises.map(row), [["Lat Pulldown", 3, 10, 12, null, 60, null]]);
  assert.equal(program.templates[0].exercises[2].exercise.userId, user.id, "the new exercise is the person's own");
  assert.deepEqual({ slots: await prisma.scheduleSlot.count({ where: { userId: user.id } }), mine: await prisma.exercise.count({ where: { userId: user.id } }) }, { slots: before.slots, mine: before.mine + 1 }, "no schedule change; one new exercise");

  // Reopened: the program, and a day's plan for editing.
  await page.getByRole("link", { name: "View the program" }).click();
  await page.waitForURL(`**/workouts/programs/${program.id}`);
  const text = await page.locator("main").innerText();
  assert.match(text, /Push[\s\S]*Pull/);
  await page.goto(`${BASE}/workouts/plans/${program.templates[0].id}`);
  await page.getByText("Overhead Press").first().waitFor();
  step(`${engine}: CR-0020 a program built by hand with no file, from New program: "db bench", "OHP", "lat pull down" and "RDL" found by the shared search (and why); a new exercise made only on Save; reordered, one removed, a day added; saved once as the person's own with exactly the values typed; schedule unchanged; reopened`);
}

/** CR-0020: a file that can't be read still leaves a way to finish: the plan is entered by hand, nothing saved meanwhile. */
async function failedRead(browser, engine) {
  const { page, sent } = await signedIn(browser, `fail${engine}`);
  // A PNG's signature, then garbage: taken for an image, and refused by the server's image check (a plain-text file named
  // .png is read as text instead, by its content, and is the "nothing could be read" case tested above).
  await choose(page, "broken.png", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("garbage, not image data")]), "image/png");
  await page.getByTestId("import-failed-by-hand").waitFor();
  assert.ok((await page.locator("main").innerText()).length > 0);
  await page.getByTestId("import-by-hand").click();
  await page.getByTestId("import-day").first().getByTestId("import-row").first().waitFor();
  assert.equal(await page.getByTestId("import-read-summary").count(), 0);
  await chooseExercise(page, page.getByTestId("import-row").first(), { label: "Back Squat" });
  assert.equal(await page.getByTestId("import-row").first().getByTestId("import-exercise").innerText(), "Back Squat");
  assert.equal(sent.filter((r) => r.path === "/api/workouts/import").length, 0, "nothing saved");
  step(`${engine}: CR-0020 a file that couldn't be read offers "Enter the plan by hand", which opens the editor with nothing saved`);
}

/**
 * CR-0023 (W5, U-c1 to U-c11): the review at phone size, in a page that is already on the import screen (the suite's
 * own page below; the review harness's page when this file is required). The reader is STUBBED in the browser, so what
 * it "read" is fixed: the text really recognized from the owner's Monday / Wednesday / Friday image (recorded in
 * src/lib/workout-import/fixtures/three-day-table.ocr.txt), with one number marked, as the server marks it, as read
 * differently by two readings. The image sent is a few bytes with a PNG's signature: nothing is recognized here.
 * Saves the program at the end and returns what the review showed, for the caller to compare with what was stored.
 */
async function phoneReview(page, { program = "Phone review", note = () => {} } = {}) {
  const recorded = fs.readFileSync(path.join(__dirname, "..", "src", "lib", "workout-import", "fixtures", "three-day-table.ocr.txt"), "utf8").split(/\r?\n/);
  const doubted = recorded.findIndex((l) => /Leg Press/.test(l));
  assert.ok(doubted > 0, "the recorded text has the Leg Press line");
  const answer = { text: recorded.map((l, i) => (i === doubted ? `${l.replace(/\s+$/, "")}   [?sets]` : l)).join("\n"), doubts: [{ line: doubted, field: "sets", state: "empty", reason: "read as 3 and as 8" }] };
  const reader = "**/api/workouts/import/ocr";
  const stub = (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(answer) });
  const image = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("not an image: the reader is stubbed")]);
  const tidy = (t) => t.replace(/\s+/g, " ").trim();
  const days = page.getByTestId("import-day"), tabs = page.getByTestId("import-day-tab"), bar = page.getByTestId("import-bar");
  const shownDays = async () => { const out = []; for (let i = 0; i < await days.count(); i++) if (await days.nth(i).isVisible()) out.push(i); return out; };
  const shownDayName = async () => { const [i, ...more] = await shownDays(); assert.deepEqual(more, [], "one day at a time"); return days.nth(i).getByTestId("import-day-name").inputValue(); };
  const noSideScroll = async (when) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `no horizontal scroll (${when})`);
  /** Fully inside the page's visible height, above the bar and the app's tab bar. */
  const inSight = async (locator, what) => {
    const floor = (await bar.boundingBox()).y;
    for (let i = 0; i < 40; i++) {
      const box = await locator.boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= floor + 1) return;
      await page.waitForTimeout(50);
    }
    const where = await page.evaluate(() => ({ focus: document.activeElement?.dataset?.stop ?? document.activeElement?.tagName, scrollY: Math.round(window.scrollY), height: document.documentElement.scrollHeight }));
    assert.fail(`${what} is in sight, above the bar (${JSON.stringify(await locator.boundingBox())}, bar at ${floor}; ${JSON.stringify(where)})`);
  };
  const row = (day, n) => days.nth(day).getByTestId("import-row").nth(n);
  /** What is left, counted from the page itself: the rows that aren't ready, and the name while it is empty. */
  const left = async () => (await page.locator('[data-testid="import-row"][data-ready="false"]').count()) + ((await page.getByTestId("import-program").inputValue()).trim() ? 0 : 1);
  const barSays = async (when) => {
    const n = await left();
    assert.equal(tidy(await page.getByTestId("import-bar-state").innerText()), n === 0 ? "Everything is filled in" : `${n} thing${n === 1 ? "" : "s"} to check`, `${when}: the bar counts what the rows show`);
    await statusAgrees(page, when);
    return n;
  };

  await page.route(reader, stub);
  try {
    await choose(page, "three-day.png", image, "image/png");
    assert.equal(await page.getByTestId("import-file").isEnabled(), true, "the chooser is still there, and usable, after a read");
    assert.match(await page.getByTestId("import-read-summary").innerText(), /^Read 18 exercises in 3 days/);
    assert.equal(await page.getByTestId("import-program").inputValue(), "", "a name read from an image isn't filled in");
    assert.equal(await page.getByTestId("import-program-suggestion").count(), 0, "the slogan read from this image (“BUILD STRENGTH. BUILD MUSCLE.”) isn't offered as a name");
    await noSideScroll("as read");

    // One day at a time; every day stays on the page, hidden, with its tab.
    // PR-1218-4: the count is shown as "6 ex." (as in the program wizard) and said in full to a screen reader.
    const tabTexts = await tabs.evaluateAll((els) => els.map((e) => [...e.children].map((c) => { const k = c.cloneNode(true); k.querySelectorAll(".sr-only").forEach((x) => x.remove()); return k.textContent.trim(); }).filter(Boolean).join(" ")));
    assert.deepEqual(tabTexts.map(tidy), ["MONDAY · PUSH 6 ex. 5 to check", "WEDNESDAY · PULL 6 ex. 1 to check", "FRIDAY · LEGS 6 ex. 3 to check"], "each tab: the day, how many exercises, and in words how many need the person");
    for (const [day, n] of [["MONDAY · PUSH", 5], ["WEDNESDAY · PULL", 1], ["FRIDAY · LEGS", 3]]) {
      assert.equal(await page.getByRole("tab", { name: new RegExp(`^${day.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*6 exercises\\s*${n} to check$`) }).count(), 1, `a screen reader hears "${day} 6 exercises ${n} to check"`);
    }
    assert.deepEqual(await tabs.evaluateAll((els) => els.map((e) => e.getAttribute("aria-selected"))), ["true", "false", "false"]);
    assert.equal(await days.count(), 3, "every day is mounted");
    assert.deepEqual(await shownDays(), [0], "only the selected day is shown");
    assert.equal(await page.getByTestId("import-row").count(), 18);
    assert.equal(await page.locator('[data-testid="import-row"]:visible').count(), 6, "only one day's rows are visible");
    assert.equal(await page.getByTestId("import-add-day").count(), 1, "one “Add a day”, outside the tabs");
    assert.equal(await page.locator('[role="tablist"] [data-testid="import-add-day"]').count(), 0);
    await note("phone: three days as tabs, one shown");

    // U-c9: a split shows the new day; removing the day that is shown shows the one that takes its place; a day added
    // is shown; a new file starts again from the first day.
    await openMore(row(0, 3));
    await noSideScroll("a row's “More” open");
    await row(0, 3).getByTestId("import-split-day").click();
    assert.equal(await tabs.count(), 4);
    assert.deepEqual(await shownDays(), [1], "the day just split off is the one shown");
    assert.deepEqual([await days.nth(0).getByTestId("import-row").count(), await days.nth(1).getByTestId("import-row").count()], [3, 3]);
    await days.nth(1).getByRole("button", { name: "Remove this day" }).click();
    assert.equal(await tabs.count(), 3);
    assert.equal(await shownDayName(), "WEDNESDAY · PULL", "with the shown day removed, the day now in its place is shown: never an empty panel");
    await page.getByTestId("import-add-day").click();
    assert.equal(await tabs.count(), 4);
    assert.deepEqual(await shownDays(), [3], "a day just added is the one shown");
    assert.match(await row(3, 0).innerText(), /Added by you/);
    assert.equal(await moreIsOpen(row(3, 0)), true, "a row added by hand opens ready to type");
    await days.nth(3).getByRole("button", { name: "Remove this day" }).click();
    assert.equal(await shownDayName(), "FRIDAY · LEGS", "with the last day removed, the new last day is shown");
    await choose(page, "three-day.png", image, "image/png");
    assert.equal(await shownDayName(), "MONDAY · PUSH", "a file read again starts from its first day");
    assert.deepEqual([await tabs.count(), await page.getByTestId("import-row").count()], [3, 18]);
    await note("phone: split, remove the shown day, add a day, read again: a day is always shown");

    // A row: what the plan said, the name, and "Sets · Reps" on one line; nothing else until asked.
    const bench = row(0, 0);
    assert.match(await bench.innerText(), /From the plan: Barbell Bench Press 3 sets of 8-12 reps/);
    assert.equal(await bench.getByTestId("import-exercise").innerText(), "Barbell Bench Press");
    assert.match(await bench.innerText(), /Matched: Barbell Bench Press/);
    assert.deepEqual([await bench.getByTestId("import-sets").inputValue(), await bench.getByTestId("import-reps-min").inputValue(), await bench.getByTestId("import-reps-max").inputValue()], ["3", "8", "12"]);
    for (const id of ["import-exercise", "import-sets", "import-reps-min", "import-reps-max"]) assert.equal(await bench.getByTestId(id).isVisible(), true, `${id} is shown without opening anything`);
    assert.equal(await moreIsOpen(bench), false);
    for (const id of ["import-weight", "import-unit", "import-rest", "import-notes", "import-split-day"]) assert.equal(await bench.getByTestId(id).count(), 0, `${id} isn't drawn until “More” is opened`);
    const boxes = [];
    for (const id of ["import-sets", "import-reps-min", "import-reps-max"]) boxes.push(await bench.getByTestId(id).boundingBox());
    assert.ok(boxes.every((b) => Math.abs(b.y - boxes[0].y) < 1), `sets and reps are on one line at 390 px (${boxes.map((b) => Math.round(b.y)).join(", ")})`);
    assert.ok(boxes[2].x + boxes[2].width <= 390, "and inside the screen");
    // A row with nothing to check has no badge; one that needs the person says so.
    const press = row(0, 1);
    assert.deepEqual([await press.getAttribute("data-ready"), await press.getByTestId("import-row-status").count(), await press.getByTestId("import-row-problems").count()], ["true", 0, 0], "a matched row with nothing to check: no badge, no “Needs”");
    await note("phone: a row shows its name and sets x reps without opening anything");

    // A number read unsurely is kept, and confirmed in one tap.
    assert.equal(await bench.getAttribute("data-ready"), "false");
    assert.match(tidy(await bench.locator('[data-testid="import-row-doubt"][data-field="reps"]').innerText()), /Reps 8–12: read as “B-12”/);
    assert.equal(tidy(await bench.getByTestId("import-confirm").innerText()), "Confirm 8–12");
    await bench.getByTestId("import-confirm").click();
    assert.deepEqual([await bench.getAttribute("data-ready"), await bench.getByTestId("import-row-doubt").count()], ["true", 0]);

    // An ambiguous name is answered in one tap on a chip; nothing was chosen for the person, and the plan's words stay.
    const shoulder = row(0, 2);
    assert.deepEqual([await shoulder.getAttribute("data-status"), await shoulder.getAttribute("data-match-class"), await shoulder.getByTestId("import-exercise").innerText()], ["needs", "ambiguous", "Choose…"]);
    assert.match(await shoulder.innerText(), /Could be more than one exercise|Not in the library/);
    assert.deepEqual((await shoulder.getByTestId("import-suggestion").allInnerTexts()).map(tidy), ["Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"]);
    assert.deepEqual([await shoulder.getByTestId("import-other").count(), await shoulder.getByTestId("import-skip").count()], [1, 1]);
    await shoulder.getByTestId("import-suggestion").first().click();
    assert.equal(await page.getByRole("dialog", { name: "Choose exercise" }).count(), 0, "one tap: the picker didn't open");
    assert.deepEqual([await shoulder.getAttribute("data-status"), await shoulder.getByTestId("import-exercise").innerText(), await shoulder.getByTestId("import-suggestion").count()], ["chosen", "Seated Dumbbell Shoulder Press", 0]);
    assert.match(await shoulder.innerText(), /The plan says “Dumbbell Shoulder Press”; you chose Seated Dumbbell Shoulder Press\./);
    assert.match(await shoulder.innerText(), /From the plan: Dumbbell Shoulder Press 3 sets of 8-12 reps/, "what the plan said stays on the row");
    await note("phone: an ambiguous exercise chosen with one tap on a chip");

    // The other days, by their tabs.
    await tabs.nth(1).click();
    assert.equal(await shownDayName(), "WEDNESDAY · PULL");
    assert.deepEqual(await tabs.evaluateAll((els) => els.map((e) => e.getAttribute("aria-selected"))), ["false", "true", "false"]);
    assert.equal(await days.nth(0).isVisible(), false, "Monday is hidden while Wednesday is shown");
    assert.equal(await page.locator('[data-testid="import-row"]:visible').count(), 6);
    assert.match(await row(1, 1).innerText(), /Barbell Bent Over Row[\s\S]*Matched: Barbell Row/, "a reviewed other name is said in words");
    // "Other…" opens the shared picker, which says what it is for and keeps its two buttons inside the screen.
    const pull = row(1, 0);
    await pull.getByTestId("import-other").click();
    const picker = page.getByRole("dialog", { name: "Choose exercise" });
    await picker.waitFor();
    assert.equal(tidy(await picker.locator("h2").innerText()), "Choose the exercise");
    const skip = await picker.getByTestId("picker-skip").boundingBox(), fresh = await picker.getByTestId("picker-new").boundingBox();
    assert.ok(skip.x >= 0 && fresh.x + fresh.width <= 390, `the picker's two buttons are inside the screen (${JSON.stringify([skip, fresh])})`);
    assert.ok(skip.x + skip.width <= fresh.x + 1 || skip.y + skip.height <= fresh.y + 1, "and don't overlap");
    await noSideScroll("the picker open");
    await picker.getByRole("button", { name: "Close", exact: true }).click();
    await picker.waitFor({ state: "hidden" });
    assert.equal(await pull.getAttribute("data-status"), "needs", "closing the picker chooses nothing");
    await tabs.nth(2).click();
    assert.equal(await shownDayName(), "FRIDAY · LEGS");
    // A number two readings disagreed on is empty, with what each read; it holds Save back until typed.
    const legPress = row(2, 2);
    assert.match(await legPress.innerText(), /Matched: Leg Press/);
    assert.deepEqual([await legPress.getByTestId("import-sets").inputValue(), await legPress.getAttribute("data-ready")], ["", "false"]);
    assert.match(tidy(await legPress.locator('[data-testid="import-row-doubt"][data-field="sets"]').innerText()), /Sets left empty: read as 3 and as 8\. Check your image and type it\./);
    assert.match(await legPress.getByTestId("import-row-problems").innerText(), /Needs: sets/);
    // Text that wasn't read clearly: the line as read, and nothing offered by likeness.
    const unclear = row(2, 4);
    assert.deepEqual([await unclear.getAttribute("data-status"), await unclear.getByTestId("import-suggestion").count()], ["unclear", 0]);
    assert.match(await unclear.getByTestId("import-row-unclear").innerText(), /Read from the image, not clearly: Lying Log Curls 3 sets of 8-12 reps/);
    await note("phone: each day by its tab; a disagreed number empty with its reason; unclear text shown as read");

    // "Next": the next thing to check, wherever it is, switching day. CR-0023 (owner W-2, final): the rows come first, in
    // the page's order, and the program's name is asked for last, beside Save.
    const before = await barSays("phone, part done");
    assert.ok(before >= 8, `things are left (${before})`);
    const mainNav = page.locator('nav[aria-label="Main"]:visible');
    if ((await mainNav.count()) === 1) {
      const barBox = await bar.boundingBox(), navBox = await mainNav.boundingBox();
      assert.ok(barBox.y + barBox.height <= navBox.y + 1, `the bar sits above the app's tab bar (${Math.round(barBox.y + barBox.height)} <= ${Math.round(navBox.y)})`);
    }
    await page.getByTestId("import-next").click();
    assert.equal(await shownDayName(), "MONDAY · PUSH", "Next switched to the day its next thing is in");
    await inSight(row(0, 2), "Monday's third row (its reps still to confirm), after Next");
    await page.getByTestId("import-next").click();
    await inSight(row(0, 3), "Monday's fourth row, after Next again");
    assert.equal(await shownDayName(), "MONDAY · PUSH");
    await noSideScroll("after Next");
    await note("phone: Next leads to the next thing to check, switching day");

    // Everything answered, each in the fewest taps the row offers.
    const taps = { confirm: 0, chip: 0, picker: 0, typed: 0 };
    for (let d = 0; d < 3; d++) {
      await tabs.nth(d).click();
      const list = days.nth(d).getByTestId("import-row");
      for (let i = 0; i < await list.count(); i++) {
        const r = list.nth(i);
        if ((await r.getAttribute("data-ready")) === "true") continue;
        while (await r.getByTestId("import-confirm").count()) { await r.getByTestId("import-confirm").first().click(); taps.confirm++; }
        if (await r.getByTestId("import-suggestion").count()) { await r.getByTestId("import-suggestion").first().click(); taps.chip++; }
        else if ((await r.getByTestId("import-exercise").getAttribute("data-choice")) === "") { await chooseExercise(page, r, { label: "Lying Leg Curl" }); taps.picker++; }
        if ((await r.getByTestId("import-sets").inputValue()) === "") { await r.getByTestId("import-sets").fill("3"); taps.typed++; }
        assert.equal(await r.getAttribute("data-ready"), "true", `${tidy(await r.innerText()).slice(0, 60)}: answered`);
      }
    }
    assert.deepEqual(taps, { confirm: 3, chip: 3, picker: 1, typed: 1 }, "what the rest of this plan took: three confirmations, three one-tap choices, one search, one number typed");
    assert.equal(await barSays("phone, every row answered"), 1, "only the program's name is left");
    await page.getByTestId("import-next").click();
    await inSight(page.getByTestId("import-program"), "the program's name, the last stop, after Next");
    await page.getByTestId("import-program").fill(program);
    assert.equal(await barSays("phone, all answered"), 0);
    assert.equal(await page.getByTestId("import-day-mark").count(), 0, "no day is marked once nothing in it needs the person");

    // "Review and save": the list of every day, compactly, above the only Save.
    await page.getByTestId("import-next").click();
    const summary = page.getByTestId("import-summary");
    const atTop = async () => { const y = (await summary.boundingBox()).y; return y >= 0 && y <= 120; };
    for (let i = 0; i < 40 && !(await atTop()); i++) await page.waitForTimeout(50);
    assert.ok(await atTop(), `“Review and save” goes to “Before you save” (its top is at ${Math.round((await summary.boundingBox()).y)})`);
    const list = page.getByTestId("import-review-list");
    assert.deepEqual((await list.getByTestId("import-review-day").locator("p").allInnerTexts()).map(tidy), ["1. MONDAY · PUSH · 6 exercises", "2. WEDNESDAY · PULL · 6 exercises", "3. FRIDAY · LEGS · 6 exercises"]);
    const lines = (await list.locator("ul > li").allInnerTexts()).map(tidy);
    assert.equal(lines.length, 18, "every exercise of every day is listed, whichever day is shown above");
    for (const l of lines) assert.match(l, / 3 × 8–12( |$)/, `${l}: with its sets x reps`);
    assert.ok(lines.includes("Barbell Row 3 × 8–12 (the plan says “Barbell Bent Over Rows”)"), `an exercise matched under another name says what the plan said (${lines[7]})`);
    assert.ok(lines.includes("Seated Dumbbell Shoulder Press 3 × 8–12 (the plan says “Dumbbell Shoulder Press”)"));
    assert.ok(lines.includes("Lying Leg Curl 3 × 8–12 (the plan says an unclear line)"));
    assert.deepEqual([await page.getByTestId("import-save").count(), await page.getByTestId("import-save").isDisabled(), await page.getByTestId("import-add-day").count()], [1, false, 1]);
    assert.equal(await page.getByTestId("import-schedule").isChecked(), false, "the schedule is untouched unless ticked");
    await noSideScroll("at “Before you save”");
    const shown = [];
    for (let d = 0; d < 3; d++) shown.push([await days.nth(d).getByTestId("import-day-name").inputValue(), await days.nth(d).getByTestId("import-exercise").allInnerTexts()]);
    await note("phone: “Review and save” shows every day compactly above the only Save");

    await page.getByTestId("import-save").click();
    await page.getByTestId("import-saved").waitFor({ timeout: 20000 });
    assert.match(await page.getByTestId("import-saved-schedule").innerText(), /schedule wasn't changed/);
    return { program, days: shown, taps };
  } finally {
    await page.unroute(reader, stub);
  }
}

/** CR-0023: `phoneReview` in this suite: a signed-in phone-size page on the real app, and what was stored compared with what it showed. */
async function phone(browser, engine) {
  const { user, page, sent } = await signedIn(browser, `phone${engine}`, PHONE);
  const name = `Phone ${engine}`;
  const shown = await phoneReview(page, { program: name, note: (s) => step(`${engine}: CR-0023 ${s}`) });
  const stored = await prisma.workoutProgram.findFirst({ where: { userId: user.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" }, include: { exercise: true } } } } } });
  assert.equal(stored.name, name);
  assert.deepEqual(stored.templates.map((t) => [t.name, t.exercises.map((e) => e.exercise.name)]), shown.days, "what was stored is what the review showed");
  assert.deepEqual(stored.templates.map((t) => [t.name, t.exercises.map((e) => e.exercise.name)]), [
    ["MONDAY · PUSH", ["Barbell Bench Press", "Dumbbell Incline Press", "Seated Dumbbell Shoulder Press", "Cable Fly", "Triceps Pushdown", "Dumbbell Overhead Triceps Extension"]],
    ["WEDNESDAY · PULL", ["Pull-Up", "Barbell Row", "Seated Cable Row", "Face Pull", "Barbell Curl", "Hammer Curl"]],
    ["FRIDAY · LEGS", ["Back Squat", "Romanian Deadlift", "Leg Press", "Leg Extension", "Lying Leg Curl", "Standing Calf Raise"]],
  ]);
  for (const e of stored.templates.flatMap((t) => t.exercises)) assert.deepEqual([e.targetSets, e.targetRepsMin, e.targetRepsMax, e.targetWeightKg, e.restSeconds, e.notes], [3, 8, 12, null, null, null], `${e.exercise.name}: 3 x 8-12 and nothing made up`);
  assert.equal(await prisma.scheduleSlot.count({ where: { userId: user.id } }), 0, "no schedule slot was created");
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: user.id } }), 3);
  assert.deepEqual(sent.map((r) => r.path), ["/api/workouts/import/ocr", "/api/workouts/import/ocr", "/api/workouts/import"], "the image went to the (stubbed) reader each time it was chosen; one save");
  step(`${engine}: CR-0023 the review at phone size (390 x 664, reader stubbed with the recorded text of the owner's three-day image): one day at a time by tabs, rows with their name and sets x reps and nothing else until asked, one-tap choices and confirmations, a disagreed number left empty with its reason, Next across days, “Review and save” listing every day above the only Save; saved as three days of six at 3 x 8-12, schedule untouched`);
}

if (!MAIN) module.exports = { PHONE, choose, chooseExercise, moreIsOpen, openMore, phoneReview, rows, sources, statusAgrees };
else (async () => {
  await target.verifyServer();
  const chromium = await playwright.chromium.launch(target.launchOptions("chromium"));
  try {
    await fullImport(chromium);
    await everyFormat(chromium, "chromium");
    await tableImage(chromium, "chromium");
    await threeColumns(chromium, "chromium");
    await byHand(chromium, "chromium");
    await failedRead(chromium, "chromium");
    await hostile(chromium);
    await phone(chromium, "chromium");
  } finally { await chromium.close(); }
  for (const engine of ["firefox", "webkit"]) {
    const browser = await playwright[engine].launch(target.launchOptions(engine));
    try { await everyFormat(browser, engine); await tableImage(browser, engine); await threeColumns(browser, engine); await byHand(browser, engine); await phone(browser, engine); } finally { await browser.close(); }
  }
  console.log("ALL WORKOUT IMPORT CHECKS PASSED");
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
