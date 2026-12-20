// End-to-end smoke test of the Phase 1 flow (register → plan → schedule → log two workouts → progress).
// Usage: BASE_URL=http://localhost:3000 DATABASE_URL=<local test database> node scripts/e2e-smoke.cjs   (requires playwright)
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const SHOTS = (process.env.SHOTS_DIR || require('os').tmpdir()) + '/';
const { completeOnboarding } = require('./lib/e2e-onboarding.cjs');
const { signUpInBrowser } = require('./lib/signup.cjs');
const target = require('./lib/test-target-guard.cjs').requireSafeTarget();
const BASE = target.baseUrl;
let describeFailure = async () => {};
(async () => {
  await target.verifyServer();
  const browser = await chromium.launch(target.launchOptions('chromium'));
  const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', timezoneId: 'America/New_York' }));
  await require("./lib/logger-view.cjs").preferFullWorkout(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => m.type() === 'error' && errors.push('console: ' + m.text()));
  // T-27: reported on a failure, as a wait that runs out says nothing about what was on the screen. Paths only, so no token.
  const recent = [];
  const note = (line) => { recent.push(line); if (recent.length > 20) recent.shift(); };
  page.on('response', (r) => { const u = new URL(r.url()); if (!u.pathname.startsWith('/_next/static')) note(`${r.status()} ${r.request().method()} ${u.pathname}${u.searchParams.has('_rsc') ? ' [rsc]' : ''}`); });
  page.on('requestfailed', (r) => note(`failed ${new URL(r.url()).pathname} ${r.failure()?.errorText ?? ''}`));
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) note(`at ${new URL(f.url()).pathname}`); });
  describeFailure = async () => {
    console.error('WHEN IT FAILED: at', new URL(page.url()).pathname, '| headings:', JSON.stringify(await page.getByRole('heading').allInnerTexts().catch(() => [])));
    console.error('WHEN IT FAILED: browser errors:', JSON.stringify(errors), '| last activity:', JSON.stringify(recent));
    await page.screenshot({ path: SHOTS + 'failure.png', fullPage: true }).catch(() => {});
  };
  page.on('dialog', d => d.accept());
  const email = `e2e${Date.now()}@test.dev`;

  await page.goto(BASE + '/dashboard');
  console.log('unauth redirect ->', page.url());
  assert.match(page.url(), /\/login$/, 'unauthenticated users are redirected to login');
  await signUpInBrowser(page, BASE, email, 'correct horse battery');
  await completeOnboarding(page, { units: 'IMPERIAL', name: 'Alex Rivera', birthDate: '1994-05-12', beforeSubmit: () => page.screenshot({ path: SHOTS + '01-onboarding.png', fullPage: true }) });
  await page.screenshot({ path: SHOTS + '02-dashboard-empty.png' });

  // Create plan
  await page.goto(BASE + '/workouts/plans/new');
  await page.getByLabel('Plan name').fill('Upper Body');
  for (const ex of ['Dumbbell Incline Press', 'Lat Pulldown', 'Pull-Up']) {
    await page.getByRole('button', { name: 'Add exercise' }).click();
    await page.getByPlaceholder('Search exercises').fill(ex);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + ex) }).first().click();
  }
  const wt = page.getByLabel('Wt (lb)');
  await wt.first().fill('50');
  await page.screenshot({ path: SHOTS + '03-plan-editor.png', fullPage: true });
  await page.getByRole('button', { name: 'Save plan' }).click();
  await page.waitForURL('**/workouts');

  // Schedule: put Upper Body on every day so "today" has it
  await page.goto(BASE + '/workouts/schedule');
  // UI-03: adding opens a chooser with nothing selected; the plan is chosen on purpose, then confirmed.
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
    await page.getByRole('button', { name: `Add a workout to ${day}` }).click();
    const chooser = page.getByTestId('schedule-chooser');
    if (await chooser.getByRole('button', { name: 'Choose' }).isEnabled()) throw new Error('a workout was preselected');
    await chooser.getByRole('radio', { name: /Upper Body/ }).check();
    await chooser.getByRole('button', { name: 'Choose' }).click();
  }
  // remove Sat & Sun to have 5 planned
  await page.getByRole('button', { name: 'Remove Upper Body from Saturday' }).click();
  await page.getByRole('button', { name: 'Remove Upper Body from Sunday' }).click();
  await page.getByRole('button', { name: 'Save schedule' }).click();
  await page.waitForURL('**/workouts');
  await page.screenshot({ path: SHOTS + '04-workouts.png', fullPage: true });

  async function doWorkout(sets) {
    // sets: { [exerciseName]: [[w,r],...] }
    for (const [name, list] of Object.entries(sets)) {
      await require('./lib/logger-view.cjs').openExercise(page, name);
      const card = require('./lib/logger-view.cjs').exerciseCard(page, name);
      for (const [w, r] of list) {
        await card.getByLabel('Weight', { exact: true }).fill(String(w));
        await card.getByLabel('Reps', { exact: true }).fill(String(r));
        await card.getByRole('button', { name: 'Log set' }).click();
        await page.waitForTimeout(150);
      }
    }
  }

  // Workout 1 (start from plan)
  await page.getByRole('button', { name: 'Start' }).first().click();
  await page.getByTestId('gym-none').click(); // CR-0035: no gym yet, so it asks where; not at a gym
  await page.waitForURL('**/workouts/session/**');
  await doWorkout({ 'Dumbbell Incline Press': [[50, 10], [50, 10], [50, 9]], 'Lat Pulldown': [[120, 10], [120, 9]], 'Pull-Up': [[0, 8], [0, 7]] });
  await page.screenshot({ path: SHOTS + '05-logger-first.png', fullPage: true });
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForURL('**/workouts/history/**');
  const firstUrl = page.url();

  // Backdate workout 1 via API is not possible; repeat immediately instead.
  await page.getByRole('button', { name: 'Repeat this workout' }).click();
  await page.getByTestId('gym-none').click(); // CR-0035: no gym yet, so it asks where; not at a gym
  await page.waitForURL('**/workouts/session/**');
  await page.screenshot({ path: SHOTS + '06-logger-prev.png', fullPage: true });
  await doWorkout({ 'Dumbbell Incline Press': [[50, 12], [50, 10], [50, 9]], 'Lat Pulldown': [[130, 8], [130, 8]], 'Pull-Up': [[0, 7], [0, 6]] });
  await page.screenshot({ path: SHOTS + '07-logger-compare.png', fullPage: true });
  const badges = await page.locator('span.rounded-full').allInnerTexts();
  const live = badges.filter(b => /Improved|Down|Matched|Mixed|Baseline/.test(b)).map(b => b.replace(/\W+/g, ' ').trim());
  console.log('live badges:', live);
  assert.deepEqual(live, ['Improved', 'Improved', 'Down'], 'overload status: reps up, weight up, reps down');
  // UX-01 E: a note for one exercise, and notes for the whole workout, kept apart.
  await require('./lib/logger-view.cjs').openExercise(page, 'Dumbbell Incline Press');
  const incline = require('./lib/logger-view.cjs').exerciseCard(page, 'Dumbbell Incline Press');
  await incline.getByRole('button', { name: 'Add a note' }).click();
  await incline.getByLabel('Exercise note').fill('Last set was hard, elbows tucked');
  assert.deepEqual(await incline.getByLabel('Exercise note').evaluate((el) => el.getAttribute('aria-describedby').split(/\s+/).filter((id) => !document.getElementById(id))), [], 'the note box names only help that exists');
  await incline.getByRole('button', { name: 'Done' }).click();
  await incline.getByRole('button', { name: 'Edit exercise note for Dumbbell Incline Press' }).waitFor();
  await page.getByLabel('Workout notes').fill('Felt strong, gym was busy');
  await page.getByLabel('Workout notes').blur();
  await page.getByTestId('workout-notes').getByText('Saved').waitFor();
  // A note whose save is slow, with Finish pressed straight after: Finish waits for it, so it isn't lost.
  await require('./lib/logger-view.cjs').openExercise(page, 'Lat Pulldown');
  const lat = require('./lib/logger-view.cjs').exerciseCard(page, 'Lat Pulldown');
  let releaseNote = () => {};
  const noteGate = new Promise((r) => { releaseNote = r; });
  const slowNote = async (route) => {
    if (route.request().method() === 'PATCH' && /"notes"/.test(route.request().postData() || '')) await noteGate;
    await route.continue();
  };
  await page.route('**/api/sessions/*/exercises/*', slowNote);
  await lat.getByRole('button', { name: 'Add a note' }).click();
  await lat.getByLabel('Exercise note').fill('Grip slipped on the last set');
  await page.getByRole('button', { name: 'Finish' }).click(); // leaving the box starts the slow save
  await page.waitForTimeout(600);
  assert.match(page.url(), /\/workouts\/session\//, 'Finish waits while a note is still saving');
  releaseNote();
  await page.waitForURL('**/workouts/history/**?done=1');
  await page.unroute('**/api/sessions/*/exercises/*', slowNote);
  await page.screenshot({ path: SHOTS + '08-summary.png', fullPage: true });
  const exerciseNotes = await page.getByTestId('history-exercise-note').allInnerTexts();
  assert.equal(exerciseNotes.length, 2, 'only the exercises with notes show one');
  assert.match(exerciseNotes.join('\n'), /Exercise note\s+Last set was hard, elbows tucked/i);
  assert.match(exerciseNotes.join('\n'), /Exercise note\s+Grip slipped on the last set/i, 'the slow note was saved before the finish');
  assert.match(await page.getByTestId('history-workout-notes').innerText(), /Workout notes\s+Felt strong, gym was busy/i);
  assert.equal(await page.getByLabel('Workout notes').count(), 0, 'a finished workout shows its notes read-only');
  const summary = await page.locator('main').innerText();
  console.log('summary text:', summary.slice(0, 600).replace(/\n+/g, ' | '));
  // CR-0028: incline 50 lb x 12 beats 10 reps and the volume (2 PRs; at 12 reps no estimated 1RM, which counts 1-10 reps
  // only); Lat Pulldown 130 x 8 is a heavier weight and a higher estimated 1RM (2 PRs); the pull-ups beat nothing.
  assert.match(summary, /You set 4 personal records/);
  assert.match(summary, /More reps at the same weight/);
  assert.match(summary, /Weight increased/);
  assert.match(summary, /Fewer reps at the same weight/);

  await page.goto(BASE + '/progress?view=exercises'); // UI-02: the exercise cards are the Exercise progress view
  await page.screenshot({ path: SHOTS + '09-progress.png', fullPage: true });
  await page.getByText('Dumbbell Incline Press').click();
  await page.waitForURL('**/progress/**');
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + '10-exercise.png', fullPage: true });

  await page.goto(BASE + '/dashboard');
  await page.screenshot({ path: SHOTS + '11-dashboard.png', fullPage: true });
  await page.goto(BASE + '/workouts/history');
  await page.getByText('2 completed workouts').waitFor(); // from the retired demo-account-e2e
  await page.screenshot({ path: SHOTS + '12-history.png', fullPage: true });
  await page.goto(BASE + '/nutrition');
  await page.screenshot({ path: SHOTS + '13-nutrition.png', fullPage: true });

  // light mode
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(BASE + '/dashboard');
  await page.screenshot({ path: SHOTS + '14-dashboard-light.png', fullPage: true });

  // Security checks: cross-origin POST rejected, other-user access denied
  const csrf = await page.evaluate(async () => (await fetch('/api/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"x"}' })).status);
  console.log('same-origin POST start workout (expect 200):', csrf);
  assert.equal(csrf, 200);
  const ctx2 = await target.guardContext(await browser.newContext());
  const p2 = await ctx2.newPage();
  await signUpInBrowser(p2, BASE, 'other' + email, 'another long password');
  await completeOnboarding(p2, { name: 'Other' });
  const sid = firstUrl.split('/').pop();
  const st = await p2.evaluate(async (sid) => (await fetch('/api/sessions/' + sid)).status, sid);
  console.log('other user GET session (expect 404):', st);
  assert.equal(st, 404);
  const st2 = await p2.evaluate(async (sid) => (await fetch('/api/sessions/' + sid, { method: 'DELETE' })).status, sid);
  console.log('other user DELETE session (expect 404):', st2);
  assert.equal(st2, 404);
  console.log('errors:', errors);
  assert.deepEqual(errors, [], 'no browser errors');
  console.log('ALL PHASE 1 CHECKS PASSED');
  await browser.close();
})().catch(async e => { console.error(e); await describeFailure().catch(() => {}); process.exit(1); });
