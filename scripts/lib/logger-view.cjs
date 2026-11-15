// UI-10: the workout logger opens in "One exercise" view until a view is chosen. Suites written for the complete
// logger choose "Full workout", as a person would, before any page loads. It's only a stored preference: nothing else.
async function preferFullWorkout(context) {
  await context.addInitScript(() => { try { if (!localStorage.getItem("fit.loggerView")) localStorage.setItem("fit.loggerView", "full"); } catch { /* no storage */ } });
  return context;
}
// CR-0026: in "Full workout" each exercise is a row that folds out, one open at a time. A suite opens the row before it
// uses the exercise's card, as a person taps it. Nothing happens if it's already open, or isn't a row (One exercise view).
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function openExercise(page, name) {
  const row = page.getByTestId("exercise-row").filter({ has: page.locator("span.leading-snug", { hasText: new RegExp(`^${escape(name)}$`) }) }).first();
  if (!(await row.count())) return;
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await row.locator("xpath=following-sibling::div[1]").waitFor();
}
/** An exercise's card by its name: under its row in Full workout (the card has no heading there), or by its heading. */
function exerciseCard(page, name) {
  const named = new RegExp(`^${escape(name)}$`);
  return page.getByTestId("logger-exercise")
    .filter({ has: page.locator("[data-testid=exercise-row] span.leading-snug, [data-testid=exercise-card] h3", { hasText: named }) })
    .first().getByTestId("exercise-card");
}
module.exports = { preferFullWorkout, openExercise, exerciseCard };
