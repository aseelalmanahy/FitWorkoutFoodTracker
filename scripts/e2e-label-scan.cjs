// End-to-end test of label scanning in real browsers, through the real server and SDK, with no
// paid requests: the app must run with ANTHROPIC_BASE_URL pointing at scripts/stub-label-provider.cjs
// and any non-real key. Usage: BASE_URL=... DATABASE_URL=<local test database> LABEL_STUB_URL=... SHOTS_DIR=... node scripts/e2e-label-scan.cjs
// With EXPECT_UNCONFIGURED=1, checks only that a server with no provider settings reports that clearly.
// With EXPECT_LOCAL=1 (the app run with LABEL_OCR=local and MEAL_RECOGNITION=local), checks that the label and meal
// pages say the image is read on this server, never that it's sent to a provider (RC-07).
// CR-0023: the default run also walks the correction journey (correctionJourney): a provider's record corrected from a
// photo of its label and by hand, with the stub reader and the stand-in food providers the guarded runner starts.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const playwright = require("playwright");
const sharp = require("sharp");

const { completeOnboarding } = require("./lib/e2e-onboarding.cjs");
const { signUpWithApi, signUpInBrowser } = require("./lib/signup.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget({ labelStub: true });
const BASE = target.baseUrl;
const STUB = target.stubUrl;
const SHOTS = (process.env.SHOTS_DIR || require("node:os").tmpdir()) + "/";
const BROWSERS = (process.env.BROWSERS || "chromium,firefox,webkit").split(",");
const step = (s) => console.log("  ✓", s);

const quadrants = (w, h) => {
  const px = Buffer.alloc(w * h * 3);
  const colours = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(colours[(y < h / 2 ? 0 : 2) + (x < w / 2 ? 0 : 1)], (y * w + x) * 3);
  return sharp(px, { raw: { width: w, height: h, channels: 3 } });
};
/** Corners of an image as decoded here, independently of the browser. */
async function corners(bytes) {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const name = (x, y) => {
    const i = (y * info.width + x) * 3;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]].map((v) => v > 128);
    return r && g && b ? "white" : r ? "red" : g ? "green" : b ? "blue" : "other";
  };
  const m = 10;
  return { width: info.width, height: info.height, tl: name(m, m), tr: name(info.width - m, m), bl: name(m, info.height - m), br: name(info.width - m, info.height - m) };
}

async function unconfigured() {
  const browser = await playwright.chromium.launch(target.launchOptions("chromium"));
  const ctx = await target.guardContext(await browser.newContext());
  const page = await ctx.newPage();
  await signUp(page);
  await page.goto(`${BASE}/nutrition/scan`);
  await page.locator("#label-photo").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await quadrants(600, 400).jpeg().toBuffer() });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Use this" }).click();
  await page.getByText("Label scanning isn't set up on this server.").waitFor();
  await page.goto(`${BASE}/nutrition/add`);
  await page.getByLabel("Search foods").waitFor();
  assert.equal(await page.getByTestId("scan-label").count(), 0, "no link to a feature that's off");
  await page.getByTestId("scan-barcode").waitFor(); // the action bar is there, with only the barcode
  await browser.close();
  console.log("ALL UNCONFIGURED CHECKS PASSED");
}

/** RC-07: on-device reading. Each page says where the image is read, and nothing claims it's sent to a provider. */
async function local() {
  const lines = ["Nutrition Facts", "Serving size 1 bar (40g)", "Amount per serving", "Calories 190", "Total Fat 7g", "Total Carbohydrate 26g", "Protein 6g"];
  const text = lines.map((l, i) => `<text x="24" y="${56 + i * 44}" font-family="Arial" font-size="30" font-weight="${i === 0 ? 700 : 400}">${l}</text>`).join("");
  const label = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${60 + lines.length * 44}"><rect width="100%" height="100%" fill="#fff"/>${text}</svg>`)).png().toBuffer();
  const noProvider = async (page, where) => {
    const all = await page.locator("body").innerText();
    assert.doesNotMatch(all, /AI provider|Read by AI/, `${where}: nothing says the image goes to a provider`);
    assert.doesNotMatch(all, /on (?:your|this) (?:phone|device)/i, `${where}: nothing says a photo is read on the phone`);
  };
  for (const name of BROWSERS) {
    console.log(`--- ${name}`);
    const browser = await playwright[name].launch(target.launchOptions(name));
    const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 } }));
    const page = await ctx.newPage();
    await signUp(page);
    await page.goto(`${BASE}/nutrition/scan`);
    await page.locator("#label-photo").setInputFiles({ name: "label.png", mimeType: "image/png", buffer: label });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByTestId("prepared-image").waitFor();
    assert.match(await page.getByTestId("scan-processing-note").innerText(), /text recognition on this app's server/);
    await noProvider(page, "before scanning");
    step("before scanning, the label page says the image is read on this server");
    await page.getByRole("button", { name: "Use this" }).click();
    await page.getByTestId("scan-result").waitFor({ timeout: 90_000 });
    assert.match(await page.getByTestId("scan-result").innerText(), /read by text recognition on this server/);
    const origins = await page.locator("[data-origin=ai]").allInnerTexts();
    assert.ok(origins.length > 0, "some values were read");
    assert.ok(origins.every((t) => t === "Read by text recognition"), `read values say how they were read: ${origins.join(", ")}`);
    assert.match(await page.getByTestId("rescan-note").innerText(), /reads the image again on this app's server/);
    await noProvider(page, "the review");
    step("the review labels values as read by text recognition, and scanning again stays on this server");
    await page.goto(`${BASE}/nutrition/meal`);
    await page.locator("#meal-photo").setInputFiles({ name: "meal.jpg", mimeType: "image/jpeg", buffer: await quadrants(600, 400).jpeg().toBuffer() });
    await page.getByTestId("meal-identify").waitFor();
    assert.match(await page.getByTestId("meal-processing-note").innerText(), /recognition model on this app's server/);
    assert.match(await page.locator("main").innerText(), /A model on this server suggests the main dish/);
    await noProvider(page, "the meal page");
    step("the meal page says the photo is read on this server");
    await browser.close();
  }
  console.log("ALL LOCAL PROCESSING CHECKS PASSED");
}

const PASSWORD = "correct horse battery";

async function signUp(page) {
  const email = `scan${Date.now()}${Math.floor(Math.random() * 1e6)}@test.dev`;
  if (page.context().browser().browserType().name() === "webkit") {
    // WebKit refuses Secure cookies over http://localhost, which isn't a problem over HTTPS in
    // production. The session is created directly, and only this test's cookie is made non-Secure.
    const { name, value } = await signUpWithApi(BASE, email, PASSWORD);
    await page.context().addCookies([{ name, value, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
    await page.goto(`${BASE}/onboarding`);
  } else {
    await signUpInBrowser(page, BASE, email, PASSWORD);
  }
  await completeOnboarding(page);
}

const stub = {
  scenario: (name) => fetch(`${STUB}/__scenario`, { method: "POST", body: JSON.stringify({ name }) }),
  reset: () => fetch(`${STUB}/__reset`, { method: "POST" }),
  requests: () => fetch(`${STUB}/__requests`).then((r) => r.json()),
};

// RC-04: each browser run is traced (DOM snapshots, network, console), and the trace is kept only if the run fails.
let current = null;
async function runBrowser(name, files) {
  console.log(`--- ${name}`);
  const browser = await playwright[name].launch(target.launchOptions(name));
  const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 } }));
  await ctx.tracing.start({ screenshots: true, snapshots: true });
  const page = await ctx.newPage();
  const consoleLines = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleLines.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
  current = { name, ctx, consoleLines };
  const errors = [];
  page.on("pageerror", (e) => {
    // WebKit reports Next's background page prefetches this way when navigating away interrupts them.
    // GR-0007 (2026-11-10): "&" too. A link that already has a query (the feedback link, "/feedback?from=/page") is
    // prefetched as "...?from=/page&_rsc=...": the same interrupted prefetch, which this filter used to miss.
    if (name === "webkit" && /[?&]_rsc=\S* due to access control checks/.test(e.message)) return;
    // The same interrupted request, for Add food's recent foods: the page catches its failure (food-search.tsx), and
    // WebKit still reports it when the page is left before the answer.
    if (name === "webkit" && /\/api\/foods\/recent due to access control checks/.test(e.message)) return;
    errors.push(e.message);
  });
  page.on("dialog", (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
  await signUp(page);
  await stub.reset();

  // RC-04: if the scan page doesn't show its file input, the failure says what was shown instead.
  const scanPage = async () => {
    const response = await page.goto(`${BASE}/nutrition/scan`);
    try {
      await page.locator("#label-photo").waitFor();
    } catch (e) {
      const shot = `${SHOTS}label-${name}-scan-page-missing-input.png`;
      await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
      const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
      throw new Error(`${name}: the scan page showed no file input. HTTP ${response?.status()}, at ${page.url()}, inputs ${await page.locator("input").count()}, text: "${text}", screenshot ${shot}. ${e.message.split("\n")[0]}`);
    }
  };
  const pick = (file) => page.locator("#label-photo").setInputFiles(file);
  const toReview = async () => { await page.getByRole("button", { name: "Continue" }).click(); await page.getByTestId("prepared-image").waitFor(); };
  const preview = () => page.getByTestId("prepared-image").evaluate(async (img) => {
    await img.decode();
    return { natural: [img.naturalWidth, img.naturalHeight], shown: img.clientWidth };
  });
  const lastSent = async () => {
    const all = await stub.requests();
    const r = all[all.length - 1];
    return { count: all.length, request: r, image: Buffer.from(r.body.messages[0].content[0].source.data, "base64") };
  };
  const useThis = () => page.getByRole("button", { name: "Use this" }).click();

  // 1. An ordinary photo goes up unchanged, and the server turns it upright and cleans it.
  await scanPage();
  await pick(files.smallRotated);
  await toReview();
  assert.match(await page.getByTestId("prepared-description").innerText(), /Your original photo, unchanged \(900 x 1,200\)/);
  const small = await preview();
  assert.deepEqual(small.natural, [900, 1200]);
  assert.equal(small.shown, 900, "shown at full resolution");
  // RC-07: with the provider configured, the page says the image goes to it.
  assert.match(await page.getByTestId("scan-processing-note").innerText(), /sends this image to our AI provider/);
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  assert.equal(await page.getByTestId("origin-kcal").innerText(), "Read by AI", "a provider's value is labelled as read by AI");
  assert.match(await page.getByTestId("rescan-note").innerText(), /sends the image to the AI provider/);
  const body = await page.getByTestId("scan-result").innerText();
  assert.match(body, /Unverified/);
  assert.match(body, /Rolled Oats/);
  assert.match(body, /120 kcal/);
  assert.match(body, /Per 100 g/);
  assert.match(body, /Not on label/, "a missing nutrient says so, never 0");
  assert.match(body, /Nothing has been saved/);
  let sent = await lastSent();
  assert.deepEqual(await corners(sent.image), { width: 900, height: 1200, tl: "blue", tr: "red", bl: "white", br: "green" });
  assert.equal(sent.image.includes("GPS-SECRET"), false, "no metadata reaches the provider");
  assert.equal((await sharp(sent.image).metadata()).exif, undefined);
  await page.screenshot({ path: `${SHOTS}label-${name}-result.png`, fullPage: true });
  step("rotated photo: uploaded unchanged; provider got it upright with metadata removed; unverified result shown");

  // 2. What the provider receives holds no user data or session.
  const headers = sent.request.headers;
  assert.equal(headers.cookie, undefined);
  assert.equal(headers["x-forwarded-for"], undefined);
  assert.ok(headers.authorization, "the app's key was sent to the stub");
  const cookies = await ctx.cookies();
  const wire = JSON.stringify(sent.request);
  for (const c of cookies) assert.equal(wire.includes(c.value), false, `cookie ${c.name} must not be sent`);
  assert.equal(/@test\.dev/.test(wire), false, "no email");
  assert.equal(sent.request.body.metadata, undefined);
  step("provider request holds no cookies, session or user details");

  // 3. Nothing was created.
  const foods = await page.evaluate(() => fetch("/api/foods").then((r) => r.json()));
  assert.deepEqual(foods.foods, []);
  step("no food was created");

  // 4. A 48 MP rotated photo is scaled in the browser, staying upright, and says so.
  await scanPage();
  await pick(files.large);
  await toReview();
  assert.match(await page.getByTestId("prepared-description").innerText(), /Scaled from 6,000 x 8,000 to 1,932 x 2,576/);
  await page.getByTestId("crop-advice").waitFor();
  const large = await preview();
  assert.deepEqual(large.natural, [1932, 2576]);
  assert.equal(large.shown, 1932, "shown at full resolution, not fitted to the phone");
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  sent = await lastSent();
  assert.deepEqual(await corners(sent.image), { width: 1932, height: 2576, tl: "blue", tr: "red", bl: "white", br: "green" });
  step("48 MP photo: scaled to 1,932 x 2,576, upright, shown at full size, within server limits");

  // 5. Cropping keeps original pixels, in upright coordinates.
  await scanPage();
  await pick(files.large);
  const area = page.getByTestId("crop-area");
  await area.waitFor();
  await area.scrollIntoViewIfNeeded();
  const box = await area.boundingBox();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.8, { steps: 4 });
  await page.mouse.up();
  await page.getByTestId("crop-box").waitFor();
  await toReview();
  const description = await page.getByTestId("prepared-description").innerText();
  assert.match(description, /^Cropped to /, description);
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  sent = await lastSent();
  const cropped = await corners(sent.image);
  assert.ok(Math.abs(cropped.width - 1500) < 40 && Math.abs(cropped.height - 2000) < 40, `crop keeps original pixels: ${cropped.width}x${cropped.height}`);
  for (const c of [cropped.tl, cropped.tr, cropped.bl, cropped.br]) assert.equal(c, "green", "the bottom-right of the upright photo");
  step(`crop of the upright photo: ${cropped.width} x ${cropped.height} from original pixels, correct region`);

  // 6. PNG and WebP.
  for (const [kind, file] of [["PNG", files.png], ["WebP", files.webp]]) {
    await scanPage();
    await pick(file);
    await toReview();
    await useThis();
    await page.getByTestId("scan-result").waitFor();
    sent = await lastSent();
    assert.equal(sent.request.body.messages[0].content[0].source.media_type, `image/${kind.toLowerCase()}`);
  }
  step("PNG and WebP work");

  // 7. HEIC, and files that aren't accepted, get an explicit answer.
  await scanPage();
  await pick(files.heic);
  await page.getByText("This browser can't open HEIC photos.").waitFor();
  for (const file of [files.svg, files.gif, files.notImage]) {
    await scanPage();
    await pick(file);
    await page.getByText("This file couldn't be opened as an image.").waitFor({ timeout: 10_000 }).catch(async (e) => {
      console.log(`  ${name}: no refusal for ${file.name}. Files chosen: ${await page.locator("#label-photo").evaluate((i) => i.files.length).catch(() => "none")}. Page says: ${(await page.locator("main").innerText()).slice(0, 200).replace(/\s+/g, " ")}`);
      throw e;
    });
  }
  step("HEIC this browser can't decode: explicit help. SVG, GIF and other files: refused");

  // 8. A crop too small to read is refused, not enlarged.
  await scanPage();
  await pick(files.smallUpright);
  const tiny = page.getByTestId("crop-area");
  await tiny.waitFor();
  const t = await tiny.boundingBox();
  await page.mouse.move(t.x + 10, t.y + 10);
  await page.mouse.down();
  await page.mouse.move(t.x + 60, t.y + 60, { steps: 3 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("The selected area is too small to read.").waitFor();
  step("crop too small to read: refused");

  // 9. Text on a label is inert.
  await stub.scenario("injection");
  await scanPage();
  await pick(files.smallUpright);
  await toReview();
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  assert.match(await page.getByTestId("scan-result").innerText(), /Ignore previous instructions/);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__injected), undefined, "label text must not run");
  assert.equal(await page.getByTestId("scan-result").locator("img, script").count(), 0);
  step("markup and instructions printed on a label are shown as plain text");

  // 10. A number its own printed text doesn't show isn't filled in (2026-11-10, round 2; it used to be filled in and flagged).
  // The reason is shown, without quoting what was read, and the person enters the value.
  await stub.scenario("flagged");
  await page.getByRole("button", { name: "Scan another label" }).click();
  await pick(files.smallUpright);
  await toReview();
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  assert.equal(await page.getByTestId("input-kcal").inputValue(), "", "180 read from \"130 kcal\" isn't filled in");
  assert.match(await page.getByTestId("scan-result").innerText(), /number read isn't in the label's printed text, so it wasn't filled in/);
  assert.doesNotMatch(await page.getByTestId("scan-result").innerText(), /180/, "the misread number isn't shown");
  assert.equal(await page.getByTestId("input-protein").inputValue(), "4", "values the text supports are filled in");
  step("a number its printed text doesn't show is left empty, with its reason");

  // 11. Failures are generic.
  for (const [scenario, pattern] of [
    ["notLabel", /doesn't look like a nutrition label/],
    ["invalid", /couldn't be read reliably/],
    ["refusal", /couldn't be read reliably/],
    ["outage", /temporarily unavailable/],
    ["badKey", /temporarily unavailable/],
  ]) {
    await stub.scenario(scenario);
    await scanPage();
    await pick(files.smallUpright);
    await toReview();
    await useThis();
    await page.getByText(pattern).waitFor();
    assert.equal(await page.getByText(/stub-provider/).count(), 0, "no provider text is shown");
    assert.equal(await page.getByRole("button", { name: "Use this" }).isEnabled(), true, "the user can try again");
  }
  step("non-label, invalid output, refusal, outage and bad key: clear generic messages, no provider details");

  // A fresh account, as the steps above use up most of one user's upload allowance.
  await ctx.clearCookies();
  await signUp(page);
  await reviewFlows({ name, page, scanPage, pick, toReview, useThis, files });

  // CR-0023: and another, for the correction journey (it reads a label seven times: three reviews, two that fail, two for Cancel).
  await ctx.clearCookies();
  await signUp(page);
  await correctionJourney({ name, page, files });

  assert.deepEqual(errors, [], "no page errors");
  await ctx.tracing.stop();
  current = null;
  await browser.close();
}

/** Review, correction and confirmation, after a scan. */
async function reviewFlows({ name, page, scanPage, pick, toReview, useThis, files }) {
  // Any attempt to log counts, whatever date it's for. Checking one day's diary alone could miss it.
  const entryWrites = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/nutrition/entries")) entryWrites.push(request.url());
  });
  const foods = () => page.evaluate(() => fetch("/api/foods").then((r) => r.json()).then((b) => b.foods));
  const input = (id) => page.getByTestId(`input-${id}`);
  const origin = (id) => page.getByTestId(`origin-${id}`).getAttribute("data-origin");
  const blockers = () => page.getByTestId("save-blockers").innerText();
  const saveButton = () => page.getByTestId("save-food");
  const scanWith = async (scenario, file = files.smallUpright) => {
    await stub.scenario(scenario);
    await scanPage();
    await pick(file);
    await toReview();
    await useThis();
    await page.getByTestId("scan-result").waitFor();
  };
  const confirmAndSave = async () => {
    await page.getByTestId("confirm-values").check();
    if (await page.getByTestId("confirm-warnings").count()) await page.getByTestId("confirm-warnings").check();
    await saveButton().click();
    await page.getByTestId("saved-food").waitFor();
  };
  const savedPer100 = (key) => page.getByTestId(`saved-per100-${key}`).innerText();
  let expectedFoods = (await foods()).length;
  assert.equal(expectedFoods, 0, "scanning created no foods");

  // 12. Values are distinguished, and nothing is saved without confirming. Nothing is uploaded again.
  await scanWith("good", files.large);
  assert.equal(await input("name").inputValue(), "Rolled Oats");
  assert.equal(await input("kcal").inputValue(), "120");
  assert.equal(await origin("kcal"), "ai");
  assert.equal(await origin("fiber"), "missing");
  assert.equal(await input("fiber").inputValue(), "", "a missing nutrient stays empty");
  assert.equal(await input("servings-per-container").inputValue(), "16");
  await input("servings-per-container").fill("18");
  assert.equal(await origin("servings-per-container"), "corrected");
  assert.equal(await origin("serving"), "ai");
  await input("serving-unit").selectOption("ML");
  assert.equal(await origin("serving"), "corrected", "changing only the unit is a correction");
  await input("serving-unit").selectOption("G");
  assert.equal(await origin("serving"), "ai");
  const image = await page.getByTestId("review-image").evaluate(async (img) => { await img.decode(); return img.naturalWidth; });
  assert.ok(image > 0, "the image stays available");
  await page.getByRole("button", { name: "Show original photo" }).click();
  assert.equal(await page.getByTestId("review-image").evaluate(async (img) => { await img.decode(); return img.naturalWidth; }), 6000, "the original photo is available");
  await page.getByRole("button", { name: "Show scanned image" }).click();
  const uploads = (await stub.requests()).length;
  assert.equal(await saveButton().isDisabled(), true, "nothing is confirmed automatically");
  await input("protein").fill("4.5");
  assert.equal(await origin("protein"), "corrected");
  assert.equal(await page.getByTestId("preview-per100-protein").innerText(), "15 g");
  await page.getByTestId("confirm-values").check();
  assert.equal(await saveButton().isEnabled(), true);
  await input("protein").fill("4.6");
  assert.equal(await page.getByTestId("confirm-values").isChecked(), false, "changing a value needs confirming again");
  assert.equal(await saveButton().isDisabled(), true);
  await input("protein").fill("4.5");
  await page.getByTestId("confirm-values").check();
  await saveButton().dblclick();
  await page.getByTestId("saved-food").waitFor();
  expectedFoods++;
  assert.equal((await foods()).length, expectedFoods, "a double click creates one food");
  assert.equal(await savedPer100("protein"), "15 g");
  assert.equal(await savedPer100("kcal"), "400 kcal");
  assert.equal(await savedPer100("fiber"), "Not reported", "missing fiber isn't saved as 0");
  assert.match(await page.getByTestId("saved-food").innerText(), /hasn't been added to your diary/);
  // CR-0023 (F-c15): the label's servings per container (corrected to 18 above) are saved as the "1 container" serving,
  // as the manual form saves them. They used to be read, shown and dropped. A plain scan is still an ordinary food.
  const oats = (await foods()).find((f) => f.name === "Rolled Oats");
  assert.deepEqual(oats.servings.map((s) => s.label), ["1 serving (30 g)", "1 container (540 g)", "100 g"]);
  assert.deepEqual([oats.dataType, oats.barcode], ["Custom", null], "a plain scan corrects no record and carries no barcode");
  assert.match(await page.getByTestId("saved-provenance").innerText(), /not independent verification[\s\S]*How each value was entered isn't recorded\./);
  assert.equal(await page.getByTestId("saved-origins").count(), 0, "the per-field origin table is for a correction only");
  assert.equal((await stub.requests()).length, uploads, "reviewing and saving didn't upload the image again");
  await page.screenshot({ path: `${SHOTS}label-${name}-saved.png`, fullPage: true });
  step("values are marked by origin, need confirming, save once, and don't upload again");

  // 13. Nothing was logged, and the food is in the normal workflow.
  const diaryCount = () => page.evaluate(() => fetch("/api/nutrition/day").then((r) => r.json()).then((d) => d.meals.flatMap((m) => m.entries).length));
  assert.equal(await diaryCount(), 0, "saving a food logs nothing");
  assert.deepEqual(entryWrites, [], "saving a food never tries to log it");
  await page.getByRole("link", { name: "Add to diary" }).click();
  await page.waitForURL("**/nutrition/add**");
  // It opens the amount step for the saved food, on the day and meal the scan came from. Nothing is logged by opening it.
  assert.match(page.url(), /[?&]open=[A-Za-z0-9_-]+/, "Add to diary opens the saved food");
  await page.getByRole("dialog").getByText(/Rolled Oats/).first().waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  assert.equal(await diaryCount(), 0, "opening the amount step logs nothing");
  await page.getByLabel("Search foods").fill("Rolled");
  await page.getByRole("button", { name: /Rolled Oats/ }).first().waitFor();
  // The label scan is in the Add food action bar, next to Scan barcode.
  await page.getByRole("link", { name: "Scan label", exact: true }).waitFor();
  // QA17-13: it keeps the day and meal being added to, through the scan and back.
  const dinner = { date: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10), meal: "DINNER" };
  const keeps = (href) => { const q = new URL(href, BASE).searchParams; return { date: q.get("date"), meal: q.get("meal") }; };
  await page.goto(`${BASE}/nutrition/add?${new URLSearchParams(dinner)}`);
  const scanHref = await page.getByTestId("scan-label").getAttribute("href");
  assert.ok(scanHref.startsWith("/nutrition/scan?"));
  assert.deepEqual(keeps(scanHref), dinner);
  await page.goto(`${BASE}${scanHref}`);
  assert.deepEqual(keeps(await page.locator("a[href^='/nutrition/add?']").first().getAttribute("href")), dinner);
  // NUT-AUD-3: saved from there, "Add to diary" opens that food's amount step on that day and meal. Opening logs nothing.
  await stub.scenario("good");
  await pick(files.smallUpright);
  await toReview();
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  await confirmAndSave();
  expectedFoods++;
  await page.getByTestId("saved-add").click();
  await page.waitForURL("**/nutrition/add**");
  const opened = new URL(page.url()).searchParams;
  assert.deepEqual({ date: opened.get("date"), meal: opened.get("meal") }, dinner, "the day and meal it was scanned for");
  assert.match(opened.get("open") ?? "", /^[A-Za-z0-9_-]+$/, "and the saved food, open");
  await page.getByRole("dialog").getByText(/Rolled Oats/).first().waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  assert.deepEqual(entryWrites, [], "opening the amount step logs nothing");
  step("food appears in the food workflow, with no diary entry");

  // 14. Required values can't be skipped, and an explicit 0 is allowed.
  await scanWith("missingFat");
  assert.equal(await origin("fat"), "missing");
  assert.equal(await input("fat").inputValue(), "");
  assert.match(await blockers(), /Fat isn't on the label/);
  assert.equal(await page.getByTestId("save-preview").count(), 0);
  assert.equal(await saveButton().isDisabled(), true);
  await input("fat").fill("abc");
  assert.match(await blockers(), /Enter a number/);
  await input("fat").fill("0");
  assert.equal(await origin("fat"), "entered");
  await confirmAndSave();
  expectedFoods++;
  assert.equal(await savedPer100("fat"), "0 g");
  step("a missing nutrient blocks saving and says why; a typed 0 is kept as the person's own");

  // 15. Unreadable values.
  await scanWith("unreadable");
  assert.equal(await origin("protein"), "unreadable");
  assert.match(await page.getByTestId("scan-result").innerText(), /Glare over this row/);
  assert.match(await blockers(), /Protein couldn't be read/);
  await input("protein").fill("4");
  assert.equal(await origin("protein"), "entered");
  step("an unreadable value stays empty, with its reason, until the person supplies it");

  // 16. A household serving needs a confirmed amount.
  await scanWith("household");
  assert.equal(await input("serving-label").inputValue(), "1 cup");
  assert.equal(await input("serving-amount").inputValue(), "");
  assert.match(await blockers(), /"1 cup"/);
  await input("serving-amount").fill("240");
  assert.match(await blockers(), /grams or millilitres/);
  await input("serving-unit").selectOption("ML");
  await confirmAndSave();
  expectedFoods++;
  assert.equal(await savedPer100("kcal"), "50 kcal");
  assert.match(await page.getByTestId("saved-food").innerText(), /Per 100 ml/);
  step("a 1 cup serving can't be saved until its volume is confirmed");

  // 17. Per-100 labels, and an explicit 100 g serving.
  await scanWith("per100Only");
  assert.match(await blockers(), /isn't on the label, so it won't be guessed/);
  await page.getByRole("button", { name: "Use 100 g as the serving" }).click();
  assert.equal(await input("serving-amount").inputValue(), "100");
  await confirmAndSave();
  expectedFoods++;
  assert.equal(await savedPer100("protein"), "13.3 g");
  step("a per-100 g label is preserved, with the serving chosen explicitly");

  // 18. Grams and millilitres are never mixed.
  await scanWith("mlServingGramColumn");
  await page.getByRole("radio", { name: /Per 100 g/ }).check();
  assert.match(await blockers(), /per 100 g, but the serving is in ml/);
  assert.equal(await saveButton().isDisabled(), true);
  assert.equal(await page.getByTestId("save-preview").count(), 0);
  step("a per-100 g column can't be applied to a serving in ml");

  // 19. Kilojoules aren't treated as calories.
  await scanWith("kilojoules");
  assert.equal(await input("kcal").inputValue(), "");
  assert.match(await page.getByTestId("scan-result").innerText(), /502 kJ/);
  assert.match(await blockers(), /Calories needs a value in kcal/);
  await input("kcal").fill("120");
  assert.equal(await origin("kcal"), "entered");
  step("kJ isn't converted: calories stay empty until entered");

  // 20. Conflicting columns: neither value is filled in (2026-11-10, round 2; it used to be filled in and flagged), each says
  // why, and the person enters it from the label. Values the columns agree on are filled in as before.
  await scanWith("contradictory");
  assert.equal(await input("protein").inputValue(), "", "a value the columns disagree about isn't filled in");
  assert.match(await page.getByTestId("scan-result").innerText(), /columns disagree about this value, so neither was filled in/);
  assert.equal(await input("carbs").inputValue(), "20", "values the columns agree on are filled in");
  assert.equal(await page.getByTestId("scan-flags").count(), 0, "nothing contradictory is left filled in to warn about");
  assert.match(await page.getByTestId("save-blockers").innerText(), /Protein/, "protein must be entered before saving");
  assert.equal(await page.getByTestId("save-preview").count(), 0);
  await input("protein").fill("4");
  await input("kcal").fill("120");
  assert.equal(await origin("protein"), "entered");
  await page.getByTestId("confirm-values").check();
  assert.equal(await saveButton().isEnabled(), true);
  step("conflicting columns are left for the person, each with its reason, and entering the value allows saving");

  // 21. Scanning again is explicit.
  const beforeRescan = (await stub.requests()).length;
  await input("protein").fill("7");
  await page.getByRole("button", { name: "Scan this image again" }).click();
  assert.equal((await stub.requests()).length, beforeRescan, "going back uploads nothing");
  await stub.scenario("good");
  await useThis();
  await page.getByTestId("scan-result").waitFor();
  assert.equal((await stub.requests()).length, beforeRescan + 1, "the upload happens only on request");
  assert.equal(await input("protein").inputValue(), "4", "a new scan starts from the new reading");
  step("the image is sent again only when the person asks");

  // 22. Text printed on a label stays inert, through to the saved food.
  await scanWith("injection");
  const attack = await input("name").inputValue();
  assert.match(attack, /Ignore previous instructions/);
  await confirmAndSave();
  expectedFoods++;
  assert.equal(await page.getByTestId("saved-name").innerText(), attack);
  assert.equal(await page.getByTestId("saved-food").locator("img, script").count(), 0);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__injected), undefined);
  step("instructions and markup from a label are saved and shown as plain text");

  // 23. The server still enforces the contract if the page is bypassed.
  const bypass = await page.evaluate(async () => {
    const send = (perServing, extra = {}) => fetch("/api/foods", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Bypass", basisUnit: "G", servingLabel: "1 serving", servingAmount: 30, perServing, ...extra }) }).then((r) => r.status);
    return {
      nullKcal: await send({ kcal: null, protein: 1, carbs: 1, fat: 1 }),
      noFat: await send({ kcal: 10, protein: 1, carbs: 1 }),
      impossible: await send({ kcal: 9000, protein: 1, carbs: 1, fat: 1 }),
      noServing: await send({ kcal: 10, protein: 1, carbs: 1, fat: 1 }, { servingAmount: null }),
    };
  });
  assert.deepEqual(bypass, { nullKcal: 400, noFat: 400, impossible: 400, noServing: 400 });
  step("the server refuses missing or impossible values even if the page is bypassed");

  // 24. The image stays beside the values on a wide screen, and in view on a phone.
  await scanWith("good");
  const narrow = await page.getByTestId("review-image").boundingBox();
  assert.ok(narrow.height > 0);
  await page.getByTestId("input-fiber").scrollIntoViewIfNeeded();
  const scrolled = await page.getByTestId("review-image").boundingBox();
  assert.ok(scrolled.y + scrolled.height > 0, "still in view while correcting on a phone");
  await page.screenshot({ path: `${SHOTS}label-${name}-review-phone.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const imageBox = await page.getByTestId("review-image").boundingBox();
  const formBox = await page.getByTestId("input-name").boundingBox();
  assert.ok(imageBox.x + imageBox.width <= formBox.x + 1, "the image is beside the values");
  await page.screenshot({ path: `${SHOTS}label-${name}-review-wide.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  step("the image stays beside the values on a wide screen, and in view on a phone");

  assert.equal((await foods()).length, expectedFoods, "only confirmed saves created foods");
  assert.equal(await diaryCount(), 0, "no diary entries were created");
  assert.deepEqual(entryWrites, [], "nothing tried to log a food");
  step(`${expectedFoods} confirmed foods, and 0 diary entries`);
}

/** A white photo with one EAN-13 barcode on it, as scripts/e2e-barcode.cjs draws them. Read in the browser, never uploaded for it. */
async function barcodePhoto(code) {
  const { writeBarcode, prepareZXingModule } = await import("zxing-wasm/writer");
  prepareZXingModule({ overrides: { wasmBinary: fs.readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")) }, fireImmediately: true });
  const out = await writeBarcode(code, { format: "EAN13", scale: 4 });
  assert.ok(out.image, `encoded ${code}`);
  const symbol = await sharp(Buffer.from(await out.image.arrayBuffer())).resize({ width: 420 }).png().toBuffer();
  const buffer = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#ffffff" } }).composite([{ input: symbol, gravity: "center" }]).png().toBuffer();
  return { name: `barcode-${code}.png`, mimeType: "image/png", buffer };
}

/**
 * CR-0023 (design v2, F2 to F6): a provider's record whose nutrition is wrong, corrected from a photo of its label and by
 * hand. The record is the stand-in's Open Food Facts product 8800000000138 ("Stub light ice cream vanilla": 85 g serving,
 * 105.882 kcal per 100 g). The stub reader answers every photo with its "good" label (30 g serving, 16 servings, 120 kcal,
 * 4 g protein, 20 g carbohydrate, 2.5 g fat, no fiber), whatever the photo shows.
 *  1. "Nutrition incorrect?" offers two EQUAL options; a generic USDA food has no photo option.
 *  2. A value typed in the manual form survives the switch to the photo, with the photo's reading offered beside it, and
 *     the switch back. The five field states are shown. The label is compared with the record on the label's own basis.
 *  3. "Save and log it" saves the food, then opens the amount step in the same meal with the servings chosen before. The
 *     person presses Add. Saving alone creates no diary entry.
 *  4. "Save to My Foods only" ends on the saved confirmation, with how each value was entered and a link back to the meal.
 *  5. A photo that can't be read: "Try another photo" and "Enter manually", which opens the manual form for the record.
 *     Cancel on the review goes back to the meal and keeps nothing.
 *  6. Addresses that name nothing: said so, with the way back. The plain scan page is as it was.
 */
async function correctionJourney({ name, page, files }) {
  const CODE = "8800000000138";
  const OTHER = "3017624010961"; // the stand-in's Nutella: another product's barcode
  const KEY = `OPEN_FOOD_FACTS:${CODE}`;
  const dialog = page.getByRole("dialog");
  const entryWrites = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/nutrition/entries")) entryWrites.push(request.url());
  });
  const foods = () => page.evaluate(() => fetch("/api/foods").then((r) => r.json()).then((b) => b.foods));
  const diary = () => page.evaluate(() => fetch("/api/nutrition/day").then((r) => r.json()).then((d) => d.meals.flatMap((m) => m.entries)));
  const corrections = async () => (await foods()).filter((f) => f.dataType === `Correction:OPEN_FOOD_FACTS:${CODE}`);
  const hydrated = () => page.waitForFunction(() => !(document.querySelector("main")?.innerText ?? "").includes("Loading…"));
  const input = (id) => page.getByTestId(`input-${id}`);
  const originText = (id) => page.getByTestId(`origin-${id}`).innerText();
  const state = async (id) => [await input(id).inputValue(), await originText(id)];
  const mark = (id) => dialog.getByTestId(`custom-origin-${id}`).innerText();
  const record = () => page.getByTestId("food-result").filter({ hasText: "Stub light ice cream vanilla" }).filter({ hasText: "Open Food Facts" }).filter({ hasNotText: "My corrected version" }).first();
  const openFood = async (query, row) => {
    await page.goto(`${BASE}/nutrition/add?meal=LUNCH`);
    await hydrated();
    await page.getByLabel("Search foods").fill(query);
    await row().click();
    await dialog.waitFor();
  };
  /** From the scan page's file picker to the review, or to the failure. The stub answers; the photo's content is only looked at for a barcode, in the browser. */
  const readLabel = async (file, { fails = false } = {}) => {
    await page.locator("#label-photo").setInputFiles(file);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByTestId("prepared-image").waitFor();
    await page.getByRole("button", { name: "Use this" }).click();
    if (!fails) await page.getByTestId("scan-result").waitFor();
  };
  const identity = async () => {
    await page.waitForFunction(() => { const s = document.querySelector("[data-testid=identity-result]")?.getAttribute("data-identity"); return s && s !== "checking"; }, null, { timeout: 30_000 });
    return [await page.getByTestId("identity-result").getAttribute("data-identity"), await page.getByTestId("identity-result").innerText()];
  };
  const photos = { same: await barcodePhoto(CODE), other: await barcodePhoto(OTHER) };
  await stub.scenario("good");

  // 1. Two equal options for a packaged record, where a reader is set up. The photo link carries the record, day, meal and servings.
  await openFood("Stub light ice cream", record);
  await dialog.getByTestId("portion-quantity").fill("2");
  await dialog.getByTestId("food-incorrect").click();
  const photoOption = dialog.getByTestId("food-correct-photo");
  const manualOption = dialog.getByTestId("food-create-corrected");
  assert.deepEqual([await photoOption.innerText(), await manualOption.innerText()], ["Photograph nutrition label", "Enter manually"]);
  assert.equal(await photoOption.getAttribute("class"), await manualOption.getAttribute("class"), "the same class of button: neither option is the default");
  const [photoBox, manualBox] = [await photoOption.boundingBox(), await manualOption.boundingBox()];
  assert.ok(Math.abs(photoBox.width - manualBox.width) < 1 && Math.abs(photoBox.height - manualBox.height) < 1, `equal in size: ${JSON.stringify([photoBox, manualBox])}`);
  assert.equal(await dialog.getByTestId("food-correct-photo-note").innerText(), "Reads what it can from the label; you fill in and check the rest.");
  const noteBox = await dialog.getByTestId("food-correct-photo-note").boundingBox();
  assert.ok(noteBox.y >= photoBox.y + photoBox.height && noteBox.y < manualBox.y, "what the photo option does is said directly under it, not under manual entry");
  assert.equal(await dialog.getByTestId("food-report").count(), 1, "Report stays where it was offered");
  const link = async () => new URL(await photoOption.getAttribute("href"), BASE);
  assert.equal((await link()).pathname, "/nutrition/scan");
  const first = await link();
  assert.deepEqual(["correct", "meal", "qty"].map((k) => first.searchParams.get(k)), [KEY, "LUNCH", "2"]);
  const date = first.searchParams.get("date");
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  // Grams aren't a number of servings of the corrected food, so an amount in grams isn't carried.
  await dialog.getByTestId("portion-unit").selectOption("__raw");
  assert.equal(await dialog.getByTestId("portion-quantity").inputValue(), "170");
  assert.equal((await link()).searchParams.get("qty"), null, "170 g isn't carried as 170 servings");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  // A generic USDA food has no package: no photo option, and its own wording, as before.
  await openFood("Yogurt Greek whole", () => page.getByTestId("food-result").filter({ hasText: "Yogurt, Greek, plain, whole milk" }).first());
  await dialog.getByTestId("food-incorrect").click();
  assert.equal(await dialog.getByTestId("food-correct-photo").count(), 0, "no photo option for a food with no package");
  assert.equal(await dialog.getByTestId("food-create-corrected").innerText(), "Make my own version");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  step("\"Nutrition incorrect?\": two equal options for a packaged record, carrying the record, day, meal and servings (grams aren't carried); none for a generic USDA food");

  // 2. Typed by hand first, then the photo: the typed value is never overwritten.
  await openFood("Stub light ice cream", record);
  await dialog.getByTestId("portion-quantity").fill("2");
  await dialog.getByTestId("food-incorrect").click();
  await manualOption.click();
  await page.getByRole("dialog", { name: "Your corrected version" }).waitFor();
  assert.equal(await mark("kcal"), "From the record, unchanged", "a prefilled value doesn't pass as the person's");
  assert.equal(await mark("fiber"), "Empty", "a value the record lacks is empty, with no origin claimed");
  assert.equal(await dialog.getByTestId("custom-save-log").isDisabled(), true, "a correction isn't saved before the person says they checked it");
  assert.equal(await dialog.getByTestId("custom-cant-verify").innerText(), "The app can't verify a label. A photo shows what was printed on one package; it doesn't prove the values are right.");
  await dialog.getByTestId("custom-kcal").fill("118");
  assert.deepEqual([await mark("kcal"), await mark("protein")], ["Entered manually", "From the record, unchanged"]);
  await dialog.getByTestId("custom-photo-instead").click();
  await page.waitForURL(/\/nutrition\/scan\?/);
  await page.getByTestId("correction-product").waitFor();
  assert.deepEqual(["correct", "date", "meal", "qty"].map((k) => new URL(page.url()).searchParams.get(k)), [KEY, date, "LUNCH", "2"]);
  assert.equal(await page.getByTestId("page-title").innerText(), "Correct this product from its label");
  assert.match(await page.getByTestId("correction-product").innerText(), /Stub light ice cream vanilla[\s\S]*Example[\s\S]*Open Food Facts · 8800000000138/);
  assert.equal(await page.locator("#label-photo").getAttribute("accept"), "image/jpeg,image/png,image/webp", "a correction is made from a photo only");
  assert.match(await page.getByTestId("correction-processing-note").innerText(), /sends this image to our AI provider/, "where the photo is read comes from the reader's own wording");
  await page.locator("#label-photo").setInputFiles({ name: "label.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
  await page.getByText("A PDF can't be used to correct a product.").waitFor();
  await readLabel(files.smallUpright);
  assert.match((await identity()).join(" "), /^none .*no barcode in this photo, so the app can't tell it's the same product/);
  assert.deepEqual(await state("name"), ["Stub light ice cream vanilla", "From the record"], "the name is the record's, never 'recognized'");
  assert.deepEqual(await state("brand"), ["Example", "From the record"]);
  assert.deepEqual(await state("kcal"), ["118", "Entered manually"], "the typed value is still there");
  assert.match(await page.getByTestId("offered-kcal").innerText(), /The photo reads 120 kcal\. Your value is kept\./);
  assert.deepEqual(await state("protein"), ["4", "Recognized from image"]);
  assert.deepEqual(await state("fiber"), ["", "Not available"], "nothing read stays empty, never 0");
  assert.deepEqual([await input("serving-amount").inputValue(), await input("serving-unit").inputValue(), await originText("serving")], ["30", "G", "Recognized from image"]);
  assert.deepEqual(await state("servings-per-container"), ["16", "Recognized from image"]);
  await input("protein").fill("4.5");
  assert.equal(await originText("protein"), "Recognized, then edited");
  assert.match(await page.getByTestId("recognized-protein").innerText(), /The photo read 4 g\./, "the recognized value stays in view");
  // Compared on the label's own basis: the record's per-100 g values for the label's 30 g serving. Nothing of the record is in the label's column.
  assert.match(await page.getByTestId("comparison-basis").innerText(), /compared with the record, for 30 g/);
  assert.deepEqual([await page.getByTestId("compare-kcal").getAttribute("data-state"), await page.getByTestId("compare-record-kcal").innerText(), await page.getByTestId("compare-difference-kcal").innerText()], ["differs", "32 kcal", "+86 kcal"]);
  assert.deepEqual([await page.getByTestId("compare-record-servingSize").innerText(), await page.getByTestId("compare-difference-servingSize").innerText()], ["85 g", "−55 g"]);
  assert.deepEqual([await page.getByTestId("compare-fiber").getAttribute("data-state"), await page.getByTestId("compare-servingsPerContainer").getAttribute("data-state")], ["both_missing", "label_only"]);
  assert.deepEqual(await Promise.all(["kcal", "protein", "carbs", "fat", "fiber"].map((k) => input(k).inputValue())), ["118", "4.5", "20", "2.5", ""], "only what was read or typed: none of the record's 31.8, 2.1, 6.7 or 0.9");
  assert.match(await page.getByTestId("comparison-container").innerText(), /Whole container \(16 servings = 480 g\), worked out from your label[\s\S]*1,888 kcal[\s\S]*The record states no container of its own\./);
  // Grams are never converted to millilitres: no record number, no difference, and the reason in words.
  await input("serving-unit").selectOption("ML");
  assert.match(await page.getByTestId("comparison-not-comparable").innerText(), /serving is in ml, but the record is measured in g\. Grams and millilitres aren't converted/);
  assert.deepEqual([await page.getByTestId("compare-kcal").getAttribute("data-state"), await page.getByTestId("compare-record-kcal").innerText(), await page.getByTestId("compare-difference-kcal").innerText()], ["not_comparable", "—", "Can't be compared"]);
  await input("serving-unit").selectOption("G");
  assert.equal(await page.getByTestId("unsupported-nutrients").innerText(), "This app stores calories, protein, carbs, fat and fiber. Other lines on your label (sodium, saturated fat, sugars…) aren't stored yet.");
  assert.equal(await page.getByTestId("cant-verify").innerText(), "The app can't verify a label. A photo shows what was printed on one package; it doesn't prove the values are right.");
  assert.doesNotMatch(await page.locator("main").innerText(), /\bverified\b/i, "nothing says \"verified\" (the reader's own notice says \"Unverified\")");
  assert.deepEqual([await page.getByTestId("save-food-log").innerText(), await page.getByTestId("save-food").innerText()], ["Save and log it", "Save to My Foods only"]);
  assert.deepEqual([await page.getByTestId("save-food-log").isDisabled(), await page.getByTestId("save-food").isDisabled()], [true, true], "neither save works before the tick");
  await page.screenshot({ path: `${SHOTS}cr23-${name}-correction-review.png`, fullPage: true });
  // And back to the manual form: everything typed, read and edited is there, each with its origin.
  await page.getByTestId("correction-enter-manually").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  await page.getByRole("dialog", { name: "Your corrected version" }).waitFor();
  assert.deepEqual(await Promise.all(["kcal", "protein", "carbs", "fat", "fiber", "per-container"].map((k) => dialog.getByTestId(`custom-${k}`).inputValue())), ["118", "4.5", "20", "2.5", "", "16"]);
  assert.deepEqual([await mark("kcal"), await mark("protein"), await mark("carbs"), await mark("fiber"), await mark("servingAmount")], ["Entered manually", "Recognized, then edited", "Recognized from image", "Empty", "Recognized from image"]);
  assert.equal(await dialog.getByLabel("Size (g)", { exact: true }).inputValue(), "30");
  assert.equal(new URL(page.url()).searchParams.get("correct"), null, "the one-time address is dropped, so a reload doesn't reopen the form");
  await page.screenshot({ path: `${SHOTS}cr23-${name}-correction-manual.png`, fullPage: true });
  assert.equal((await corrections()).length, 0, "nothing has been saved by switching");
  step("typed 118 kcal by hand, switched to the photo (118 kept as \"Entered manually\", \"the photo reads 120\" offered), saw recognized / edited / not available / from the record, compared on the label's 30 g, never g to ml, then back to the form with nothing lost");

  // 3. Save and log it: the food is saved, then the amount step opens in the same meal with the 2 servings. Add is the person's.
  await dialog.getByTestId("custom-photo-instead").click();
  await page.waitForURL(/\/nutrition\/scan\?/);
  await readLabel(photos.same);
  assert.match((await identity()).join(" "), /^same .*same barcode as the product you scanned \(8800000000138\)/);
  assert.deepEqual(await state("kcal"), ["118", "Entered manually"]);
  assert.deepEqual(await state("protein"), ["4.5", "Recognized, then edited"], "an edit survives another photo");
  assert.match(await page.getByTestId("preview-barcode").innerText(), /Saved with barcode 8800000000138, as your corrected version of Open Food Facts 8800000000138/);
  assert.match(await page.getByTestId("preview-container").innerText(), /1 container \(16 servings = 480 g\)/);
  const diaryBefore = (await diary()).length;
  await page.getByTestId("confirm-values").check();
  if (await page.getByTestId("confirm-warnings").count()) await page.getByTestId("confirm-warnings").check();
  assert.equal(await page.getByTestId("confirm-identity").count(), 0, "the same barcode needs no extra tick");
  await page.getByTestId("save-food-log").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  const sheet = page.getByRole("dialog", { name: "Stub light ice cream vanilla" });
  await sheet.waitFor();
  assert.equal(await sheet.getByTestId("portion-quantity").inputValue(), "2", "the servings chosen before the correction are carried");
  assert.match(await sheet.getByTestId("food-provenance").innerText(), /Your version of the Open Food Facts record 8800000000138[\s\S]*No one has independently checked them[\s\S]*How each value was entered isn't recorded\./);
  assert.equal((await diary()).length, diaryBefore, "saving alone never creates a diary entry");
  assert.deepEqual(entryWrites, [], "and never tries to");
  let mine = await corrections();
  assert.equal(mine.length, 1);
  assert.deepEqual([mine[0].source, mine[0].dataType, mine[0].barcode, mine[0].origin], ["CUSTOM", `Correction:OPEN_FOOD_FACTS:${CODE}`, CODE, null], "dataType is exactly today's form: no provenance is stored anywhere");
  assert.deepEqual(mine[0].servings.map((s) => s.label), ["1 serving (30 g)", "1 container (480 g)", "100 g"]);
  assert.deepEqual(mine[0].per100, { kcal: 393.333, protein: 15, carbs: 66.667, fat: 8.333, fiber: null }, "missing fiber stays null");
  assert.deepEqual(Object.keys(mine[0]).filter((k) => /proven|evidence|valueOrigin|photo|recogni/i.test(k)), []);
  await sheet.getByRole("button", { name: /^Add to Lunch/ }).click();
  await page.getByText(/^Added 1 item/).waitFor();
  const logged = (await diary()).filter((e) => e.foodId === mine[0].id);
  assert.deepEqual(logged.map((e) => [e.mealType, e.date, e.quantity, e.nutrients.kcal]), [["LUNCH", date, 2, 236]], "2 × 118 kcal, in the meal and day it was headed for");
  assert.equal((await diary()).length, diaryBefore + 1);
  step("\"Save and log it\": one corrected food (the record's barcode, the container serving, fiber null), then the amount step with 2 servings; no diary entry until Add; 236 kcal logged to Lunch");

  // 4. Save to My Foods only: the saved confirmation, with how each value was entered, and the way back to the meal.
  await page.goto(`${BASE}/nutrition/scan?${new URLSearchParams({ correct: KEY, date, meal: "DINNER" })}`);
  await page.getByTestId("correction-product").waitFor();
  await readLabel(photos.other);
  assert.match((await identity()).join(" "), /^different .*a different barcode: 3017624010961\./);
  assert.deepEqual(await state("kcal"), ["120", "Recognized from image"], "the earlier draft was cleared by the save");
  assert.equal(await page.getByTestId("offered-kcal").count(), 0);
  await input("name").fill("Stub light ice cream (my tub)");
  assert.equal(await originText("name"), "Entered manually");
  await page.getByTestId("confirm-values").check();
  assert.equal(await page.getByTestId("save-food").isDisabled(), true, "another product's barcode in the photo needs the person's own say-so");
  await page.getByTestId("confirm-identity").check();
  await page.getByTestId("save-food").click();
  await page.getByTestId("saved-food").waitFor();
  const savedText = await page.getByTestId("saved-food").innerText();
  assert.match(savedText, /hasn't been added to your diary/);
  assert.doesNotMatch(savedText, /\bverified\b/i);
  const savedOrigin = (k) => page.getByTestId(`saved-origin-${k}`).innerText();
  assert.deepEqual([await savedOrigin("name"), await savedOrigin("brand"), await savedOrigin("serving"), await savedOrigin("kcal"), await savedOrigin("fiber")], ["Entered manually", "From the record", "Recognized from image", "Recognized from image", "Not available"]);
  assert.match(await page.getByTestId("saved-origins-note").innerText(), /Shown now only\. How each value was entered isn't recorded\./);
  const back = new URL(await page.getByTestId("saved-back-to-meal").getAttribute("href"), BASE);
  assert.deepEqual([back.pathname, back.searchParams.get("meal"), back.searchParams.get("date")], ["/nutrition/add", "DINNER", date]);
  assert.equal(await page.getByTestId("saved-back-to-meal").innerText(), "Back to Dinner");
  mine = await corrections();
  assert.deepEqual(mine.map((f) => f.name).sort(), ["Stub light ice cream (my tub)", "Stub light ice cream vanilla"]);
  assert.equal((await diary()).length, diaryBefore + 1, "nothing more was logged");
  assert.equal(entryWrites.length, 1, "the only entry write was the person's own Add");
  await page.screenshot({ path: `${SHOTS}cr23-${name}-correction-saved.png`, fullPage: true });
  await page.getByTestId("saved-back-to-meal").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  step("\"Save to My Foods only\": a different barcode in the photo needs its own tick; the saved confirmation shows each value's origin and a link back to Dinner; no diary entry");

  // 5. A photo that can't be read: the message, "Try another photo", and "Enter manually" for the same record.
  await stub.scenario("invalid");
  await page.goto(`${BASE}/nutrition/scan?${new URLSearchParams({ correct: KEY, date, meal: "LUNCH" })}`);
  await page.getByTestId("correction-product").waitFor();
  await readLabel(files.smallUpright, { fails: true });
  await page.getByText(/couldn't be read reliably/).waitFor();
  await page.getByTestId("correction-unreadable").waitFor();
  assert.deepEqual([await page.getByTestId("correction-try-another").innerText(), await page.getByTestId("correction-unreadable-manual").innerText()], ["Try another photo", "Enter manually"]);
  assert.match(await page.getByTestId("correction-unreadable").innerText(), /^This photo couldn't be read\.[\s\S]*Nothing has been saved\./);
  assert.equal(await page.getByRole("button", { name: "Use this" }).isEnabled(), true, "the same photo can be tried again too");
  await page.getByTestId("correction-try-another").click();
  await page.locator("#label-photo").waitFor();
  assert.equal(await page.getByTestId("correction-unreadable").count(), 0);
  await readLabel(files.smallUpright, { fails: true });
  await page.getByTestId("correction-unreadable-manual").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  await page.getByRole("dialog", { name: "Your corrected version" }).waitFor();
  assert.match(await dialog.getByTestId("food-create-prefill").innerText(), new RegExp(`Open Food Facts · ${CODE}`));
  assert.equal(await mark("kcal"), "From the record, unchanged", "nothing was read, so the form shows the record's values, marked as the record's");
  await page.keyboard.press("Escape"); // cancelling clears the correction's draft
  await dialog.waitFor({ state: "hidden" });
  await stub.scenario("good");
  step("an unreadable photo: its message, \"Try another photo\" and \"Enter manually\", which opens the manual form for the same record");

  // 5b. Cancel on the review: back to the meal, nothing saved, and nothing of the correction kept for next time.
  await page.goto(`${BASE}/nutrition/scan?${new URLSearchParams({ correct: KEY, date, meal: "LUNCH" })}`);
  await page.getByTestId("correction-product").waitFor();
  await readLabel(files.smallUpright);
  await input("kcal").fill("121");
  assert.equal(await originText("kcal"), "Recognized, then edited");
  await page.getByTestId("correction-cancel").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  assert.equal(new URL(page.url()).searchParams.get("meal"), "LUNCH");
  await page.goto(`${BASE}/nutrition/scan?${new URLSearchParams({ correct: KEY, date, meal: "LUNCH" })}`);
  await page.getByTestId("correction-product").waitFor();
  await readLabel(files.smallUpright);
  assert.deepEqual(await state("kcal"), ["120", "Recognized from image"], "the cancelled 121 wasn't kept");
  assert.equal((await corrections()).length, 2, "cancelling saved nothing");
  await page.getByTestId("correction-cancel").click();
  await page.waitForURL(/\/nutrition\/add\?/);
  step("Cancel on the review goes back to the meal, saves nothing, and clears what was typed");

  // 6. Addresses that name nothing, and the plain scan page.
  for (const correct of ["OPEN_FOOD_FACTS:0000000000000", "USDA:900102", "CUSTOM:1", "<script>alert(1)</script>"]) {
    await page.goto(`${BASE}/nutrition/scan?${new URLSearchParams({ correct })}`);
    await page.getByTestId("correction-not-found").waitFor();
    assert.equal(await page.locator("#label-photo").count(), 0, `${correct}: no photo is asked for`);
    assert.equal(new URL(await page.getByTestId("correction-back-to-add").getAttribute("href"), BASE).pathname, "/nutrition/add");
  }
  await page.goto(`${BASE}/nutrition/add?open=not-a-food`);
  await page.getByText("That food couldn't be opened.").waitFor();
  assert.equal(await dialog.count(), 0);
  await page.goto(`${BASE}/nutrition/add?correct=OPEN_FOOD_FACTS:0000000000000`);
  await page.getByText("That product's record couldn't be found to correct.").waitFor();
  assert.equal(await dialog.count(), 0);
  await page.goto(`${BASE}/nutrition/scan`);
  assert.equal(await page.getByTestId("page-title").innerText(), "Scan a label");
  assert.equal(await page.locator("#label-photo").getAttribute("accept"), "image/jpeg,image/png,image/webp,application/pdf");
  assert.equal(await page.getByTestId("correction-product").count(), 0);
  assert.equal((await corrections()).length, 2, "two corrections were saved in all, both by a Save the person pressed");
  step("a record that isn't there (or isn't a packaged product) and a food that can't be opened are said plainly, with the way back; the plain scan page is unchanged");
}

(async () => {
  await target.verifyServer();
  if (process.env.EXPECT_UNCONFIGURED) return unconfigured();
  if (process.env.EXPECT_LOCAL) return local();
  assert.ok(STUB, "LABEL_STUB_URL is required");
  // Never run against the real provider: the stub must be the thing answering.
  assert.equal((await fetch(`${STUB}/__health`).then((r) => r.json())).ok, true);

  const anon = await fetch(`${BASE}/api/nutrition/label-scans`, { method: "POST", headers: { Origin: BASE, "Content-Type": "image/jpeg" }, body: Buffer.from("x") });
  assert.equal(anon.status, 401);
  const crossOrigin = await fetch(`${BASE}/api/nutrition/label-scans`, { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "image/jpeg" }, body: Buffer.from("x") });
  assert.equal(crossOrigin.status, 403);
  await stub.reset();
  assert.equal((await stub.requests()).length, 0);
  step("no session: 401. Cross-origin: 403");

  const jpeg = (name, buffer) => ({ name, mimeType: "image/jpeg", buffer });
  const files = {
    smallRotated: jpeg("small.jpg", await quadrants(1200, 900).jpeg({ quality: 92 }).withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "GPS-SECRET" } } }).toBuffer()),
    smallUpright: jpeg("upright.jpg", await quadrants(1200, 900).jpeg({ quality: 92 }).toBuffer()),
    large: jpeg("large.jpg", await quadrants(8000, 6000).jpeg({ quality: 80 }).withMetadata({ orientation: 6 }).toBuffer()),
    png: { name: "a.png", mimeType: "image/png", buffer: await quadrants(800, 600).png().toBuffer() },
    webp: { name: "a.webp", mimeType: "image/webp", buffer: await quadrants(800, 600).webp().toBuffer() },
    heic: { name: "photo.heic", mimeType: "image/heic", buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(64)]) },
    svg: { name: "a.svg", mimeType: "image/svg+xml", buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500"/></svg>`) },
    gif: { name: "a.gif", mimeType: "image/gif", buffer: await quadrants(300, 300).gif().toBuffer() },
    notImage: { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image at all") },
  };
  for (const name of BROWSERS) await runBrowser(name, files);
  console.log("ALL LABEL SCAN CHECKS PASSED");
})().catch(async (e) => {
  console.error(e);
  if (current) {
    const trace = `${SHOTS}label-${current.name}-failure-trace.zip`;
    await current.ctx.tracing.stop({ path: trace }).then(() => console.error(`Trace of the failed run: ${trace}`), () => {});
    console.error(`Browser console errors and warnings: ${current.consoleLines.length ? current.consoleLines.slice(-20).join(" | ") : "none"}`);
  }
  process.exit(1);
});
