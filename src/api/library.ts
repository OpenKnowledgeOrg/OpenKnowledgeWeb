/** Wire types and calls for /api/v1/library. Keep in step with the backend contract. */
import { sameOrigin } from "../user";
import { readSession } from "../user/Session";
import { failed, referenceOf } from "./failures";
import type { PaperIds, SearchRequest } from "./types";

export const COLOURS = ["accent", "grey", "red", "orange", "yellow", "green", "blue", "pink"] as const;
export type Colour = (typeof COLOURS)[number];
export type ExportFormat = "bibtex" | "ris" | "csl-json";
export const MAX_NAME = 100;
export const MAX_NOTE = 20_000;
export const MAX_FILTER = 100;
export const PAGE = 20;

/** A paper as it was when it was saved. */
export interface Reference {
  id: string;
  ids: PaperIds;
  title: string | null;
  author_count: number | null;
  venue: string | null;
  year: number | null;
  authors: (string | null)[];
  /** In the order of `authors`, if the library knows them. */
  author_ids?: (string | null)[] | null;
  journal: string | null;
  volume: string | null;
  pages: string | null;
  publication_date: string | null;
  publication_types: string[];
}

export interface SavedPaper {
  paper: Reference;
  note: string;
  folders: string[];
  saved_at: string;
  /** Stored in a form that no longer fits: only the ID is known, and it can be removed. */
  outdated?: boolean;
}

export interface SavedPapers {
  data: SavedPaper[];
  meta: { total: number; limit: number; offset: number; next_offset: number | null };
}

export interface Folder {
  id: string;
  name: string;
  colour: Colour;
  paper_count: number;
  created_at: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  /** Null if it no longer fits the search. It can still be deleted. */
  request: SearchRequest | null;
  created_at: string;
}

export type LibraryErrorKind =
  "signed-out" | "unavailable" | "outage" | "busy" | "limit" | "exists" | "missing" | "invalid" | "network"
  | "note-changed" | "has-note" | "not-saved";

export class LibraryError extends Error {
  /**
   * `retry`: the same request may succeed later, after `wait` ms if the server said so.
   * `reference` finds an unexpected error in our log.
   * `stored`: the note the server has now, if it was changed elsewhere.
   */
  constructor(
    readonly kind: LibraryErrorKind, message: string, readonly retry = false, readonly wait?: number,
    readonly reference?: string, readonly stored?: string,
  ) {
    super(message);
  }
}

const ENDED = "Your session has ended. Sign in again to use your library.";
const UNREACHED = "We couldn’t reach the library. Check your connection and try again.";
const UNREADABLE = "The library sent an answer we couldn’t read. Try again in a moment.";

/** What the library refuses in a note: control characters other than line breaks and tabs. */
export const cleanNote = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");

/** `invalid` says what the library refused in this call; `smaller` how to make an export smaller. */
type Refusals = { limit?: string; invalid?: string; smaller?: string };
type Call = { signal: AbortSignal; csrf: string; body?: object; wait?: number; read?: boolean; broken?: string } & Refusals;

async function problem(response: Response, { limit = "", invalid = "Check what you entered and try again.", smaller = "" }: Refusals): Promise<LibraryError> {
  const body = await response.json().catch(() => null);
  const cut = body === null && /json/.test(response.headers.get("Content-Type") ?? "");
  const code = body?.code;
  const seconds = response.headers.get("Retry-After") ?? "";
  const wait = /^[1-9]\d{0,3}$/.test(seconds) ? Number(seconds) * 1000 : undefined;
  if (response.status === 401 || response.status === 403) {
    return new LibraryError("signed-out", ENDED);
  }
  // Rebuilding a too large export does not help, so these are not repeated.
  if (code === "export_too_large" || code === "export_timeout") {
    return new LibraryError("invalid", `This export is too large${code === "export_timeout" ? " to build in time" : ""}. ${smaller}`);
  }
  if (code === "library_unavailable") {
    return new LibraryError("unavailable", "The library isn’t available here.");
  }
  if (response.status === 429) return new LibraryError("busy", "The library is busy. Try again in a moment.", true, wait);
  if ([502, 503, 504].includes(response.status)) {
    return new LibraryError("outage", "The library is temporarily unavailable. Try again in a moment.", true, wait, failed(response));
  }
  // Without the rest of the refusal, its choices are unknown. The same request gets it again.
  // It is still a refusal: unlike after "network" or "outage", the change is not stored.
  const refused = response.status < 500;
  if (cut) return new LibraryError(refused ? "busy" : "outage", UNREADABLE, true, undefined, referenceOf(response));
  if (code === "limit_reached") return new LibraryError("limit", limit);
  if (code === "id_conflict") return new LibraryError("exists", "This was already saved differently. Reload the page to see what is stored.");
  if (code === "folder_exists") return new LibraryError("exists", "You already have a folder with that name.");
  if (code === "note_changed" && typeof body.note === "string") {
    return new LibraryError("note-changed", "This note was changed elsewhere.", false, undefined, undefined, body.note);
  }
  if (code === "has_note") return new LibraryError("has-note", "This paper has a note.");
  if (code === "paper_not_saved") return new LibraryError("not-saved", "This paper is no longer in your library.");
  if (code === "paper_not_found") return new LibraryError("missing", "This paper is no longer in the search index.");
  if (response.status === 404) return new LibraryError("missing", "That item no longer exists. The library has been reloaded.");
  if (response.status === 400 || response.status === 422) {
    return new LibraryError("invalid", invalid);
  }
  return new LibraryError(refused ? "invalid" : "outage", "The library is temporarily unavailable. Try again in a moment.", false, undefined, failed(response));
}

/**
 * One library call. A change carries the session's CSRF token. A refused session tells
 * the session check to look again, which reloads the page if the account changed.
 */
async function call(
  method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE",
  path: string,
  { signal, csrf, body, wait = 30_000, read = method === "GET", broken = UNREADABLE, ...refusals }: Call,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/library${path}`, {
      ...sameOrigin,
      method,
      // The timeout also covers reading the answer, such as a whole export.
      signal: AbortSignal.any([signal, AbortSignal.timeout(wait)]),
      headers: {
        Accept: "application/json, application/problem+json",
        ...(method !== "GET" && { "X-CSRF-Token": csrf }),
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new LibraryError("network", UNREACHED, true);
  }
  let switched = false;
  if (response.ok && read) {
    const answer = response;
    const content = await answer.blob().catch((error: unknown) => {
      if (signal.aborted) throw error;
      throw new LibraryError("network", broken, true, undefined, referenceOf(answer));
    });
    // Another tab may have switched the account before all of it was read.
    switched = await sessionToken(signal) !== csrf;
    response = new Response(content, response);
  }
  if (response.ok && !switched) return response;
  if ((switched || response.status === 401 || response.status === 403) && !signal.aborted) {
    window.dispatchEvent(new Event("session-denied"));
  }
  throw switched ? new LibraryError("signed-out", ENDED) : await problem(response, refusals);
}

/** The token of the session that the browser has now. It is another one after every sign-in. */
async function sessionToken(signal: AbortSignal) {
  const session = await readSession(AbortSignal.any([signal, AbortSignal.timeout(10_000)])).catch((error: unknown) => {
    if (signal.aborted) throw error;
    return null;
  });
  // A failed check says nothing about the account.
  if (!session) throw new LibraryError("network", UNREACHED, true);
  return session.csrf_token;
}

async function json<T>(answer: Promise<Response>, valid: (value: T) => boolean): Promise<T> {
  const response = await answer;
  // The answer broke off, but the change may be stored. The same request again is safe.
  const value: T = await response.json().catch(() => { throw new LibraryError("network", UNREADABLE, true, undefined, referenceOf(response)); });
  if (value === null || !valid(value)) throw new LibraryError("outage", UNREADABLE, false, undefined, referenceOf(response));
  return value;
}

const list = (value: { data?: unknown }) => Array.isArray(value.data);
const savedPaper = (value: SavedPaper) => typeof value.paper?.id === "string" && Array.isArray(value.folders);

type Options = { signal: AbortSignal; csrf: string };
const FOLDER_NAME = "Folder names need 1 to 100 characters on one line.";
const FILTER = "Filter with up to 100 characters on one line.";
const id = encodeURIComponent;

export const library = {
  /** The filter goes in a POST body, so that words of a note never appear in a URL or request log. */
  papers: (o: Options, folder: string | null, offset: number, q: string) =>
    json<SavedPapers>(
      q
        ? call("POST", "/papers/query", { ...o, body: { q, ...(folder && { folder }), limit: PAGE, offset }, invalid: FILTER, read: true })
        : call("GET", `/papers?limit=${PAGE}&offset=${offset}${folder ? `&folder=${id(folder)}` : ""}`, o),
      (page) => list(page) && typeof page.meta?.total === "number",
    ),
  /** A longer stretch of the list, to name papers that are known by ID only. */
  titles: (o: Options, folder: string | null, offset: number) =>
    json<SavedPapers>(call("GET", `/papers?limit=100&offset=${offset}${folder ? `&folder=${id(folder)}` : ""}`, o), list),
  /** Which of up to 100 papers are saved. */
  saved: (o: Options, ids: string[]) =>
    json<{ ids: string[] }>(call("POST", "/saved", { ...o, body: { ids }, read: true }), (value) => Array.isArray(value.ids)),
  save: (o: Options, paper: string) =>
    json(call("PUT", `/papers/${id(paper)}`, { ...o, limit: "Your library is full. Remove papers to save new ones." }), savedPaper),
  /** Refused if the paper has a note, unless that goes too. */
  remove: (o: Options, paper: string, discardNote: boolean) =>
    call("DELETE", `/papers/${id(paper)}${discardNote ? "?discard_note=true" : ""}`, o),
  /** Refused unless `previous` is the stored note, so that a change made elsewhere is not overwritten. */
  note: (o: Options, paper: string, note: string, previous: string) =>
    json(call("PUT", `/papers/${id(paper)}/note`, { ...o, body: { note, previous }, invalid: "The library couldn’t store this note as written. Shorten it or remove unusual characters." }), savedPaper),
  folders: (o: Options) => json<{ data: Folder[] }>(call("GET", "/folders", o), list),
  /** The ID is made here, so that a repeated request never creates a second folder. */
  createFolder: (o: Options, folder: string, name: string, colour: Colour) =>
    json<Folder>(
      call("POST", "/folders", { ...o, body: { id: folder, name, colour }, invalid: FOLDER_NAME, limit: "You have as many folders as the library allows. Delete one to add another." }),
      (folder) => typeof folder.id === "string",
    ),
  changeFolder: (o: Options, folder: string, change: { name?: string; colour?: Colour }) =>
    json<Folder>(call("PATCH", `/folders/${id(folder)}`, { ...o, body: change, invalid: FOLDER_NAME }), (f) => typeof f.id === "string"),
  deleteFolder: (o: Options, folder: string) => call("DELETE", `/folders/${id(folder)}`, o),
  file: (o: Options, folder: string, paper: string, inside: boolean) =>
    call(inside ? "PUT" : "DELETE", `/folders/${id(folder)}/papers/${id(paper)}`, o),
  searches: (o: Options) => json<{ data: SavedSearch[] }>(call("GET", "/searches", o), list),
  saveSearch: (o: Options, search: string, name: string, request: SearchRequest) =>
    json<SavedSearch>(
      call("POST", "/searches", { ...o, body: { id: search, name, request }, invalid: "The library couldn’t save this search. Its name needs 1 to 100 characters on one line.", limit: "You have as many saved searches as the library allows. Delete one to save another." }),
      (search) => typeof search.id === "string",
    ),
  deleteSearch: (o: Options, search: string) => call("DELETE", `/searches/${id(search)}`, o),
  export: async (o: Options, format: ExportFormat, folder: string | null, notes: boolean) => {
    const query = `format=${format}&notes=${notes}${folder ? `&folder=${id(folder)}` : ""}`;
    // The server builds for up to 20 s and sends for up to 40 s; its requests end after 60 s.
    const smaller = folder
      ? notes ? "Export it without notes." : "Move some of its papers into another folder and export each folder."
      : `Export one folder at a time${notes ? ", or without notes" : ""}.`;
    const response = await call("GET", `/export?${query}`, {
      ...o, wait: 65_000, smaller, broken: "The export stopped before it was complete. Nothing was downloaded. Try again.",
    });
    const name = /filename="([\w.-]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
    return { blob: await response.blob(), name: name ?? "openknowledge-library" };
  },
};
