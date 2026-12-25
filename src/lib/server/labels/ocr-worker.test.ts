import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { guardWorker } from "./ocr-worker";

const never = () => new Promise<string>(() => {});
const setup = (recognize: (x: string) => Promise<string>, limitMs?: number) => {
  const thread = new EventEmitter();
  const terminate = vi.fn(async () => {});
  const onDead = vi.fn();
  return { thread, terminate, onDead, worker: guardWorker({ recognize, terminate, worker: thread }, onDead, limitMs) };
};
afterEach(() => { vi.useRealTimers(); });

describe("guardWorker", () => {
  it("passes readings through, one at a time and in order", async () => {
    let running = 0, most = 0;
    const { worker, onDead } = setup(async (x) => { most = Math.max(most, ++running); await new Promise((r) => setTimeout(r, 5)); running--; return `read ${x}`; });
    expect(await Promise.all([worker.recognize("a"), worker.recognize("b"), worker.recognize("c")])).toEqual(["read a", "read b", "read c"]);
    expect(most).toBe(1);
    expect(onDead).not.toHaveBeenCalled();
  });

  it("an ordinary failed read doesn't replace the worker", async () => {
    let n = 0;
    const { worker, onDead } = setup(async () => { if (n++ === 0) throw new Error("bad image"); return "ok"; });
    await expect(worker.recognize("a")).rejects.toThrow("bad image");
    expect(await worker.recognize("b")).toBe("ok");
    expect(onDead).not.toHaveBeenCalled();
  });

  it.each(["error", "exit"] as const)("a thread %s settles the read in progress and those waiting, and asks for a new worker once", async (event) => {
    const { thread, worker, onDead, terminate } = setup(never);
    const reads = [worker.recognize("a"), worker.recognize("b")].map((p) => p.then(() => "read", (e: Error) => e.message));
    await new Promise((r) => setTimeout(r, 0));
    thread.emit(event, new Error("out of memory"));
    thread.emit("exit", 1);
    for (const r of await Promise.all(reads)) expect(r).toMatch(/^Text recognition stopped/);
    await expect(worker.recognize("c")).rejects.toThrow("Text recognition stopped");
    expect(onDead).toHaveBeenCalledTimes(1);
    expect(terminate).toHaveBeenCalledTimes(1);
  });

  it("ends a stuck read at the limit, and time spent waiting in the queue doesn't count", async () => {
    vi.useFakeTimers();
    const slow = setup((x) => new Promise((r) => setTimeout(() => r(x), 80)), 100);
    const both = Promise.all([slow.worker.recognize("a"), slow.worker.recognize("b")]);
    await vi.advanceTimersByTimeAsync(200);
    expect(await both).toEqual(["a", "b"]);
    const stuck = setup(never, 100);
    const read = stuck.worker.recognize("a").catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(100);
    expect(await read).toMatch("took too long");
    expect(stuck.onDead).toHaveBeenCalledTimes(1);
    expect(stuck.terminate).toHaveBeenCalledTimes(1);
  });
});
