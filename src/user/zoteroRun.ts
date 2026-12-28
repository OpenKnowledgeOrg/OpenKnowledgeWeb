import { ZoteroError, type Approval, type Collections, type Cursor, type Sent, type SentPage, type SentState } from "../api/zotero";
import { sleep } from "./queue";

/** Trouble that may pass, so the same request is repeated. */
const PASSING = new Set([
  "network", "unreadable", "rate_limited", "accounts_unavailable", "zotero_backoff", "zotero_busy", "zotero_locked", "zotero_conflict",
  "zotero_rate_limited", "zotero_unavailable", "zotero_timeout", "zotero_bad_response", "zotero_response_too_large",
]);
/** Refused before anything was done, so an approval sent along still stands. */
const UNTOUCHED = new Set(["rate_limited", "zotero_backoff", "zotero_busy"]);
/** The same for one paper. */
const PASSING_STATES = new Set<SentState>(["recheck", "conflict", "locked", "rate_limited", "unavailable"]);
const RETRIES = 3;
/** The server keeps a batch without a reader for up to 45 s. */
const BUSY_MS = 15_000;

class Stopped extends Error {}

/** Asks one thing at a time, never before a wait has ended, and stops where nothing is lost. */
export class Pace {
  private until = 0;
  private stop = new AbortController();
  /** When the current wait ends. */
  waiting: number | null = null;

  constructor(private readonly changed: () => void) {}

  get stopped() {
    return this.stop.signal.aborted;
  }

  halt() {
    this.stop.abort();
    this.changed();
  }

  go() {
    if (this.stopped) this.stop = new AbortController();
  }

  later(ms: number) {
    this.until = Math.max(this.until, Date.now() + ms);
  }

  /** The nth pause doubles, and differs between browsers. */
  backOff(n: number, code = "") {
    this.later(Math.max(4000 * 2 ** (n - 1) * (1 + Math.random() / 2), code === "zotero_busy" ? BUSY_MS : 0));
  }

  private async turn() {
    const { signal } = this.stop;
    while (!signal.aborted && this.until > Date.now()) {
      this.waiting = this.until;
      this.changed();
      await sleep(this.until - Date.now(), signal);
    }
    if (this.waiting !== null) {
      this.waiting = null;
      this.changed();
    }
    if (signal.aborted) throw new Stopped();
  }

  /** Passing trouble is waited out a few times. */
  async ask<T extends object>(get: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      await this.turn();
      try {
        const answer = await get();
        if ("retry_after" in answer) this.later(Number(answer.retry_after) * 1000);
        return answer;
      } catch (reason) {
        const error = reason instanceof ZoteroError ? reason : new ZoteroError("unreadable");
        this.later(error.wait * 1000);
        if (!PASSING.has(error.code) || attempt > RETRIES) throw error;
        this.backOff(attempt, error.code);
      }
    }
  }
}

/** All collections, read from one connection. */
export async function readCollections(pace: Pace, get: (start: number) => Promise<Collections>) {
  for (let tries = 0; tries < 3; tries++) {
    const first = await pace.ask(() => get(0));
    const list = [...first.data];
    let page = first;
    while (page.next_start !== null && page.connection === first.connection) {
      const start = page.next_start;
      page = await pace.ask(() => get(start));
      list.push(...page.data);
    }
    // Another tab may connect anew in between. Then this list belongs to neither.
    if (page.connection === first.connection) return { page, list };
  }
  throw new ZoteroError("zotero_busy");
}

/** `gone`: open when its paper left the library or folder, so there is no answer for it any more. */
export type Row = Omit<Sent, "state"> & { state: SentState | "gone"; /** -1 once it is on none. */ page: number };
export const inPlace = (row: Pick<Row, "state">) => row.state === "confirmed" || row.state === "present";

const idOf = (row: Pick<Row, "paper" | "note">) => `${row.paper}:${row.note}`;

/** One send: page after page in a fixed order. Every open row stays until the server answers for it. */
export class ZoteroRun {
  /** Where each page begins. */
  private cursors: (Cursor | null)[] = [null];
  private read = 0;
  private rows = new Map<string, Row>();
  /** Rows without an answer since the list changed. The pages still to come may have one. */
  private moved = new Set<string>();
  private job: Promise<void> | null = null;
  /** True once the server gave the last page. */
  complete = false;
  error: ZoteroError | null = null;

  constructor(
    private readonly pace: Pace,
    private readonly send: (after: Cursor | null, approve: Approval[]) => Promise<SentPage>,
    private readonly changed: () => void,
  ) {}

  get active() {
    return this.job !== null;
  }

  get results() {
    return [...this.rows.values()];
  }

  /** The server confirmed every paper and note. */
  get done() {
    return this.complete && !this.active && this.results.every(inPlace);
  }

  /** Resolves when nothing is on its way any more. */
  async settled() {
    await this.job;
  }

  /** Sends the remaining pages. */
  resume() {
    return this.work(() => this.rest());
  }

  private async rest() {
    while (!this.complete) await this.page(this.read);
  }

  /** Looks again at the pages with something open. */
  recheck() {
    return this.again(this.results.filter((row) => !inPlace(row) && row.state !== "gone"));
  }

  /** Does what the person decided for these rows. An approval goes only with the page it was shown on. */
  approve(rows: Row[], action: Approval["action"]) {
    return this.again(rows, action);
  }

  private again(rows: Row[], action?: Approval["action"]) {
    return this.work(async () => {
      const whole = this.complete;
      for (const n of new Set(rows.map((row) => row.page))) {
        // The list has changed since, and the rest is read below.
        if (this.cursors[n] === undefined) break;
        await this.page(n, action ? rows.filter((row) => row.page === n).map((row) => ({ key: row.key!, version: row.version!, action })) : []);
      }
      if (whole) await this.rest();
    });
  }

  private async work(job: () => Promise<void>) {
    if (this.active) return;
    this.error = null;
    this.pace.go();
    this.job = job().catch((reason: unknown) => {
      if (!(reason instanceof Stopped)) this.error = reason instanceof ZoteroError ? reason : new ZoteroError("unreadable");
    });
    this.changed();
    await this.job;
    this.job = null;
    this.changed();
  }

  private async page(n: number, approve: Approval[] = []) {
    for (let attempt = 1; ; attempt++) {
      const answer = await this.pace.ask(() => this.send(this.cursors[n]!, approve).catch((error: unknown) => {
        // After any other trouble it may have been done already, so the person decides on what is there then.
        if (!(error instanceof ZoteroError && UNTOUCHED.has(error.code))) approve = [];
        throw error;
      }));
      approve = [];
      this.store(n, answer);
      if (attempt > RETRIES || !answer.data.some((row) => PASSING_STATES.has(this.rows.get(idOf(row))!.state as SentState))) return;
      this.pace.backOff(attempt);
    }
  }

  private store(n: number, { data, after }: SentPage) {
    const answered = new Set(data.map(idOf));
    const missing = this.results.filter((row) => row.page === n && !this.moved.has(idOf(row)) && !answered.has(idOf(row)));
    // Another tab changed the list: what was here may come later, and later pages may begin elsewhere.
    const next = this.cursors[n + 1] ?? null;
    if (n < this.read && (String(next) !== String(after) || missing.some((row) => !answered.has(`${row.paper}:false`)))) {
      for (const row of this.results) if (row.page >= n) this.moved.add(idOf(row));
      this.cursors.length = n + 1;
      this.read = n;
      this.complete = false;
    }
    for (const sent of data) {
      const id = idOf(sent);
      const before = this.rows.get(id)?.state;
      let { state } = sent;
      // Sent a moment ago, it is there now.
      if (state === "present" && before === "confirmed") state = before;
      // The write had no clear answer and Zotero wasn't read since, so there is nothing to decide on yet.
      if (state === "uncertain" && sent.version === null) state = "recheck";
      this.rows.set(id, { ...sent, state, page: n });
      this.moved.delete(id);
    }
    if (n === this.read) {
      this.read += 1;
      if (after) this.cursors.push(after);
      else this.complete = true;
    }
    for (const row of this.results) {
      const id = idOf(row);
      const deleted = row.note && answered.has(`${row.paper}:false`) && !answered.has(id);
      if (deleted || (this.moved.has(id) && this.complete)) this.rows.set(id, { ...row, state: inPlace(row) ? row.state : "gone", page: -1 });
      else if (this.moved.has(id) && !inPlace(row)) this.rows.set(id, { ...row, state: "recheck" });
    }
    if (this.complete) this.moved.clear();
    this.changed();
  }
}
