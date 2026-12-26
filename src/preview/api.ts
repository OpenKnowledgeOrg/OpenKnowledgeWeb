/**
 * Answers `/api/v1` with example data in a preview build, which has no backend. A new endpoint needs an
 * answer here, or the preview shows its error message. Changes stay in this browser tab.
 */
import type { AuthorPage } from "../api/authors";
import type { Folder, SavedPaper, SavedSearch } from "../api/library";
import type { Paper, PaperDetail, Reference, Resolution, SearchRequest, SearchResponse } from "../api/types";
import { PAPERS } from "./papers";

const API = "/api/v1";
const STORE = "ok-preview";
const SNAPSHOT = "example";

interface State {
  signedIn: boolean;
  papers: SavedPaper[];
  folders: Folder[];
  searches: SavedSearch[];
}

interface Call {
  /** The IDs in the path, in order. */
  ids: string[];
  query: URLSearchParams;
  body: any;
}

const now = () => new Date().toISOString();
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const problem = (status: number, code: string) => Response.json({ code }, { status });
const without = <T>(list: T[], item: T) => list.filter((other) => other !== item);

function saved({ id, ids, title, author_count, venue, year, authors }: Paper): SavedPaper {
  return {
    paper: {
      id, ids, title, author_count, venue, year, authors: authors ?? [],
      journal: venue, volume: null, pages: null, publication_date: null, publication_types: [],
    },
    note: "", folders: [], saved_at: now(),
  };
}

function firstState(): State {
  const folder = { id: "00000000-0000-4000-8000-000000000001", name: "Example folder", colour: "blue", paper_count: 0, created_at: now() } as const;
  const papers = PAPERS.slice(0, 3).map(saved);
  papers[0]!.folders = [folder.id];
  papers[1]!.note = "An example note.";
  return { signedIn: true, papers, folders: [folder], searches: [] };
}

/**
 * A browser can refuse storage. The state then lasts until the page goes away.
 * An open tab may hold the state of an older build, which lacks what was added since.
 */
function restore(): State {
  try {
    return { ...firstState(), ...JSON.parse(sessionStorage.getItem(STORE)!) };
  } catch {
    return firstState();
  }
}

let state: State;

function keep() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    // Kept in memory only.
  }
}

/** An identifier in the query finds its paper, else any word does. The import links to papers by corpus ID. */
function search(request: SearchRequest): SearchResponse {
  const words = plain(request.q).split(" ");
  const text = request.q.toLowerCase();
  const corpus = /^corpusid:(\d+)$/.exec(text.trim())?.[1];
  const within = (value: number | null, min?: number, max?: number) =>
    (min === undefined || (value !== null && value >= min)) && (max === undefined || (value !== null && value <= max));
  const named = PAPERS.filter((paper) => corpus
    ? paper.id === corpus
    : Object.values(paper.ids).some((id) => id && text.includes(id.toLowerCase())));
  const matches = corpus || named.length ? named : PAPERS.filter((paper) => {
    const known = plain([paper.title, paper.venue, ...(paper.authors ?? [])].join(" ")).split(" ");
    return words.some((word) => known.includes(word));
  });
  const found = matches.filter((paper) =>
    within(paper.year, request.year_from, request.year_to)
    && within(paper.citation_count, request.citation_min, request.citation_max)
    && (request.open_access === undefined || paper.open_access === request.open_access));
  if (request.sort === "year_desc") found.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  if (request.sort === "citations_desc") found.sort((a, b) => (b.citation_count ?? 0) - (a.citation_count ?? 0));
  const { flow, limit, offset } = request;
  const next = offset + limit;
  return {
    data: found.slice(offset, next),
    meta: {
      flow, interpretation: corpus ? "corpusid" : flow, total: found.length, total_relation: "eq", limit, offset,
      next_offset: next < found.length ? next : null, snapshot: SNAPSHOT,
    },
    links: {},
  };
}

function resolve({ doi, arxiv, title }: Reference): Resolution {
  const same = (key: "doi" | "arxiv", value?: string) =>
    value ? PAPERS.filter((paper) => paper.ids[key]?.toLowerCase() === value.toLowerCase()) : [];
  for (const [by, papers] of [["doi", same("doi", doi)], ["arxiv", same("arxiv", arxiv?.replace(/v\d+$/i, ""))]] as const) {
    if (papers.length) return { status: "matched", by, papers };
  }
  const papers = title ? PAPERS.filter((paper) => plain(paper.title ?? "") === plain(title)) : [];
  return papers.length ? { status: "uncertain", by: "title", papers } : { status: "not_found", by: null, papers: [] };
}

function savedPapers(folder: string | null | undefined, q: string, limit: number, offset: number) {
  const found = state.papers.filter((entry) =>
    (!folder || entry.folders.includes(folder)) && plain([entry.paper.title, ...entry.paper.authors, entry.note].join(" ")).includes(plain(q)));
  const next = offset + limit;
  return {
    data: found.slice(offset, next),
    meta: { total: found.length, limit, offset, next_offset: next < found.length ? next : null },
  };
}

/** Only the made-up authors have a page. */
function author(id: string, limit: number, offset: number): AuthorPage | Response {
  const papers = PAPERS.filter((paper) => paper.author_ids?.includes(id));
  const { authors, author_ids } = papers[0] ?? {};
  const name = authors?.[author_ids?.indexOf(id) ?? -1];
  if (!name) return problem(404, "author_not_found");
  const years = papers.flatMap(({ year }) => year ?? []);
  const next = offset + limit;
  return {
    id, name, names: [name], paper_count: papers.length,
    citation_count: papers.reduce((sum, paper) => sum + (paper.citation_count ?? 0), 0),
    first_year: Math.min(...years), last_year: Math.max(...years),
    years: [...new Set(years)].sort().map((year) => ({ year, count: years.filter((other) => other === year).length })),
    fields: [], venues: [...new Set(papers.flatMap(({ venue }) => venue ?? []))],
    papers: papers.slice(offset, next),
    meta: { limit, offset, next_offset: next < papers.length ? next : null, snapshot: SNAPSHOT },
  };
}

const entry = (id?: string) => state.papers.find(({ paper }) => paper.id === id);
const folder = (id?: string) => state.folders.find((item) => item.id === id);
const counted = (item: Folder): Folder =>
  ({ ...item, paper_count: state.papers.filter(({ folders }) => folders.includes(item.id)).length });

/** Undefined becomes an empty answer, null a 404. */
const library: Record<string, (call: Call) => unknown> = {
  "GET /papers": ({ query }) => savedPapers(query.get("folder"), "", Number(query.get("limit")), Number(query.get("offset"))),
  "POST /papers/query": ({ body }) => savedPapers(body.folder, body.q, body.limit, body.offset),
  "POST /saved": ({ body }) => ({ ids: body.ids.filter(entry) }),
  "PUT /papers/:id": ({ ids: [id] }) => {
    const paper = PAPERS.find((item) => item.id === id);
    if (!paper) return problem(404, "paper_not_found");
    if (!entry(id)) state.papers.unshift(saved(paper));
    return entry(id);
  },
  "DELETE /papers/:id": ({ ids: [id] }) => {
    state.papers = state.papers.filter(({ paper }) => paper.id !== id);
  },
  "PUT /papers/:id/note": ({ ids: [id], body }) => {
    const item = entry(id);
    return item ? Object.assign(item, { note: body.note }) : null;
  },
  "GET /folders": () => ({ data: state.folders.map(counted) }),
  "POST /folders": ({ body }) => {
    if (state.folders.some(({ id, name }) => id !== body.id && name === body.name)) return problem(409, "folder_exists");
    if (!folder(body.id)) state.folders.push({ ...body, paper_count: 0, created_at: now() });
    return folder(body.id);
  },
  "PATCH /folders/:id": ({ ids: [id], body }) => {
    const item = folder(id);
    return item ? counted(Object.assign(item, body)) : null;
  },
  "DELETE /folders/:id": ({ ids: [id] }) => {
    state.folders = state.folders.filter((item) => item.id !== id);
    for (const item of state.papers) item.folders = without(item.folders, id!);
  },
  "PUT /folders/:id/papers/:id": ({ ids: [id, paper] }) => {
    const item = entry(paper);
    if (!item || !folder(id)) return null;
    item.folders = [...without(item.folders, id!), id!];
  },
  "DELETE /folders/:id/papers/:id": ({ ids: [id, paper] }) => {
    const item = entry(paper);
    if (item) item.folders = without(item.folders, id!);
  },
  "GET /searches": () => ({ data: state.searches }),
  "POST /searches": ({ body }) => {
    if (!state.searches.some(({ id }) => id === body.id)) state.searches.unshift({ ...body, created_at: now() });
    return state.searches.find(({ id }) => id === body.id);
  },
  "DELETE /searches/:id": ({ ids: [id] }) => {
    state.searches = state.searches.filter((item) => item.id !== id);
  },
  "GET /export": ({ query }) => new Response("This is a preview. The real file holds the saved papers.\n", {
    headers: { "Content-Disposition": `attachment; filename="preview-${query.get("format")}.txt"` },
  }),
};

const api: Record<string, (call: Call) => unknown> = {
  "GET /session": () => ({
    mode: "workos", public_search: true, authenticated: state.signedIn, csrf_token: state.signedIn ? "example" : null,
  }),
  "POST /auth/logout": () => {
    state.signedIn = false;
    return { redirect_url: import.meta.env.BASE_URL };
  },
  "POST /papers": ({ body }) => search(body),
  "GET /papers/:id": ({ ids: [id] }) => {
    const paper = PAPERS.find((item) => item.id === id);
    if (!paper) return problem(404, "paper_not_found");
    return { ...paper, snapshot: SNAPSHOT, abstract_truncated: false, tldr_truncated: false } satisfies PaperDetail;
  },
  "GET /authors/:id": ({ ids: [id], query }) => author(id!, Number(query.get("limit")), Number(query.get("offset"))),
  "POST /papers/resolve": ({ body }) => ({ data: body.references.map(resolve), snapshot: SNAPSHOT }),
};
for (const [route, answer] of Object.entries(library)) {
  api[route.replace(" ", " /library")] = (call) => (state.signedIn ? answer(call) : problem(401, "access_denied"));
}

function answer(method: string, url: URL, body: unknown): Response {
  const ids: string[] = [];
  const path = url.pathname.slice(API.length).replace(/\/(\d+|[\da-f]{8}-[\da-f-]{27})(?=\/|$)/g, (_, id: string) => {
    ids.push(id);
    return "/:id";
  });
  const route = api[`${method} ${path}`];
  const result = route ? route({ ids, query: url.searchParams, body }) : null;
  keep();
  if (result instanceof Response) return result;
  if (result === null) return problem(404, "not_found");
  return result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
}

export function installPreview() {
  state = restore();
  // Signing in loads a page that only the backend has.
  window.navigation?.addEventListener("navigate", (event) => {
    const { pathname, searchParams } = new URL(event.destination.url);
    if (pathname !== `${API}/auth/login`) return;
    event.preventDefault();
    state.signedIn = true;
    keep();
    location.replace(import.meta.env.BASE_URL + (searchParams.has("library") ? "library/" : ""));
  });
  const send = window.fetch;
  window.fetch = async (input, init) => {
    const url = new URL(String(input), document.baseURI);
    if (!url.pathname.startsWith(`${API}/`)) return send(input, init);
    // Long enough to see that something loads.
    await new Promise((done) => setTimeout(done, 200));
    init?.signal?.throwIfAborted();
    return answer(init?.method ?? "GET", url, typeof init?.body === "string" ? JSON.parse(init.body) : null);
  };
}
