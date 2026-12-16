import { apiQuery, type SearchState } from "../search/params";
import { AccessDenied, sessionGet } from "../user";
import type { Paper, PaperDetail, SearchResponse } from "./types";

export class SearchError extends Error {
  constructor(
    readonly kind: "preview" | "access" | "unavailable" | "invalid" | "network" | "unexpected" | "stale",
    message: string,
  ) {
    super(message);
  }
}

async function read(path: string, signal: AbortSignal) {
  if (import.meta.env.MODE === "preview") {
    throw new SearchError("preview", "This preview isn’t connected to the paper index. Your query stays in this browser.");
  }
  try {
    return await sessionGet(path, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof AccessDenied) throw new SearchError("access", error.message);
    throw new SearchError("network", "Check your connection and try again.");
  }
}

export async function paperDetails(paper: Paper, snapshot: string | null, signal: AbortSignal): Promise<PaperDetail> {
  const response = await read(`/api/v1/papers/${encodeURIComponent(paper.id)}`, signal);
  if (response.status === 404 && (await response.json().catch(() => null))?.code === "paper_not_found") {
    throw new SearchError("stale", "This paper is no longer in the search index.");
  }
  if (!response.ok) throw new SearchError("unavailable", "Paper details are temporarily unavailable.");
  const detail: PaperDetail | null = await response.json().catch(() => null);
  if (detail?.id !== paper.id || !detail.ids || !detail.snapshot) {
    throw new SearchError("unexpected", "Could not verify the selected paper.");
  }
  if ((snapshot && snapshot !== detail.snapshot) || paper.release !== detail.release) {
    throw new SearchError("stale", "The search index has changed.");
  }
  return detail;
}

export async function searchPapers(state: SearchState, signal: AbortSignal): Promise<SearchResponse> {
  const response = await read(`/api/v1/papers?${apiQuery(state)}`, signal);
  if (response.status === 400) {
    const problem = await response.json().catch(() => null);
    throw new SearchError(
      "invalid",
      problem?.code === "invalid_identifier"
        ? "Enter an identifier after the prefix, for example pmid: followed by the publication number."
        : "Check the search terms and filters, then try again.",
    );
  }
  if (response.status === 429) {
    throw new SearchError("unavailable", "Search is busy. Try again in a moment.");
  }
  if (!response.ok) {
    throw new SearchError("unavailable", "Search is temporarily unavailable. Try again in a moment.");
  }
  // The app validates the full response against the shared v1 schema.
  const page: SearchResponse | null = await response.json().catch(() => null);
  if (!page?.meta || !Array.isArray(page.data)) {
    throw new SearchError("unexpected", "Search returned an unreadable response.");
  }
  return page;
}
