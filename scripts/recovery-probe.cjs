// Used by recovery-rehearsal.cjs, inside a rehearsal server. One request per run, against the public HTTPS address.
//   node recovery-probe.cjs <origin> login|session|names|workout|hammer [name or seconds]     (credentials in PROBE_*)
"use strict";
const [, , BASE, what, arg] = process.argv;
const { PROBE_EMAIL: email, PROBE_PASSWORD: password, PROBE_COOKIE: given } = process.env;
const call = (method, p, cookie, body) => fetch(BASE + p, { method, headers: { origin: BASE, cookie: cookie || "", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
const login = async () => { const r = await call("POST", "/api/auth/login", "", { email, password }); return { status: r.status, cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") }; };
(async () => {
  if (what === "login") return console.log(JSON.stringify(await login()));
  if (what === "session") return console.log((await call("GET", "/api/sessions", given)).status);
  const cookie = given || (await login()).cookie;
  if (what === "workout") {
    const s = await call("POST", "/api/sessions", cookie, { name: arg });
    const id = (await s.json()).session?.id;
    const bench = (await (await call("GET", "/api/exercises", cookie)).json()).exercises.find((e) => e.name === "Barbell Bench Press");
    const se = await (await call("POST", `/api/sessions/${id}/exercises`, cookie, { exerciseId: bench.id })).json();
    await call("POST", `/api/sessions/${id}/exercises/${se.sessionExercise.id}/sets`, cookie, { reps: 5, weightKg: 60 });
    return console.log(s.status, (await call("PATCH", `/api/sessions/${id}`, cookie, { finish: true })).status);
  }
  if (what === "names") { const r = await call("POST", "/api/account/export", cookie, { password }); return console.log(JSON.stringify(((await r.json()).workoutSessions ?? []).map((w) => w.name))); }
  if (what === "hammer") { // weigh-ins written as fast as they go, through a cutover: each answer is printed
    const end = Date.now() + Number(arg) * 1000; const seen = {};
    for (let i = 0; Date.now() < end; i++) {
      let s; try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 3000); const r = await fetch(`${BASE}/api/weight`, { method: "PUT", signal: c.signal, headers: { origin: BASE, cookie, "content-type": "application/json" }, body: JSON.stringify({ date: new Date(Date.now() - (i % 300) * 864e5).toISOString().slice(0, 10), weightKg: 60 + (i % 30) }) }); clearTimeout(t); s = r.status; } catch { s = "unreachable"; }
      seen[s] = (seen[s] || 0) + 1; await new Promise((r) => setTimeout(r, 50));
    }
    return console.log(JSON.stringify(seen));
  }
  process.exitCode = 4;
})().catch((e) => { console.log(`ERROR ${e.message}`); process.exitCode = 1; });
