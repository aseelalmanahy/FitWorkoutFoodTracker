import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "@/lib/zod";

vi.mock("@/lib/server/auth", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
const { parseBody, publicRoute, route } = await import("./api");

const call = async (url: string, params: Record<string, string> = {}, body?: string) => {
  const handler = vi.fn(async () => Response.json({}));
  // A changing request to a signed-in route also reads the profile, so bodies go through the public wrapper.
  const run = (body === undefined ? route(handler as never) : publicRoute(async (req) => { await parseBody(req, z.any()); return Response.json({}); })) as unknown as (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
  const res = await run(new NextRequest(`http://localhost${url}`, body === undefined ? {} : { method: "POST", body, headers: { "Content-Type": "application/json", Origin: "http://localhost", Host: "localhost" } }), { params: Promise.resolve(params) });
  return { status: res.status, ran: handler.mock.calls.length };
};

// PostgreSQL refuses U+0000, which used to reach it and come back as a server error.
describe("QA17-22: null characters", () => {
  it("in an ID, nothing is found", async () => expect(await call("/api/x/a%00b", { id: "a\0b" })).toEqual({ status: 404, ran: 0 }));
  it("in a search, refused", async () => expect(await call("/api/x?q=a%00b")).toEqual({ status: 400, ran: 0 }));
  it("anywhere in a body, refused", async () => {
    for (const b of [{ name: "a\0" }, { a: [{ b: "\0" }] }, { "k\0": 1 }]) expect((await call("/api/x", {}, JSON.stringify(b))).status).toBe(400);
  });
  it("a deeply nested body doesn't overflow", async () => {
    expect((await call("/api/x", {}, "[".repeat(5000) + "]".repeat(5000))).status).not.toBe(500);
  });
  it("ordinary text passes, a literal backslash-zero included", async () => {
    expect((await call("/api/x?q=100%25", { id: "abc" }, JSON.stringify({ name: "a\\0 é 💪" }))).status).toBe(200);
  });
});
