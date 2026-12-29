import { searchRequest, type SearchState } from "../search/params";
import { AccessDenied, sessionFetch } from "../user";
import { failed, referenceOf } from "./failures";
import type { Paper, PaperDetail, Reference, Resolution, ResolveResponse, SearchRequest, SearchResponse } from "./types";

export class SearchError extends Error {
  constructor(
    readonly kind: "access" | "unavailable" | "invalid" | "network" | "unexpected" | "stale" | "missing",
    message: string,
    /** Finds an unexpected error in our log. */
    readonly reference?: string,
  ) {
    super(message);
  }
}

export function searchUnavailable(reference?: string) {
  return new SearchError("unavailable", "Search is temporarily unavailable. Try again in a moment.", reference);
}

export function busy(response: Response) {
  const seconds = response.headers.get("Retry-After") ?? "";
  const wait = !/^[1-9]\d{0,4}$/.test(seconds) ? "a moment" : seconds === "1" ? "1 second" : `${seconds} seconds`;
  return new SearchError("unavailable", `Search is busy. Try again in ${wait}.`);
}

export async function read(path: string, signal: AbortSignal, body?: SearchRequest | { references: Reference[] }) {
  try {
    return await sessionFetch(path, signal, body);
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof AccessDenied) throw new SearchError("access", error.message, error.reference);
    throw new SearchError("network", "Check your connection and try again.");
  }
}

/** Without a release or snapshot, any version of the index will do. */
export async function paperDetails(paper: Pick<Paper, "id"> & Partial<Pick<Paper, "release">>, snapshot: string | null, signal: AbortSignal): Promise<PaperDetail> {
  const response = await read(`/api/v1/papers/${encodeURIComponent(paper.id)}`, signal);
  if (response.status === 404 && (await response.json().catch(() => null))?.code === "paper_not_found") {
    throw new SearchError("stale", "This paper is no longer in the search index.");
  }
  if (response.status === 429) throw busy(response);
  if (!response.ok) throw new SearchError("unavailable", "Paper details are temporarily unavailable.", failed(response));
  const detail: PaperDetail | null = await response.json().catch(() => null);
  if (detail?.id !== paper.id || !detail.ids || !detail.snapshot) {
    throw new SearchError("unexpected", "Could not verify the selected paper.", referenceOf(response));
  }
  if ((snapshot && snapshot !== detail.snapshot) || (paper.release !== undefined && paper.release !== detail.release)) {
    throw new SearchError("stale", "The search index has changed.");
  }
  return detail;
}

export async function searchPapers(state: SearchState, signal: AbortSignal): Promise<SearchResponse> {
  const response = await read("/api/v1/papers", signal, searchRequest(state));
  if (response.status === 400) {
    const problem = await response.json().catch(() => null);
    throw new SearchError(
      "invalid",
      problem?.code === "invalid_identifier"
        ? "Enter an identifier after the prefix, for example pmid: followed by the publication number."
        : "Check the search terms and filters, then try again.",
    );
  }
  if (response.status === 429) throw busy(response);
  if (response.status === 504) {
    throw new SearchError("unavailable", "This search took too long. Try again or change your search terms.", failed(response));
  }
  if (!response.ok) throw searchUnavailable(failed(response));
  // The app validates the full response against the shared v1 schema.
  const page: SearchResponse | null = await response.json().catch(() => null);
  if (!page?.meta || !Array.isArray(page.data)) {
    throw new SearchError("unexpected", "Search returned an unreadable response.", referenceOf(response));
  }
  return page;
}

/** Sent a few references at a time, as the server takes at most this many. */
export const RESOLVE_BATCH = 25;

export class Busy extends SearchError {
  constructor(readonly seconds: number) {
    super("unavailable", "Matching is busy.");
  }
}

/** The server has no matching, or something other than the app answers. */
export class NotAvailable extends SearchError {
  constructor() {
    super("unavailable", "Matching references isn’t available here.");
  }
}

// Longer than the server takes for a batch (up to 17 s), including its wait for the place (15 s).
const RESOLVE_SECONDS = 40;
const STATUSES = new Set(["matched", "uncertain", "not_found", "not_checked"]);

/** Each answer has a known status and papers with IDs, so the dialog can show it. */
function readable(answer: Resolution | undefined) {
  const papers = answer?.papers;
  return !!answer && STATUSES.has(answer.status) && Array.isArray(papers)
    && papers.every((paper) => typeof paper?.id === "string" && paper.id !== "")
    && (answer.status === "matched" || answer.status === "uncertain" ? papers.length > 0 : true);
}

export async function resolveReferences(references: Reference[], signal: AbortSignal): Promise<ResolveResponse> {
  // Gives up on an answer that does not come, without ending the import that ``signal`` belongs to.
  const timed = new AbortController();
  const timer = setTimeout(() => timed.abort(new DOMException("Matching took too long.", "TimeoutError")), RESOLVE_SECONDS * 1000);
  const stop = () => timed.abort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  try {
    const response = await read("/api/v1/papers/resolve", timed.signal, { references });
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      throw new Busy(Number.isInteger(seconds) && seconds > 0 ? Math.min(seconds, 60) : 5);
    }
    if (response.status === 400 || response.status === 413) throw new SearchError("invalid", "Some references could not be read by the server.");
    if (response.status === 404 || response.status === 405) throw new NotAvailable();
    if (!response.ok) throw new SearchError("unavailable", "Matching is temporarily unavailable.", failed(response));
    if (!response.headers.get("content-type")?.includes("json")) throw new NotAvailable();
    const result: ResolveResponse | null = await response.json().catch(() => null);
    if (timed.signal.aborted && !signal.aborted) throw timed.signal.reason;
    if (!Array.isArray(result?.data) || result.data.length !== references.length || !result.data.every(readable)) {
      throw new SearchError("unexpected", "Matching returned an unreadable response.", referenceOf(response));
    }
    return result;
  } catch (error) {
    if (!signal.aborted && timed.signal.aborted) throw new SearchError("unavailable", "Matching took too long.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
