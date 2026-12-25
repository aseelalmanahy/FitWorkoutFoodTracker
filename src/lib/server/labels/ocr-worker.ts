/**
 * Keeps one text-recognition worker honest. tesseract.js never settles a read whose thread has died, and attaches no
 * error listener to the thread, so an uncaught error there would stop the whole server. Around a worker, this:
 * - runs one read at a time, in order (as the thread does), so the time limit measures one read and not the queue;
 * - on a thread error, an exit or a read past the limit, rejects that read and every later one, ends the thread, and
 *   calls `onDead` once, so the next request makes a new worker. Held upload slots are then released as usual.
 */
type Read<A extends unknown[], R> = (...args: A) => Promise<R>;
interface Thread { on(event: "error" | "exit", listener: (detail: unknown) => void): unknown }
export interface RawWorker<A extends unknown[], R> { recognize: Read<A, R>; terminate(): Promise<unknown>; worker?: unknown }

/** Longer than any request's own deadline, which answers the person; this only frees what a stuck read holds. */
export const READ_LIMIT_MS = 90_000;

const isThread = (t: unknown): t is Thread => typeof (t as Thread | undefined)?.on === "function";

export function guardWorker<A extends unknown[], R>(raw: RawWorker<A, R>, onDead: () => void, limitMs = READ_LIMIT_MS): { recognize: Read<A, R> } {
  let dead: Error | null = null;
  let failCurrent: ((err: Error) => void) | null = null;
  const die = (reason: string) => {
    if (dead) return;
    dead = new Error(`Text recognition stopped: ${reason}`);
    onDead();
    void Promise.resolve().then(() => raw.terminate()).catch(() => {});
    failCurrent?.(dead);
  };
  if (isThread(raw.worker)) {
    raw.worker.on("error", () => die("the worker failed"));
    raw.worker.on("exit", () => die("the worker exited"));
  }
  const readNow = async (args: A): Promise<R> => {
    if (dead) throw dead;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = new Promise<never>((_, fail) => {
      failCurrent = fail;
      timer = setTimeout(() => die("a read took too long"), limitMs);
    });
    try {
      return await Promise.race([raw.recognize(...args), lost]);
    } finally {
      clearTimeout(timer);
      failCurrent = null;
    }
  };
  let queue: Promise<unknown> = Promise.resolve();
  return {
    recognize: (...args) => {
      const mine = queue.then(() => readNow(args));
      queue = mine.catch(() => {});
      return mine;
    },
  };
}
