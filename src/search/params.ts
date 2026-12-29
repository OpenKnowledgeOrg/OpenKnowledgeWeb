import type { Flow, SearchRequest } from "../api/types";

export const PAGE_SIZE = 10;
export const MAX_QUERY_LENGTH = 500;
/** The backend serves offset pages only while offset + limit <= 10,000. */
const MAX_RESULT_WINDOW = 10_000;
const MIN_YEAR = 1000;
const MAX_YEAR = 9999;

export type OpenAccessFilter = "any" | "yes" | "no";

/** Everything that defines a search. The URL fragment carries it, so every search can be linked. */
export interface SearchState {
  q: string;
  flow: Flow;
  yearFrom: number | null;
  yearTo: number | null;
  openAccess: OpenAccessFilter;
  offset: number;
  sort: "relevance" | "year_desc" | "citations_desc";
  citationMin: number | null;
  citationMax: number | null;
}

export const EMPTY_STATE: SearchState = {
  q: "",
  flow: "paper",
  yearFrom: null,
  yearTo: null,
  openAccess: "any",
  offset: 0,
  sort: "relevance",
  citationMin: null,
  citationMax: null,
};

function parseYear(raw: string | null): number | null {
  if (raw === null || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= MIN_YEAR && year <= MAX_YEAR ? year : null;
}

export function parseOffset(raw: string | null): number {
  if (raw === null || !/^\d{1,5}$/.test(raw)) return 0;
  const offset = Number(raw);
  return offset + PAGE_SIZE <= MAX_RESULT_WINDOW ? offset : 0;
}

/** Reads a search from a location's `hash`, dropping anything invalid. */
export function stateFromUrl(hash: string): SearchState {
  const params = new URLSearchParams(hash.slice(1));
  const q = (params.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const flow: Flow = params.get("flow") === "topic" ? "topic" : "paper";
  const sort = params.get("sort");
  const count = (key: string) => {
    const raw = params.get(key);
    return raw && /^\d{1,10}$/.test(raw) && Number(raw) <= 4294967295 ? Number(raw) : null;
  };
  const oa = params.get("open_access");
  let yearFrom = parseYear(params.get("year_from"));
  let yearTo = parseYear(params.get("year_to"));
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    yearFrom = null;
    yearTo = null;
  }
  let citationMin = count("citation_min");
  let citationMax = count("citation_max");
  if (citationMin !== null && citationMax !== null && citationMin > citationMax) {
    citationMin = null;
    citationMax = null;
  }
  return {
    q,
    flow,
    sort: sort === "year_desc" || sort === "citations_desc" ? sort : "relevance",
    citationMin,
    citationMax,
    yearFrom,
    yearTo,
    openAccess: oa === "true" ? "yes" : oa === "false" ? "no" : "any",
    offset: q ? parseOffset(params.get("offset")) : 0,
  };
}

function filters(state: SearchState): Omit<SearchRequest, "limit" | "offset"> {
  return {
    q: state.q,
    flow: state.flow,
    ...(state.sort !== "relevance" && { sort: state.sort }),
    ...(state.citationMin !== null && { citation_min: state.citationMin }),
    ...(state.citationMax !== null && { citation_max: state.citationMax }),
    ...(state.yearFrom !== null && { year_from: state.yearFrom }),
    ...(state.yearTo !== null && { year_to: state.yearTo }),
    ...(state.openAccess !== "any" && { open_access: state.openAccess === "yes" }),
  };
}

/** The fragment for the browser URL; empty when there is nothing to search. */
export function fragmentFromState(state: SearchState): string {
  if (!state.q) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters(state))) params.set(key, String(value));
  if (state.offset > 0) params.set("offset", String(state.offset));
  return `#${params.toString()}`;
}

/** The selected paper in a location's `hash`, apart from the search, which it does not change. */
export function paperFromUrl(hash: string): string | undefined {
  const id = new URLSearchParams(hash.slice(1)).get("paper");
  return id && /^\d{1,20}$/.test(id) ? id : undefined;
}

/** The same fragment with this paper selected, or none. */
export function withPaper(hash: string, id: string | undefined): string {
  const params = new URLSearchParams(hash.slice(1));
  if (id) params.set("paper", id);
  else params.delete("paper");
  return `#${params.toString()}`;
}

/** Where a graph starts: a paper's ID, or the results of the search that is in the same address. */
export type GraphScope = "results" | (string & {});

export function graphFromUrl(hash: string): GraphScope | undefined {
  const scope = new URLSearchParams(hash.slice(1)).get("graph");
  return scope && /^(results|\d{1,20})$/.test(scope) ? scope : undefined;
}

/** Null for the graph of a paper without a search. A graph of the results always has one, if only an empty one. */
export function searchFromUrl(hash: string): SearchState | null {
  const search = stateFromUrl(hash);
  return search.q || (graphFromUrl(hash) ?? "results") === "results" ? search : null;
}

/**
 * The address of a graph. It names the last search only if that is what the graph draws or if the page before it showed
 * the search, so that nobody shares one without seeing it.
 */
export function graphFragment(last: SearchState, scope: GraphScope, shown: boolean): string {
  const params = new URLSearchParams(shown || scope === "results" ? fragmentFromState(last).slice(1) : "");
  params.set("graph", scope);
  return `#${params.toString()}`;
}

export function searchRequest(state: SearchState): SearchRequest {
  return { ...filters(state), limit: PAGE_SIZE, offset: state.offset };
}

/** A saved search as a new search, checked like a link. */
export function stateFromRequest(request: SearchRequest): SearchState {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(request)) {
    if (key !== "limit" && key !== "offset" && value !== undefined && value !== null) params.set(key, String(value));
  }
  return stateFromUrl(`#${params.toString()}`);
}
