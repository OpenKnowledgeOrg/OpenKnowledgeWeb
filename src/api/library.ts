/** Wire types and calls for /api/v1/library. Keep in step with the backend contract. */
import { sameOrigin } from "../user";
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
  "signed-out" | "unavailable" | "outage" | "busy" | "limit" | "exists" | "missing" | "invalid" | "network";

export class LibraryError extends Error {
  /** `retry`: the same request may succeed later, after `wait` ms if the server said so. */
  constructor(readonly kind: LibraryErrorKind, message: string, readonly retry = false, readonly wait?: number) {
    super(message);
  }
}

const UNREADABLE = new LibraryError("outage", "The library sent an answer we couldn’t read. Try again in a moment.");

/** What the library refuses in a note: control characters other than line breaks and tabs. */
export const cleanNote = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");

/** `invalid` says what the library refused in this call; `smaller` how to make an export smaller. */
type Refusals = { limit?: string; invalid?: string; smaller?: string };

async function problem(response: Response, { limit = "", invalid = "Check what you entered and try again.", smaller = "" }: Refusals): Promise<LibraryError> {
  const code = (await response.json().catch(() => null))?.code;
  const seconds = response.headers.get("Retry-After") ?? "";
  const wait = /^[1-9]\d{0,3}$/.test(seconds) ? Number(seconds) * 1000 : undefined;
  if (response.status === 401 || response.status === 403) {
    return new LibraryError("signed-out", "Your session has ended. Sign in again to use your library.");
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
    return new LibraryError("outage", "The library is temporarily unavailable. Try again in a moment.", true, wait);
  }
  if (code === "limit_reached") return new LibraryError("limit", limit);
  if (code === "id_conflict") return new LibraryError("exists", "This was already saved differently. Reload the page to see what is stored.");
  if (code === "folder_exists") return new LibraryError("exists", "You already have a folder with that name.");
  if (code === "paper_not_found") return new LibraryError("missing", "This paper is no longer in the search index.");
  if (response.status === 404) return new LibraryError("missing", "That item no longer exists. The library has been reloaded.");
  if (response.status === 400 || response.status === 422) {
    return new LibraryError("invalid", invalid);
  }
  return new LibraryError("outage", "The library is temporarily unavailable. Try again in a moment.");
}

/**
 * One library call. A change carries the session's CSRF token. A refused session tells
 * the session check to look again, which reloads the page if the account changed.
 */
async function call(
  method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE",
  path: string,
  { signal, csrf, body, wait = 30_000, ...refusals }: { signal: AbortSignal; csrf: string; body?: object; wait?: number } & Refusals,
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
    throw new LibraryError("network", "We couldn’t reach the library. Check your connection and try again.", true);
  }
  if (response.ok) return response;
  if ((response.status === 401 || response.status === 403) && !signal.aborted) {
    window.dispatchEvent(new Event("session-denied"));
  }
  throw await problem(response, refusals);
}

async function json<T>(response: Promise<Response>, valid: (value: T) => boolean): Promise<T> {
  const value: T | null = await (await response).json().catch(() => null);
  if (value === null || !valid(value)) throw UNREADABLE;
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
        ? call("POST", "/papers/query", { ...o, body: { q, ...(folder && { folder }), limit: PAGE, offset }, invalid: FILTER })
        : call("GET", `/papers?limit=${PAGE}&offset=${offset}${folder ? `&folder=${id(folder)}` : ""}`, o),
      (page) => list(page) && typeof page.meta?.total === "number",
    ),
  /** Which of up to 100 papers are saved. */
  saved: (o: Options, ids: string[]) =>
    json<{ ids: string[] }>(call("POST", "/saved", { ...o, body: { ids } }), (value) => Array.isArray(value.ids)),
  save: (o: Options, paper: string) =>
    json(call("PUT", `/papers/${id(paper)}`, { ...o, limit: "Your library is full. Remove papers to save new ones." }), savedPaper),
  remove: (o: Options, paper: string) => call("DELETE", `/papers/${id(paper)}`, o),
  note: (o: Options, paper: string, note: string) =>
    json(call("PUT", `/papers/${id(paper)}/note`, { ...o, body: { note }, invalid: "The library couldn’t store this note as written. Shorten it or remove unusual characters." }), savedPaper),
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
    const response = await call("GET", `/export?${query}`, { ...o, wait: 65_000, smaller });
    const name = /filename="([\w.-]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
    // A connection that breaks while the file arrives fails here, so a partial file is never saved.
    const blob = await response.blob().catch((error: unknown) => {
      if (o.signal.aborted) throw error;
      throw new LibraryError("network", "The export stopped before it was complete. Nothing was downloaded. Try again.");
    });
    return { blob, name: name ?? "openknowledge-library" };
  },
};
