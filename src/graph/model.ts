import type { SearchState } from "../search/params";
import type { CorpusId, GraphEdge, GraphExploreResponse, GraphNode } from "../api/graphTypes";

/** What the page shows: one response, plus those of the papers explored from there. */
export interface PaperGraph {
  /** The papers it was opened with and those added by hand. */
  seeds: ReadonlySet<CorpusId>;
  papers: ReadonlyMap<CorpusId, GraphNode>;
  citations: ReadonlyMap<string, GraphEdge>;
  /** The server left out papers or citations. */
  cut: boolean;
}

/** More papers than this are neither readable nor quick to lay out. */
export const MAX_PAPERS = 1000;

export function graphFrom({ nodes, edges, provenance }: GraphExploreResponse): PaperGraph {
  return {
    seeds: new Set(nodes.filter((node) => node.hop === 0).map((node) => node.id)),
    papers: new Map(nodes.map((node) => [node.id, node])),
    citations: new Map(edges.map((edge) => [`${edge.citing}>${edge.cited}`, edge])),
    cut: provenance.nodes_truncated || provenance.edges_truncated,
  };
}

/**
 * Adds the papers around `from`, which is a new seed if the graph does not have it. Papers beyond MAX_PAPERS are left
 * out. Citations between papers that came with different responses are only known if one of them lists them.
 */
export function extend(graph: PaperGraph, response: GraphExploreResponse, from: CorpusId): { graph: PaperGraph; added: number } {
  const more = graphFrom(response);
  const base = graph.papers.get(from)?.hop;
  const papers = new Map(graph.papers);
  let full = false;
  // The paper itself comes first, so that it is there even if the others don't fit.
  for (const paper of [...more.papers.values()].sort((a, b) => a.hop - b.hop)) {
    if (papers.has(paper.id)) continue;
    if (papers.size < MAX_PAPERS) papers.set(paper.id, { ...paper, hop: (base ?? 0) + paper.hop });
    else full = true;
  }
  const citations = new Map(graph.citations);
  for (const [key, edge] of more.citations) {
    if (papers.has(edge.citing) && papers.has(edge.cited)) citations.set(key, edge);
  }
  const seeds = base === undefined ? new Set([...graph.seeds, ...more.seeds]) : graph.seeds;
  return {
    graph: { seeds, papers, citations, cut: graph.cut || more.cut || full },
    added: papers.size - graph.papers.size,
  };
}

type Limits = Pick<SearchState, "yearFrom" | "yearTo" | "citationMin" | "citationMax">;

/** The papers that the filters hide. Seeds stay, and a missing year or count is outside every range, as in the search. */
export function hiddenPapers(graph: PaperGraph, { yearFrom, yearTo, citationMin, citationMax }: Limits): Set<CorpusId> {
  const outside = (value: number | null, min: number | null, max: number | null) =>
    (min !== null || max !== null) && (value === null || value < (min ?? -Infinity) || value > (max ?? Infinity));
  return new Set([...graph.papers.values()]
    .filter(({ id, year, citation_count }) => !graph.seeds.has(id)
      && (outside(year, yearFrom, yearTo) || outside(citation_count, citationMin, citationMax)))
    .map(({ id }) => id));
}

/** At most `length` characters, cut at a word where possible. */
export function shorten(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > length / 2 ? space : undefined).trimEnd()}…`;
}

export const titleOf = (paper: Pick<GraphNode, "title">) => paper.title?.trim() || "Untitled paper";

export const nodeLabel = (paper: GraphNode) => shorten(titleOf(paper), 28) + (paper.year === null ? "" : ` (${paper.year})`);

/** Says in words what the lines show, seen from the paper the graph starts from. */
export function relation(graph: PaperGraph, id: CorpusId): string {
  if (graph.seeds.has(id)) return "Starting paper";
  const cited = [...graph.seeds].filter((seed) => graph.citations.has(`${seed}>${id}`));
  const citing = [...graph.seeds].filter((seed) => graph.citations.has(`${id}>${seed}`));
  const to = graph.seeds.size > 1 ? "a starting paper" : "the starting paper";
  if (cited.length && citing.length) return `Cites ${to} and is cited by ${cited.some((seed) => citing.includes(seed)) ? "it" : "another"}`;
  if (cited.length) return `Cited by ${to}`;
  if (citing.length) return `Cites ${to}`;
  const hop = graph.papers.get(id)?.hop ?? 0;
  return `${hop} hops away`;
}
