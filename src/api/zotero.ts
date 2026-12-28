/** Wire types and calls for /api/v1/zotero. Keep in step with the backend contract. */
import { sameOrigin } from "../user";
import { failed, referenceOf } from "./failures";

export interface Connection {
  /** Names this one connection, so that ending it never ends a later one. */
  connection: string;
  user: number;
  username: string;
  /** False: the key is only in a cookie of this browser, for up to 60 minutes. */
  stay_connected: boolean;
  /** Whether Zotero lets us write notes. */
  notes: boolean;
  /** Seconds in which nothing more may be asked. */
  retry_after: number;
}

export interface Collection {
  key: string;
  name: string;
}

export type Collections = Connection & { data: Collection[]; next_start: number | null };

export type SentState =
  "confirmed" | "present" | "skipped" | "uncertain" | "trashed" | "missing" | "collision" | "ask_add" | "recheck" |
  "conflict" | "locked" | "rate_limited" | "unavailable" | "denied" | "invalid" | "failed";

/** What became of one paper or of the note on it. */
export interface Sent {
  paper: string;
  note: boolean;
  state: SentState;
  key: string | null;
  version: number | null;
  /** As it is in Zotero. */
  title: string | null;
}

export type Cursor = [string, string];
export interface Approval {
  key: string;
  version: number;
  action: "adopt" | "retry" | "add";
}
export interface Batch {
  user: number;
  folder: string | null;
  collection: string | null;
  notes: boolean;
  after: Cursor | null;
  approve: Approval[];
}
export interface SentPage {
  data: Sent[];
  after: Cursor | null;
  retry_after: number;
}
export interface Disconnected {
  revoked: boolean;
  /** Another browser of this person is still connected. */
  remaining: boolean;
}

export class ZoteroError extends Error {
  /**
   * `code` is the server's, or `network`, `unreadable` or `signed_out`. `wait`: the seconds it asked for.
   * `connection`: the one that failed, if the server named it.
   */
  constructor(readonly code: string, readonly wait = 0, readonly reference?: string, readonly connection?: string) {
    super(code);
  }
}

type Options = { csrf: string; keepalive?: boolean };

/** The server works on a request for up to 40 s. */
const WAIT = 55_000;

async function call<T>(path: string, valid: (value: T) => boolean, o: Options, body?: object, method = "POST"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/zotero/${path}`, {
      ...sameOrigin,
      method,
      signal: AbortSignal.timeout(WAIT),
      keepalive: o.keepalive === true,
      headers: {
        Accept: "application/json, application/problem+json",
        ...(method === "POST" && { "X-CSRF-Token": o.csrf }),
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ZoteroError("network");
  }
  const value = await response.json().catch(() => null);
  if (response.ok) {
    if (value === null || !valid(value)) throw new ZoteroError("unreadable", 0, referenceOf(response));
    return value;
  }
  const code = typeof value?.code === "string" ? value.code : "";
  const seconds = response.headers.get("Retry-After") ?? "";
  const wait = /^\d{1,4}$/.test(seconds) ? Number(seconds) : 0;
  // Zotero's own refusals have a code of their own. Any other is about our session.
  if (response.status === 401 || (response.status === 403 && !code.startsWith("zotero_"))) {
    window.dispatchEvent(new Event("session-denied"));
    throw new ZoteroError("signed_out");
  }
  throw new ZoteroError(code || "unreadable", wait, response.status >= 500 ? failed(response) : undefined,
    typeof value?.connection === "string" ? value.connection : undefined);
}

const connection = (value: Connection) =>
  typeof value.connection === "string" && Number.isSafeInteger(value.user) && typeof value.username === "string" && typeof value.stay_connected === "boolean"
  && typeof value.notes === "boolean" && typeof value.retry_after === "number";

export const zotero = {
  /** Answers with Zotero's page, where the person allows or refuses access. */
  start: (o: Options, stay_connected: boolean, notes: boolean) =>
    call<{ url: string }>("start", ({ url }) => typeof url === "string" && url.startsWith("https://www.zotero.org/oauth/authorize?"),
      o, { stay_connected, notes }),
  finish: (o: Options) => call<Connection>("finish", connection, o),
  collections: (o: Options, start: number) =>
    call<Collections>(`collections?start=${start}`, (value) => connection(value) && Array.isArray(value.data), o, undefined, "GET"),
  batch: (o: Options, batch: Batch) =>
    call<SentPage>("batch", (page) => Array.isArray(page.data) && (page.after === null || Array.isArray(page.after))
      && typeof page.retry_after === "number", o, batch),
  /** Null means whichever there is. A named one that was replaced is refused with `zotero_connection_changed`. */
  disconnect: (o: Options, connection: string | null) =>
    call<Disconnected>("disconnect", (value) => typeof value.revoked === "boolean" && typeof value.remaining === "boolean",
      o, { connection }),
};
