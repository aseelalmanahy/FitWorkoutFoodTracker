// The body map in the exercise picker, used as a person does, for every suite that opens the picker.
const assert = require("node:assert/strict");
const results = (page, section) => (section ? page.getByTestId(`picker-section-${section}`) : page.getByTestId("picker-results")).getByTestId("picker-result").evaluateAll((els) => els.map((e) => e.querySelector("span span").textContent));

/**
 * The body map in the open picker: closed at first, its button in sight; all four views; a tap chooses; the list comes
 * back filtered; the picker's own choice still works. Returns the exercise picked.
 */
async function mapInPicker(page, where, { touch = true, views = false, started = false, side = "Back", muscle = "Lats", pick = "Lat Pulldown", shot } = {}) {
  const press = (l) => (touch ? l.tap() : l.click());
  const dialog = page.getByRole("dialog", { name: "Choose exercise" });
  await dialog.waitFor(); await page.getByTestId("picker-result").first().waitFor(); await page.waitForLoadState("networkidle");
  const toggle = dialog.getByTestId("body-map-toggle"), map = dialog.getByTestId("body-map");
  const inSight = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(), b = document.querySelector('[data-testid="picker-body"]').getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= 0 && r.right <= innerWidth + 0.5; });
  assert.equal(await toggle.count(), 1, `${where}: the body map is offered`);
  assert.ok(await inSight(toggle), `${where}: its button is in sight`); assert.ok((await toggle.boundingBox()).height >= 43.5);
  assert.match(await toggle.innerText(), /Body muscles/);
  // On top where it is, not under a sheet, a bar or the footer.
  assert.ok(await toggle.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), `${where}: nothing covers its button`);
  if (shot && !started) await shot("picker");
  if (!started) { assert.equal(await toggle.getAttribute("aria-expanded"), "false"); assert.equal(await map.count(), 0); await press(toggle); }
  await map.waitFor(); assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  if (page.viewportSize().height >= 800) assert.ok(await inSight(dialog.getByTestId("body-map-figure")), `${where}: the whole body is in sight at once`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('[data-testid="picker-body"]').scrollWidth <= document.querySelector('[data-testid="picker-body"]').clientWidth), `${where}: no sideways scrolling`);
  if (views) for (const sex of ["Male", "Female"]) for (const side of ["Front", "Back"]) {
    await press(map.getByRole("button", { name: sex, exact: true })); await press(map.getByRole("button", { name: side, exact: true }));
    await dialog.locator(`[data-figure="${sex.toLowerCase()}-${side.toLowerCase()}"]`).waitFor();
  } else await press(map.getByRole("button", { name: side, exact: true }));
  const figure = dialog.getByTestId("body-map-figure");
  // By hand: WebKit's scrollIntoView misplaces an SVG inside a fixed layer over a scrolled page. The app doesn't use it here.
  const center = () => figure.evaluate((e) => { const s = e.closest('[data-testid="picker-body"]'), r = e.getBoundingClientRect(), b = s.getBoundingClientRect(); s.scrollTop += (r.top + r.bottom - b.top - b.bottom) / 2; });
  // Every muscle in this view can be chosen by touch, or is offered by name.
  if (views && touch) for (const m of await figure.getByRole("radio").all()) {
    const name = await m.getAttribute("aria-label");
    await center();
    const b = await m.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    assert.ok((await m.getAttribute("aria-checked")) === "true" || (await dialog.getByTestId("body-map-near").getByRole("button", { name, exact: true }).count()), `${where}: ${name}`);
  }
  await center();
  const lats = figure.getByRole("radio", { name: muscle, exact: true }), box = await lats.boundingBox();
  await (touch ? page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2) : page.mouse.click(box.x + box.width / 2, box.y + box.height / 2));
  await figure.locator(`[role=radio][aria-label="${muscle}"][aria-checked=true]`).waitFor();
  if (shot) await shot("map");
  const see = dialog.getByTestId("body-map-jump"); assert.ok(await inSight(see), `${where}: the way to the exercises is in sight`);
  const said = await see.innerText(); await press(see); await map.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-count", `${where}: the focus isn't lost`);
  const primary = await results(page, "primary"); assert.ok(primary.includes(pick), `${where}: ${primary}`);
  if (shot) await shot("results");
  assert.equal(said, `See ${(await results(page)).length} exercises`);
  assert.ok(await inSight(page.getByTestId("picker-result").first()));
  await press(page.getByTestId("picker-result").filter({ has: page.getByText(pick, { exact: true }) }).first()); await dialog.waitFor({ state: "detached" });
}

module.exports = { mapInPicker };
