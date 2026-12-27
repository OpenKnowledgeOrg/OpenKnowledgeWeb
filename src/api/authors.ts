import { busy, read, SearchError } from "./client";
import { failed, referenceOf } from "./failures";
import type { Paper } from "./types";

export type AuthorSort = "citations" | "year";
export const AUTHOR_PAGE_SIZE = 10;
const idPattern = /^\d{1,12}$/;

export interface Author {
  name: string;
  /** Semantic Scholar's author ID, or null if it is unknown. */
  id: string | null;
}

/** `GET /api/v1/authors/{id}`. The totals, years, fields and venues come only with the first page, if they are ready in time. */
export interface AuthorPage {
  id: string;
  name: string | null;
  names: string[];
  paper_count: number;
  citation_count: number | null;
  first_year: number | null;
  last_year: number | null;
  years: { year: number; count: number }[];
  fields: string[];
  venues: string[];
  papers: Paper[];
  meta: { limit: number; offset: number; next_offset: number | null; snapshot: string | null };
}

export const isAuthorId = (id: unknown): id is string => typeof id === "string" && idPattern.test(id);

/** Names with their IDs. Without IDs, or if the two lists don't match, every ID is null. */
export function withIds(names: (string | null)[], ids: (string | null)[] | null | undefined): Author[] {
  const known = ids?.length === names.length ? ids : [];
  return names.map((name, i) => ({ name: name || "Unnamed author", id: isAuthorId(known[i]) ? known[i] : null }));
}

export async function authorPage(id: string, sort: AuthorSort, offset: number, signal: AbortSignal): Promise<AuthorPage> {
  const response = await read(`/api/v1/authors/${id}?sort=${sort}&offset=${offset}&limit=${AUTHOR_PAGE_SIZE}`, signal);
  if (response.status === 404) {
    const problem = await response.json().catch(() => null);
    throw problem?.code === "author_not_found"
      ? new SearchError("missing", "OpenKnowledge has no papers under this author ID.")
      : new SearchError("unavailable", "Author pages aren’t available here.");
  }
  if (response.status === 400) throw new SearchError("invalid", "This page of papers can’t be shown.");
  if (response.status === 429) throw busy(response);
  if (!response.ok) throw new SearchError("unavailable", "Author pages are temporarily unavailable. Try again in a moment.", failed(response));
  const page: AuthorPage | null = await response.json().catch(() => null);
  if (page?.id !== id || !page.meta || ![page.papers, page.names, page.years, page.fields, page.venues].every(Array.isArray)) {
    throw new SearchError("unexpected", "The server sent an author page we couldn’t read.", referenceOf(response));
  }
  return page;
}
