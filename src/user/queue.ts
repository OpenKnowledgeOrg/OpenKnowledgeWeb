import { LibraryError } from "../api/library";

export interface Change {
  /** What it changes, such as `note:<paper>`, so that the page can mark it as saving. */
  key: string;
  /** A waiting change with the same key is replaced by this one, such as an older edit of one note. */
  merge?: boolean;
  /** What the change was, for "Not saved: …". */
  label: string;
  run: (signal: AbortSignal) => Promise<unknown>;
  /** The paper or folder it adds. If the server refuses it, waiting changes that need it are dropped. */
  adds?: string;
  needs?: string[];
  /** After the server confirmed it. */
  done?: (value: unknown) => void;
  /** After a refusal that a repeat cannot change. The message is shown as well. */
  undo?: (error: LibraryError) => void;
}

export interface QueueState {
  /** Keys of changes not yet confirmed, including a stopped one. */
  pending: Set<string>;
  /** Changes left after the last try failed, in order. Empty while it keeps trying. */
  stopped: { key: string; label: string }[];
  /** Why it stopped. */
  reason: LibraryError | null;
}

const TRIES = 5;
/** A longer Retry-After is not waited out: the change is shown as not saved at once. */
const LONGEST_WAIT = 30_000;
/** Waits, or stops waiting early when the signal aborts. */
export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });

/**
 * Sends one account's library changes one after the other, in order. Trouble on the way
 * (no answer, 429, 502, 503, 504) is waited out and the same request repeated, which the
 * API applies only once. After the last try, an ended session or a long Retry-After the
 * queue stops until `resume`, and keeps its changes.
 */
export class WriteQueue {
  private changes: Change[] = [];
  private running = false;
  private stopped = false;
  private reason: LibraryError | null = null;
  /** Counts every change added, so that a read can tell whether one came in while it ran. */
  added = 0;
  private idle: (() => void)[] = [];

  constructor(
    private readonly signal: AbortSignal,
    private readonly changed: (state: QueueState) => void,
    private readonly refused: (error: LibraryError, change: Change) => void,
  ) {}

  add(change: Change) {
    // The first change may already be on its way, so only a waiting one is replaced.
    const waiting = !change.merge ? -1
      : this.changes.findIndex((c, i) => c.merge && c.key === change.key && (i > 0 || !this.running));
    if (waiting >= 0) this.changes[waiting] = change;
    else this.changes.push(change);
    this.added++;
    this.report();
    void this.pump();
  }

  resume() {
    this.stopped = false;
    void this.pump();
  }

  get busy() {
    return this.changes.length > 0;
  }

  get halted() {
    return this.stopped;
  }

  /** Resolves when every change is confirmed, or the queue has stopped. */
  settled() {
    return this.changes.length && !this.stopped ? new Promise<void>((resolve) => this.idle.push(resolve)) : Promise.resolve();
  }

  private report() {
    this.changed({
      pending: new Set(this.changes.map((c) => c.key)),
      stopped: this.stopped ? this.changes.map(({ key, label }) => ({ key, label })) : [],
      reason: this.stopped ? this.reason : null,
    });
    if (!this.changes.length || this.stopped) this.idle.splice(0).forEach((resolve) => resolve());
  }

  private async pump() {
    if (this.running) return;
    this.running = true;
    this.report();
    while (this.changes.length && !this.stopped && !this.signal.aborted) {
      const change = this.changes[0]!;
      const result = await this.send(change);
      if (this.signal.aborted) break;
      if (!(result instanceof LibraryError) && "stop" in result) {
        this.stopped = true;
        this.reason = result.stop;
        break;
      }
      this.changes.shift();
      if (result instanceof LibraryError) {
        change.undo?.(result);
        this.changes = this.changes.filter((c) => !change.adds || !c.needs?.includes(change.adds));
        this.refused(result, change);
      } else {
        change.done?.(result.value);
      }
      this.report();
    }
    this.running = false;
    this.report();
  }

  private async send(change: Change): Promise<{ value: unknown } | LibraryError | { stop: LibraryError }> {
    for (let attempt = 1; ; attempt++) {
      try {
        return { value: await change.run(this.signal) };
      } catch (reason) {
        const error = reason instanceof LibraryError
          ? reason
          : new LibraryError("outage", "Something went wrong in the library.");
        if (this.signal.aborted || error.kind === "signed-out") return { stop: error };
        if (!error.retry) return error;
        if (attempt >= TRIES || (error.wait ?? 0) > LONGEST_WAIT) return { stop: error };
        const pause = error.wait ?? Math.min(8000, 500 * 2 ** attempt) * (0.5 + Math.random());
        await sleep(pause, this.signal);
      }
    }
  }
}
