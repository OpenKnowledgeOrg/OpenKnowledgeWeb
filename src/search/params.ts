import type { Flow } from "../api/types";

export const PAGE_SIZE = 10;
export const MAX_QUERY_LENGTH = 500;
/** The backend serves offset pages only while offset + limit <= 10,000. */
export const MAX_RESULT_WINDOW = 10_000;
const MIN_YEAR = 1000;
const MAX_YEAR = 9999;

export type OpenAccessFilter = "any" | "yes" | "no";

/** Everything that defines a search. The URL carries it, so every search can be linked. */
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

function parseOffset(raw: string | null): number {
  if (raw === null || !/^\d{1,5}$/.test(raw)) return 0;
  const offset = Number(raw);
  return offset + PAGE_SIZE <= MAX_RESULT_WINDOW ? offset : 0;
}

/** Reads a search from a location's query string, dropping anything invalid. */
export function stateFromUrl(search: string): SearchState {
  const params = new URLSearchParams(search);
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

function filterParams(state: SearchState): URLSearchParams {
  const params = new URLSearchParams({ q: state.q, flow: state.flow });
  if (state.sort !== "relevance") params.set("sort", state.sort);
  if (state.citationMin !== null) params.set("citation_min", String(state.citationMin));
  if (state.citationMax !== null) params.set("citation_max", String(state.citationMax));
  if (state.yearFrom !== null) params.set("year_from", String(state.yearFrom));
  if (state.yearTo !== null) params.set("year_to", String(state.yearTo));
  if (state.openAccess !== "any") params.set("open_access", state.openAccess === "yes" ? "true" : "false");
  return params;
}

/** The query string for the browser URL; empty when there is nothing to search. */
export function urlFromState(state: SearchState): string {
  if (!state.q) return "";
  const params = filterParams(state);
  if (state.offset > 0) params.set("offset", String(state.offset));
  return `?${params.toString()}`;
}

/** The query string for `GET /api/v1/papers`. */
export function apiQuery(state: SearchState): string {
  const params = filterParams(state);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(state.offset));
  return params.toString();
}
