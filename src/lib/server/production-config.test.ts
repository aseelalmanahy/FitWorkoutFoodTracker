import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noticeGateOpen, isTailnetPreviewSignup, databaseIdentityProblems, isLocalReviewServer, isLocalTestServer, productionConfigProblems, registrationAllowed, registrationIsClosed, accountLinkOrigin, mailStubDir, reviewServerWarnings, REVIEW_MARKER } from "./production-config";
import { preflightProblems } from "./production-preflight";

// The real notice is a draft, which closes registration everywhere real. These tests choose its state.
const legal = vi.hoisted(() => ({ final: false, malformed: false }));
vi.mock("../legal/notice", async (original) => {
  const actual = await original<typeof import("../legal/notice")>();
  return {
    ...actual,
    noticeIsFinal: (n?: never) => legal.final || actual.noticeIsFinal(n),
    noticeIsMalformed: (n?: never) => legal.malformed || actual.noticeIsMalformed(n),
  };
});

// Fake values only. example.invalid is reserved and never resolves.
const SECRET = "fake-sentinel-password-5f3a9c1e";
const VALID = {
  NODE_ENV: "production",
  APP_ORIGIN: "https://app.example.invalid",
  DATABASE_URL: `postgresql://fit_app:${SECRET}@db.example.invalid:5432/fit_production?sslmode=require`,
  TRUST_PROXY_HOPS: "1",
};
const ids = (env: Record<string, string | undefined>) => productionConfigProblems(env).map((p) => p.id);
const fake = (over: Record<string, string | undefined>) => ({ ...VALID, ...over });
const url = (rest: string) => `postgresql://${rest}`;

describe("a valid production configuration", () => {
  it("has no problems", () => {
    expect(productionConfigProblems(VALID)).toEqual([]);
  });
  it("may set the optional settings it's meant to", () => {
    expect(ids(fake({ REGISTRATION_ALLOWLIST: "a@example.invalid, B@example.invalid", RELEASE_SCOPE: "workout-only" }))).toEqual([]);
  });
  it("treats an empty AI setting as unset", () => {
    expect(ids(fake({ ANTHROPIC_API_KEY: "", LABEL_EXTRACTION_MODEL: "" }))).toEqual([]);
  });
});

describe("each condition refuses alone", () => {
  it.each([
    ["app-origin", { APP_ORIGIN: undefined }, "missing"],
    ["app-origin", { APP_ORIGIN: "" }, "empty"],
    ["app-origin", { APP_ORIGIN: "http://app.example.invalid" }, "not HTTPS"],
    ["app-origin", { APP_ORIGIN: "not a url" }, "invalid"],
    ["app-origin", { APP_ORIGIN: "https://localhost" }, "this machine"],
    ["app-origin", { APP_ORIGIN: "https://app.example.invalid/path" }, "with a path"],
    ["app-origin", { APP_ORIGIN: "https://user:pw@app.example.invalid" }, "with credentials"],
    ["database-missing", { DATABASE_URL: undefined }, "missing"],
    ["database-invalid", { DATABASE_URL: "mysql://u:p@h/x" }, "not PostgreSQL"],
    ["database-test", { DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/fitdb_test?sslmode=require`) }, "test name"],
    ["database-test", { DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/MyTESTdb?sslmode=require`) }, "test in any case"],
    ["database-development", { DATABASE_URL: url(`fit_app:${SECRET}@localhost:5432/fitdb`) }, "development database"],
    ["database-password-missing", { DATABASE_URL: url("fit_app@db.example.invalid/fit_production?sslmode=require") }, "no password"],
    ["database-password-weak", { DATABASE_URL: url("fit_app:short@db.example.invalid/fit_production?sslmode=require") }, "too short"],
    ["database-password-weak", { DATABASE_URL: url("fit_app:password1234567890@db.example.invalid/fit_production?sslmode=require") }, "a common word"],
    ["database-password-weak", { DATABASE_URL: url("averyveryverylongname:averyveryverylongname@db.example.invalid/fit_production?sslmode=require") }, "same as the user"],
    ["database-tls", { DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/fit_production`) }, "no TLS"],
    ["database-tls", { DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/fit_production?sslmode=disable`) }, "TLS off"],
    ["database-tls", { DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/fit_production?sslmode=prefer`) }, "TLS optional"],
    ["db-identity", { EXPOSE_DB_IDENTITY: "1" }, "exposed"],
    ["ai-enabled", { ANTHROPIC_API_KEY: "fake" }, "key"],
    ["ai-enabled", { ANTHROPIC_BASE_URL: "http://x" }, "base URL"],
    ["ai-enabled", { LABEL_EXTRACTION_MODEL: "m" }, "label model"],
    ["ai-enabled", { MEAL_IDENTIFICATION_MODEL: "m" }, "meal model"],
    ["stub-provider", { FDC_BASE_URL: "http://127.0.0.1:1/fdc" }, "USDA stub"],
    ["stub-provider", { OFF_BASE_URL: "http://127.0.0.1:1/off" }, "OFF stub"],
    ["stub-provider", { LABEL_STUB_URL: "http://127.0.0.1:1" }, "label stub"],
    ["stub-provider", { MAIL_STUB_DIR: "/tmp/outbox" }, "mail stub"],
    ["test-setting", { FOOD_RATE_LIMIT_MULTIPLIER: "100" }, "rate multiplier"],
    ["test-setting", { SAFETY_DB_URL: "x" }, "safety"],
    ["test-server-flag", { FIT_LOCAL_TEST_SERVER: "1" }, "test flag on a real database"],
    ["test-registration-flag", { FIT_TEST_OPEN_REGISTRATION: "1" }, "open sign-up on a real database"],
    ["test-registration-flag", { FIT_TAILNET_PREVIEW_SIGNUP: "1" }, "the phone preview's sign-up flag on a real database"],
    ["proxy-hops", { TRUST_PROXY_HOPS: undefined }, "missing"],
    ["proxy-hops", { TRUST_PROXY_HOPS: "0" }, "zero"],
    ["proxy-hops", { TRUST_PROXY_HOPS: "many" }, "not a number"],
    ["allowlist-invalid", { REGISTRATION_ALLOWLIST: "*" }, "wildcard"],
    ["allowlist-invalid", { REGISTRATION_ALLOWLIST: "@example.invalid" }, "whole domain"],
    ["allowlist-invalid", { REGISTRATION_ALLOWLIST: "a@example.invalid, nope" }, "not an address"],
    ["nutrition-setting", { FDC_API_KEY: "a-real-looking-key" }, "USDA key"],
    ["nutrition-setting", { OFF_CONTACT: "x" }, "Open Food Facts contact"],
    ["nutrition-setting", { OFF_USER_AGENT: "x" }, "Open Food Facts agent"],
    ["nutrition-setting", { LABEL_OCR: "local" }, "label reader"],
    ["nutrition-setting", { MEAL_RECOGNITION: "local" }, "meal reader"],
    ["nutrition-setting", { FOOD_RESOLVER_V2: "1" }, "food resolver"],
    ["release-scope", { RELEASE_SCOPE: "full" }, "a wider release"],
    ["tls-disabled", { NODE_TLS_REJECT_UNAUTHORIZED: "0" }, "certificate checks off"],
    ["debugger", { NODE_OPTIONS: "--inspect=0.0.0.0:9229" }, "debugger"],
  ])("%s: %j (%s)", (id, over, _label) => {
    expect(ids(fake(over))).toContain(id);
  });

  it("never includes a value in what it reports", () => {
    const env = fake({ APP_ORIGIN: `http://${SECRET}.invalid`, ANTHROPIC_API_KEY: SECRET, FDC_BASE_URL: SECRET, DATABASE_URL: url(`fit_app:${SECRET}@db.example.invalid/fitdb_test`) });
    const text = JSON.stringify(productionConfigProblems(env));
    expect(productionConfigProblems(env).length).toBeGreaterThan(2);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("db.example.invalid");
  });
});

describe("the local test exemption", () => {
  const local = { FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: url("u:p@localhost:5432/fitdb_test") };
  it("applies to a designated test database on this machine", () => {
    expect(isLocalTestServer(local)).toBe(true);
    expect(productionConfigProblems({ ...local, EXPOSE_DB_IDENTITY: "1", FDC_BASE_URL: "http://127.0.0.1" })).toEqual([]);
  });
  it.each([
    ["a real database", url(`fit_app:${SECRET}@db.example.invalid/fit_production?sslmode=require`)],
    ["a test name on another host", url("u:p@db.example.invalid:5432/fitdb_test")],
    ["a host= parameter redirecting the connection", url("u:p@localhost:5432/fitdb_test?host=db.example.invalid")],
    ["the development database", url("u:p@localhost:5432/fitdb")],
    ["another name on this machine", url("u:p@localhost:5432/fit_production")],
    ["no database", undefined],
  ])("doesn't apply to %s", (_label, DATABASE_URL) => {
    expect(isLocalTestServer({ FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL })).toBe(false);
    expect(ids({ ...VALID, FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL })).toContain("test-server-flag");
  });
  it("needs the exact flag", () => {
    expect(isLocalTestServer({ ...local, FIT_LOCAL_TEST_SERVER: "true" })).toBe(false);
  });
});

describe("the connected database's own identity", () => {
  it("accepts an ordinary production database", () => {
    expect(databaseIdentityProblems({ name: "fit_production", comment: null })).toEqual([]);
    expect(databaseIdentityProblems({ name: "fit_production", comment: "Production data" })).toEqual([]);
  });
  it("refuses a test name, whatever the URL said", () => {
    expect(databaseIdentityProblems({ name: "fitdb_test", comment: null }).map((p) => p.id)).toEqual(["database-identity-test"]);
  });
  it("refuses a test marker on any name", () => {
    expect(databaseIdentityProblems({ name: "fit_production", comment: "fitworkoutfoodtracker:test-database:v1:fitdb_test" }).map((p) => p.id)).toEqual(["database-marker"]);
  });
});

describe("the whole preflight, with a stand-in database", () => {
  const healthy = async () => ({ name: "fit_production", comment: null });
  it("passes a valid configuration and an ordinary database", async () => {
    await expect(preflightProblems(VALID, healthy)).resolves.toEqual([]);
  });
  it("refuses on configuration, before contacting the database", async () => {
    const identity = vi.fn(healthy);
    expect((await preflightProblems(fake({ EXPOSE_DB_IDENTITY: "1" }), identity)).map((p) => p.id)).toEqual(["db-identity"]);
    expect(identity).not.toHaveBeenCalled();
  });
  it("refuses a test marker it finds on connecting", async () => {
    expect((await preflightProblems(VALID, async () => ({ name: "fit_production", comment: "fitworkoutfoodtracker:test-database:v1:x" }))).map((p) => p.id)).toEqual(["database-marker"]);
  });
  it("refuses an unreachable database, without the driver's message", async () => {
    const problems = await preflightProblems(VALID, async () => { throw new Error(`can't reach ${VALID.DATABASE_URL}`); });
    expect(problems.map((p) => p.id)).toEqual(["database-unverified"]);
    expect(JSON.stringify(problems)).not.toContain(SECRET);
  });
  describe("a local test server", () => {
    const local = { FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: url("u:p@localhost:5432/fitdb_test") };
    const marked = async () => ({ name: "fitdb_test", comment: "fitworkoutfoodtracker:test-database:v1:fitdb_test" });
    it("skips the other checks, once its database carries its own marker", async () => {
      await expect(preflightProblems({ ...local, EXPOSE_DB_IDENTITY: "1" }, marked)).resolves.toEqual([]);
    });
    it.each([
      ["no marker", async () => ({ name: "fitdb_test", comment: null })],
      ["another database's marker", async () => ({ name: "fitdb_test", comment: "fitworkoutfoodtracker:test-database:v1:fitdb_test_other" })],
      ["a different database behind the name", async () => ({ name: "fit_production", comment: "fitworkoutfoodtracker:test-database:v1:fitdb_test" })],
    ])("refuses %s, so a tunnel with that name isn't treated as a test database", async (_label, identity) => {
      expect((await preflightProblems(local, identity)).map((p) => p.id)).toEqual(["test-database-unmarked"]);
    });
    it("refuses a database it can't reach, as nothing shows it's safe", async () => {
      expect((await preflightProblems(local, async () => { throw new Error("no"); })).map((p) => p.id)).toEqual(["database-unverified"]);
    });
  });
});

describe("the legal documents", () => {
  beforeEach(() => { legal.final = false; legal.malformed = false; });
  afterEach(() => { legal.final = false; legal.malformed = false; });
  const listed = { REGISTRATION_ALLOWLIST: "sam@example.invalid" };
  const localDb = url("u:p@localhost:5432/fitdb");
  const testDb = url("u:p@localhost:5432/fitdb_test");

  it("a draft keeps a real deployment shut, for a listed address too", () => {
    const real = { ...VALID, ...listed };
    expect(noticeGateOpen(real)).toBe(false);
    expect(registrationAllowed("sam@example.invalid", real)).toBe(false);
  });
  it("a final notice opens it, and the allowlist still decides", () => {
    legal.final = true;
    const real = { ...VALID, ...listed };
    expect(registrationAllowed("sam@example.invalid", real)).toBe(true);
    expect(registrationAllowed("lee@example.invalid", real)).toBe(false);
  });
  it.each([
    ["no NODE_ENV", { DATABASE_URL: localDb }],
    ["an empty NODE_ENV", { NODE_ENV: "", DATABASE_URL: localDb }],
    ["NODE_ENV test", { NODE_ENV: "test", DATABASE_URL: localDb }],
    ["development with no database", { NODE_ENV: "development" }],
    ["development on another machine", { NODE_ENV: "development", DATABASE_URL: url("u:p@db.example.invalid:5432/fitdb") }],
    ["development with a host= redirect", { NODE_ENV: "development", DATABASE_URL: url("u:p@localhost:5432/fitdb?host=db.example.invalid") }],
    ["development with a real origin", { NODE_ENV: "development", DATABASE_URL: localDb, APP_ORIGIN: "https://app.example.invalid" }],
    ["development on another local database", { NODE_ENV: "development", DATABASE_URL: url("u:p@127.0.0.1:5432/fit_production") }],
    ["the open-registration flag alone", { NODE_ENV: "production", FIT_TEST_OPEN_REGISTRATION: "1", DATABASE_URL: testDb }],
    ["a test server with a real origin", { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", FIT_TEST_OPEN_REGISTRATION: "1", DATABASE_URL: testDb, APP_ORIGIN: "https://app.example.invalid" }],
    ["a test server with an unreadable origin", { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: testDb, APP_ORIGIN: "not a url" }],
    ["a test flag on a real database", { ...VALID, FIT_LOCAL_TEST_SERVER: "1", FIT_TEST_OPEN_REGISTRATION: "1" }],
  ])("a draft stays shut with %s", (_label, env) => {
    expect(noticeGateOpen(env)).toBe(false);
    expect(registrationAllowed("sam@example.invalid", { ...env, ...listed })).toBe(false);
  });
  it.each([
    ["development on this machine", { NODE_ENV: "development", DATABASE_URL: localDb }],
    ["a designated test server", { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: testDb }],
    ["a designated test server on its own origin", { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: testDb, APP_ORIGIN: "http://localhost:3000" }],
  ])("a draft can be tested on %s", (_label, env) => {
    expect(noticeGateOpen(env)).toBe(true);
  });
  describe("CR-0018: the owner's private phone preview may open sign-up, and nothing else", () => {
    const isolated = url("u:p@127.0.0.1:55434/fitdb_test_isolated");
    const preview = { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", FIT_TEST_OPEN_REGISTRATION: "1", FIT_TAILNET_PREVIEW_SIGNUP: "1", DATABASE_URL: isolated, APP_ORIGIN: "https://desktop-abc.tail0example.ts.net" };
    it("opens with every condition met", () => {
      expect(noticeGateOpen(preview)).toBe(true);
      expect(registrationAllowed("owner@example.invalid", preview)).toBe(true);
    });
    it.each([
      ["without the preview flag", { FIT_TAILNET_PREVIEW_SIGNUP: undefined }],
      ["without the open-registration flag", { FIT_TEST_OPEN_REGISTRATION: undefined }],
      ["without the test-server flag", { FIT_LOCAL_TEST_SERVER: undefined }],
      ["on fitdb_test", { DATABASE_URL: url("u:p@127.0.0.1:55434/fitdb_test") }],
      ["on fitdb_test_other", { DATABASE_URL: url("u:p@127.0.0.1:55434/fitdb_test_other") }],
      ["on another machine's database", { DATABASE_URL: url("u:p@db.example.invalid:5432/fitdb_test_isolated") }],
      ["with a host= redirect", { DATABASE_URL: url("u:p@127.0.0.1:55434/fitdb_test_isolated?host=db.example.invalid") }],
      ["on a public origin", { APP_ORIGIN: "https://app.example.invalid" }],
      ["on a lookalike origin", { APP_ORIGIN: "https://desktop-abc.tail0example.ts.net.example.invalid" }],
      ["over plain http", { APP_ORIGIN: "http://desktop-abc.tail0example.ts.net" }],
      ["with a port", { APP_ORIGIN: "https://desktop-abc.tail0example.ts.net:8443" }],
      ["with a path", { APP_ORIGIN: "https://desktop-abc.tail0example.ts.net/app" }],
    ])("stays shut %s", (_label, change: Record<string, string | undefined>) => {
      const env: Record<string, string | undefined> = { ...preview, ...change };
      expect(isTailnetPreviewSignup(env)).toBe(false);
      expect(registrationAllowed("owner@example.invalid", env)).toBe(false);
    });
    it("needs https: a loopback http origin with the flags isn't the preview (it's the existing on-this-machine rule)", () => {
      expect(isTailnetPreviewSignup({ ...preview, APP_ORIGIN: "http://localhost:3410" })).toBe(false);
      expect(isTailnetPreviewSignup({ ...preview, APP_ORIGIN: "http://127.0.0.1:3410" })).toBe(false);
    });
    it("isn't the preview without an origin (that's the existing on-this-machine rule)", () => {
      expect(isTailnetPreviewSignup({ ...preview, APP_ORIGIN: undefined })).toBe(false);
    });
  });

  it("a real deployment in development mode refuses startup, as that mode relaxes registration", () => {
    expect(ids({ ...VALID, NODE_ENV: "development" })).toEqual(["node-env"]);
    expect(ids({ ...VALID, NODE_ENV: undefined })).toEqual(["node-env"]);
  });
  it("a notice that says it's final and isn't refuses startup", () => {
    expect(ids(VALID)).toEqual([]);
    legal.malformed = true;
    expect(ids(VALID)).toEqual(["notice-malformed"]);
  });
});

describe("registration", () => {
  // The gate above is tested by itself. Here, the rules behind it.
  beforeEach(() => { legal.final = true; });
  afterEach(() => { vi.unstubAllEnvs(); legal.final = false; });
  const prod = { NODE_ENV: "production" };
  it("is open in development only", () => {
    expect(registrationIsClosed({ NODE_ENV: "development" })).toBe(false);
    expect(registrationAllowed("a@example.invalid", { NODE_ENV: "development" })).toBe(true);
  });
  it("is closed by default in production", () => {
    expect(registrationIsClosed(prod)).toBe(true);
    expect(registrationAllowed("a@example.invalid", prod)).toBe(false);
    expect(registrationAllowed("a@example.invalid", { ...prod, REGISTRATION_ALLOWLIST: "" })).toBe(false);
  });
  it("admits exactly the listed addresses, ignoring case and spaces", () => {
    const env = { ...prod, REGISTRATION_ALLOWLIST: " Sam@Example.invalid ,lee@example.invalid" };
    expect(registrationAllowed("sam@example.invalid", env)).toBe(true);
    expect(registrationAllowed("lee@example.invalid", env)).toBe(true);
    for (const other of ["sam+x@example.invalid", "xsam@example.invalid", "sam@example.invalid.evil.invalid", "sam@example.invalid,lee@example.invalid", "", "*"]) expect(registrationAllowed(other, env), other).toBe(false);
  });
  it("can't be opened by a wildcard or a domain, even past the startup check", () => {
    for (const entry of ["*", "*@example.invalid", "@example.invalid"]) {
      expect(registrationAllowed("sam@example.invalid", { ...prod, REGISTRATION_ALLOWLIST: entry }), entry).toBe(false);
    }
  });
  it("opens for tests only on a designated test database on this machine", () => {
    const local = { ...prod, FIT_LOCAL_TEST_SERVER: "1", FIT_TEST_OPEN_REGISTRATION: "1" };
    expect(registrationIsClosed({ ...local, DATABASE_URL: url("u:p@localhost:5432/fitdb_test") })).toBe(false);
    expect(registrationIsClosed({ ...local, DATABASE_URL: url("u:p@db.example.invalid/fitdb_test") })).toBe(true);
    expect(registrationIsClosed({ ...local, DATABASE_URL: url("u:p@localhost:5432/fit_production") })).toBe(true);
    expect(registrationIsClosed({ ...prod, FIT_TEST_OPEN_REGISTRATION: "1", DATABASE_URL: url("u:p@localhost:5432/fitdb_test") })).toBe(true);
  });
});

describe("account email settings", () => {
  const local = { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: url("u:p@localhost:5432/fitdb_test") };
  it("a real production server has no stub, even if one is named", () => {
    expect(mailStubDir({ ...VALID, NODE_ENV: "production", MAIL_STUB_DIR: "/tmp/outbox" })).toBeNull();
  });
  it("development gets a default, and a designated test server only what it asks for", () => {
    expect(mailStubDir({ NODE_ENV: "development" })).toBe(".mail-outbox");
    expect(mailStubDir({ NODE_ENV: "development", MAIL_STUB_DIR: "/tmp/outbox" })).toBe("/tmp/outbox");
    expect(mailStubDir(local)).toBeNull();
    expect(mailStubDir({ ...local, MAIL_STUB_DIR: "/tmp/outbox" })).toBe("/tmp/outbox");
  });
  it("links use APP_ORIGIN, and a real server without it gets none", () => {
    expect(accountLinkOrigin({ APP_ORIGIN: "https://app.example/" })).toBe("https://app.example");
    expect(accountLinkOrigin({ NODE_ENV: "production" })).toBeNull();
    expect(accountLinkOrigin({ NODE_ENV: "development" })).toBe("http://localhost:3000");
    expect(accountLinkOrigin(local)).toBe("http://localhost:3000");
  });
});

describe("the local review server", () => {
  // Fake values only. A short password, as the local review database may have one.
  const REVIEW = {
    NODE_ENV: "production",
    FIT_LOCAL_REVIEW_SERVER: "1",
    APP_ORIGIN: "http://localhost:3002",
    DATABASE_URL: url("fit:shortpw1@localhost:5432/fitdb_review"),
  };
  const marked = async () => ({ name: "fitdb_review", comment: REVIEW_MARKER });

  it("applies only to fitdb_review on this machine, served at this machine's http origin", () => {
    expect(isLocalReviewServer(REVIEW)).toBe(true);
    expect(productionConfigProblems(REVIEW)).toEqual([]);
  });
  it("reports a weak local database password as a warning, not a refusal, and only here", () => {
    expect(reviewServerWarnings(REVIEW).map((p) => p.id)).toEqual(["database-password-weak"]);
    expect(ids(fake({ DATABASE_URL: url("fit:shortpw1@db.example.invalid:5432/fit_production?sslmode=require") }))).toContain("database-password-weak");
    expect(reviewServerWarnings(VALID)).toEqual([]);
  });
  it.each([
    ["another database name", { DATABASE_URL: url("fit:p@localhost:5432/fitdb") }],
    ["the test database", { DATABASE_URL: url("fit:p@localhost:5432/fitdb_test") }],
    ["a production-like name on this machine", { DATABASE_URL: url("fit:p@localhost:5432/fit_production") }],
    ["the review name on another host", { DATABASE_URL: url("fit:p@db.example.invalid:5432/fitdb_review") }],
    ["a host= parameter redirecting the connection", { DATABASE_URL: url("fit:p@localhost:5432/fitdb_review?host=db.example.invalid") }],
    ["an https origin", { APP_ORIGIN: "https://localhost:3002" }],
    ["a real origin", { APP_ORIGIN: "http://app.example.invalid" }],
    ["no origin", { APP_ORIGIN: undefined }],
    ["an origin with a path", { APP_ORIGIN: "http://localhost:3002/x" }],
  ])("doesn't apply to %s, and the flag itself is then refused", (_label, over) => {
    const env = { ...REVIEW, ...over };
    expect(isLocalReviewServer(env)).toBe(false);
    expect(ids(env)).toEqual(["review-server-flag"]);
  });
  it("needs the exact flag", () => {
    expect(isLocalReviewServer({ ...REVIEW, FIT_LOCAL_REVIEW_SERVER: "true" })).toBe(false);
  });
  it("also applies at the machine's private tailnet name over https, for the owner's phones (MOBILE-01/02)", () => {
    const env = { ...REVIEW, APP_ORIGIN: "https://fit-desktop.tail1234.ts.net" };
    expect(isLocalReviewServer(env)).toBe(true);
    expect(productionConfigProblems(env)).toEqual([]);
  });
  it.each([
    "http://fit-desktop.tail1234.ts.net",
    "https://fit-desktop.tail1234.ts.net:8443",
    "https://fit-desktop.tail1234.ts.net/x",
    "https://u:p@fit-desktop.tail1234.ts.net",
    "https://ts.net",
    "https://tail1234.ts.net",
    "https://a.b.tail1234.ts.net",
    "https://fit-desktop.tail1234.ts.net.example.invalid",
    "https://fit-desktop.tail1234.ts.net.",
    "https://fit-desktop-ts.net",
    "https://app.example.invalid",
  ])("but not %s", (origin) => {
    expect(isLocalReviewServer({ ...REVIEW, APP_ORIGIN: origin })).toBe(false);
  });
  it.each([
    ["stub providers", { FDC_BASE_URL: "http://127.0.0.1:4010/fdc/v1" }, "stub-provider"],
    ["a test-server flag", { FIT_LOCAL_TEST_SERVER: "1" }, "test-server-flag"],
    ["open registration for tests", { FIT_TEST_OPEN_REGISTRATION: "1" }, "test-registration-flag"],
    ["the phone preview's sign-up flag", { FIT_TAILNET_PREVIEW_SIGNUP: "1" }, "test-registration-flag"],
    ["paid AI", { ANTHROPIC_API_KEY: "k" }, "ai-enabled"],
    ["a published database identity", { EXPOSE_DB_IDENTITY: "1" }, "db-identity"],
    ["a test setting", { FOOD_RATE_LIMIT_MULTIPLIER: "100" }, "test-setting"],
    ["development mode", { NODE_ENV: "development" }, "node-env"],
    ["a placeholder USDA key", { FDC_API_KEY: "DEMO_KEY" }, "placeholder-key"],
    ["a proxy setting, with nothing in front", { TRUST_PROXY_HOPS: "1" }, "proxy-hops"],
  ])("still refuses %s", (_label, over, id) => {
    expect(ids({ ...REVIEW, ...over })).toContain(id);
  });
  it("keeps registration closed and sends no mail", () => {
    expect(registrationIsClosed(REVIEW)).toBe(true);
    expect(mailStubDir(REVIEW)).toBeNull();
    expect(accountLinkOrigin(REVIEW)).toBe("http://localhost:3002");
  });
  it("starts only on fitdb_review carrying its review marker", async () => {
    await expect(preflightProblems(REVIEW, marked)).resolves.toEqual([]);
    expect((await preflightProblems(REVIEW, async () => ({ name: "fitdb_review", comment: null }))).map((p) => p.id)).toEqual(["review-database-unmarked"]);
    expect((await preflightProblems(REVIEW, async () => ({ name: "fitdb", comment: REVIEW_MARKER }))).map((p) => p.id)).toEqual(["review-database-unmarked"]);
    expect((await preflightProblems(REVIEW, async () => ({ name: "fitdb_review", comment: "fitworkoutfoodtracker:test-database:v1:fitdb_review" }))).map((p) => p.id))
      .toEqual(["database-marker", "review-database-unmarked"]);
  });
  it("the review marker isn't a test marker, so no test tool can treat the review database as one", () => {
    expect(REVIEW_MARKER.startsWith("fitworkoutfoodtracker:test-database:")).toBe(false);
    expect(databaseIdentityProblems({ name: "fitdb_review", comment: REVIEW_MARKER })).toEqual([]);
  });
});

describe("the isolated test database", () => {
  it("is a designated test database on this machine, and only by its exact name", () => {
    expect(isLocalTestServer({ FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: url("u:p@localhost:5432/fitdb_test_isolated") })).toBe(true);
    for (const name of ["fitdb_test_isolated2", "fitdb_test_isolate", "FITDB_TEST_ISOLATED", "fitdb_review"]) {
      expect(isLocalTestServer({ FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: url(`u:p@localhost:5432/${name}`) }), name).toBe(false);
    }
  });
});
