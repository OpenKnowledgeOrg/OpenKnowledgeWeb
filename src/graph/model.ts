import type { SearchState } from "../search/params";
import type {
  ClusterLayer,
  ClusterSummary,
  CorpusId,
  GraphEdge,
  GraphExploreResponse,
  GraphNode,
} from "../api/graphTypes";
import { isScored } from "./score";

/** Identifies one cluster inside a `PaperGraph`'s nested hierarchy. */
export interface ClusterRef {
  depth: number;
  clusterId: number;
}

/** What the page shows: one response, plus those of the papers explored from there. */
export interface PaperGraph {
  /** The papers it was opened with and those added by hand. */
  seeds: ReadonlySet<CorpusId>;
  /** The papers of the first answer that had any. Only their scores can be compared. */
  first: ReadonlySet<CorpusId>;
  papers: ReadonlyMap<CorpusId, GraphNode>;
  citations: ReadonlyMap<string, GraphEdge>;
  /** Nested cluster layers from the authoritative clustering response (coarsest first). */
  hierarchy: readonly ClusterLayer[];
  /** Model that generated LLM labels, or null when only deterministic c-TF-IDF labels are shown. */
  namingModel: string | null;
  /** The server left out papers or citations. */
  cut: boolean;
  /** How many papers the last answer around a paper had, for those that the server cut there. */
  reached: ReadonlyMap<CorpusId, number>;
}

/** More papers than this are neither readable nor quick to lay out. */
export const MAX_PAPERS = 1000;
const MORE = 100;

export function graphFrom({ nodes, edges, provenance, hierarchy = [] }: GraphExploreResponse): PaperGraph {
  const seeds = nodes.filter((node) => node.hop === 0).map((node) => node.id);
  return {
    seeds: new Set(seeds),
    first: new Set(nodes.map((node) => node.id)),
    papers: new Map(nodes.map((node) => [node.id, node])),
    citations: new Map(edges.map((edge) => [`${edge.citing}>${edge.cited}`, edge])),
    hierarchy,
    namingModel: provenance.naming_model ?? null,
    cut: provenance.nodes_truncated || provenance.edges_truncated,
    // With several seeds, nobody knows whose papers are missing.
    reached: new Map(provenance.nodes_truncated && seeds.length === 1 ? [[seeds[0]!, nodes.filter(({ hop }) => hop < 2).length]] : []),
  };
}

/**
 * How many papers to ask for around one. A cut answer always has the same papers, so those that are there already must
 * not use up the room for new ones. MAX_PAPERS keeps this far below what the server allows.
 */
export function roomFor(graph: PaperGraph, id: CorpusId): number {
  const shown = [...graph.citations.values()].filter(({ citing, cited }) => citing === id || cited === id).length;
  // Citations can be cut too, so they alone can be too few.
  return MORE + Math.max(shown, graph.reached.get(id) ?? 0);
}

/**
 * Adds the papers around `from`, which is a new seed if the graph does not have it. Papers beyond MAX_PAPERS are left
 * out. Citations between papers that came with different responses are only known if one of them lists them.
 *
 * Expansion preserves the existing cluster hierarchy rather than merging incompatible local cluster IDs from the
 * incremental response; newly added papers receive an empty `cluster_path` until a fresh graph is clustered.
 */
export function extend(graph: PaperGraph, response: GraphExploreResponse, from: CorpusId): { graph: PaperGraph; added: number } {
  const more = graphFrom(response);
  const keepExistingHierarchy = graph.papers.size > 0;
  const base = graph.papers.get(from)?.hop;
  const papers = new Map(graph.papers);
  let full = false;
  // The paper itself comes first, so that it is there even if the others don't fit.
  for (const paper of [...more.papers.values()].sort((a, b) => a.hop - b.hop)) {
    const known = papers.get(paper.id);
    const hop = (base ?? 0) + paper.hop;
    if (known) {
      papers.set(paper.id, { ...paper, ...known, hop: Math.min(hop, known.hop) });
    } else if (papers.size < MAX_PAPERS) {
      papers.set(paper.id, {
        ...paper,
        hop,
        cluster_path: keepExistingHierarchy ? [] : paper.cluster_path,
      });
    } else {
      full = true;
    }
  }
  const citations = new Map(graph.citations);
  for (const [key, edge] of more.citations) {
    if (papers.has(edge.citing) && papers.has(edge.cited)) citations.set(key, edge);
  }
  // New citations can also bring other papers closer. Where they are missing, the server's distance stays.
  for (let closer = true; closer;) {
    closer = false;
    for (const { citing, cited } of citations.values()) {
      for (const [source, target] of [[citing, cited], [cited, citing]] as const) {
        const hop = papers.get(source)!.hop + 1;
        const paper = papers.get(target)!;
        if (hop < paper.hop) {
          papers.set(target, { ...paper, hop });
          closer = true;
        }
      }
    }
  }
  const seeds = base === undefined ? new Set([...graph.seeds, ...more.seeds]) : graph.seeds;
  return {
    graph: {
      seeds,
      first: graph.papers.size ? graph.first : new Set(papers.keys()),
      papers,
      citations,
      hierarchy: keepExistingHierarchy ? graph.hierarchy : more.hierarchy,
      namingModel: keepExistingHierarchy ? graph.namingModel : more.namingModel,
      cut: graph.cut || more.cut || full,
      reached: new Map([...graph.reached, ...more.reached]),
    },
    added: papers.size - graph.papers.size,
  };
}

export interface ClusterBranch {
  ref: ClusterRef;
  cluster: ClusterSummary;
}

interface ClusterIndex {
  byKey: ReadonlyMap<string, ClusterSummary>;
  children: ReadonlyMap<string, readonly ClusterBranch[]>;
  parent: ReadonlyMap<string, ClusterRef>;
  /** Maps any raw cluster ref (including skipped single-child wrappers) to its deepest displayed ref. */
  displayed: ReadonlyMap<string, ClusterRef>;
  /** 1 to 8 for the largest top-level clusters, by `cluster_id`. */
  colors: ReadonlyMap<number, number>;
}

const clusterKey = (depth: number, clusterId: number) => `${depth}:${clusterId}`;
const indexCache = new WeakMap<readonly ClusterLayer[], ClusterIndex>();

/** Precomputes O(1) cluster lookups, displayed child branches, parents, and wrapper mappings once per hierarchy. */
function indexHierarchy(hierarchy: readonly ClusterLayer[]): ClusterIndex {
  const cached = indexCache.get(hierarchy);
  if (cached) return cached;

  const byKey = new Map<string, ClusterSummary>();
  const rawChildren = new Map<string, ClusterBranch[]>();
  for (let depth = 0; depth < hierarchy.length; depth++) {
    const layer = hierarchy[depth]!;
    for (const cluster of layer.clusters) {
      const ref: ClusterRef = { depth, clusterId: cluster.cluster_id };
      byKey.set(clusterKey(depth, cluster.cluster_id), cluster);
      if (depth > 0 && cluster.parent_id !== null) {
        const parentKey = clusterKey(depth - 1, cluster.parent_id);
        let list = rawChildren.get(parentKey);
        if (!list) {
          list = [];
          rawChildren.set(parentKey, list);
        }
        list.push({ ref, cluster });
      }
    }
  }

  const children = new Map<string, ClusterBranch[]>();
  const parent = new Map<string, ClusterRef>();
  const displayed = new Map<string, ClusterRef>();

  function walk(nodeRef: ClusterRef) {
    const nodeKey = clusterKey(nodeRef.depth, nodeRef.clusterId);
    displayed.set(nodeKey, nodeRef);
    let curKey = nodeKey;
    while (true) {
      const kids = rawChildren.get(curKey);
      if (!kids || kids.length === 0) {
        children.set(nodeKey, []);
        return;
      }
      if (kids.length === 1) {
        const only = kids[0]!;
        const onlyKey = clusterKey(only.ref.depth, only.ref.clusterId);
        displayed.set(onlyKey, nodeRef);
        curKey = onlyKey;
        continue;
      }
      children.set(nodeKey, kids);
      for (const kid of kids) {
        parent.set(clusterKey(kid.ref.depth, kid.ref.clusterId), nodeRef);
        walk(kid.ref);
      }
      return;
    }
  }

  for (const root of hierarchy[0]?.clusters ?? []) {
    walk({ depth: 0, clusterId: root.cluster_id });
  }

  const colors = new Map([...hierarchy[0]?.clusters ?? []].sort((a, b) => b.size - a.size || a.cluster_id - b.cluster_id)
    .slice(0, 8).map(({ cluster_id }, index) => [cluster_id, index + 1]));
  const index: ClusterIndex = { byKey, children, parent, displayed, colors };
  indexCache.set(hierarchy, index);
  return index;
}

export function clusterAt(hierarchy: readonly ClusterLayer[], ref: ClusterRef): ClusterSummary | undefined {
  return indexHierarchy(hierarchy).byKey.get(clusterKey(ref.depth, ref.clusterId));
}

export type TopicNames = "keywords" | "short" | "long";

export function topicNames(value: string | null): TopicNames {
  return value === "keywords" || value === "long" ? value : "short";
}

export function generatedName(cluster: ClusterSummary, mode: TopicNames): string | undefined {
  if (cluster.label_source !== "llm" || mode === "keywords") return;
  return (mode === "short" ? cluster.label : cluster.long_label)?.trim() || undefined;
}

export function clusterDisplayLabel(cluster: ClusterSummary, mode: TopicNames = "short"): string {
  const keywords = cluster.label_source === "llm"
    ? cluster.keyword_label ?? cluster.keyphrases.slice(0, 3).join(" · ")
    : cluster.label;
  return generatedName(cluster, mode) || keywords.trim() || `Topic ${cluster.cluster_id + 1}`;
}

/** A link can mix generated names with keywords, so mark each generated name individually. */
export function clusterLinkLabel(cluster: ClusterSummary, mode: TopicNames): string {
  const generated = generatedName(cluster, mode);
  return generated ? `${generated} (AI)` : clusterDisplayLabel(cluster, mode);
}

/** Resolves any raw cluster ref (including skipped single-child wrappers) to its deepest displayed ref in the panel. */
export function displayedCluster(hierarchy: readonly ClusterLayer[], ref: ClusterRef): ClusterRef | undefined {
  return indexHierarchy(hierarchy).displayed.get(clusterKey(ref.depth, ref.clusterId));
}

/** Returns the direct displayed sub-clusters of `ref`, skipping trivial single-child passthrough wrappers. */
export function subClusters(
  hierarchy: readonly ClusterLayer[],
  ref: ClusterRef,
): readonly ClusterBranch[] {
  const index = indexHierarchy(hierarchy);
  const canonical = index.displayed.get(clusterKey(ref.depth, ref.clusterId)) ?? ref;
  return index.children.get(clusterKey(canonical.depth, canonical.clusterId)) ?? [];
}

/** Returns the displayed parent cluster (exact inverse of `subClusters`, skipping single-child wrappers). */
export function parentCluster(hierarchy: readonly ClusterLayer[], ref: ClusterRef): ClusterRef | undefined {
  const index = indexHierarchy(hierarchy);
  const canonical = index.displayed.get(clusterKey(ref.depth, ref.clusterId)) ?? ref;
  return index.parent.get(clusterKey(canonical.depth, canonical.clusterId));
}

/** Returns the displayed ancestor chain from root down to `ref` (inclusive). */
export function clusterAncestors(hierarchy: readonly ClusterLayer[], ref: ClusterRef): ClusterRef[] {
  const index = indexHierarchy(hierarchy);
  let cur = index.displayed.get(clusterKey(ref.depth, ref.clusterId));
  const chain: ClusterRef[] = [];
  while (cur) {
    chain.push(cur);
    cur = index.parent.get(clusterKey(cur.depth, cur.clusterId));
  }
  chain.reverse();
  return chain;
}

/** The number of a cluster's `--c` colour, which is its top-level one's. 0 is the grey for papers and clusters without a colour. */
export function topicColor(hierarchy: readonly ClusterLayer[], ref: ClusterRef | undefined): number {
  const top = ref && clusterAncestors(hierarchy, ref)[0];
  return top ? indexHierarchy(hierarchy).colors.get(top.clusterId) ?? 0 : 0;
}

/** The clusters that share the most citations with this one, as far as the panel shows them. */
export function relatedClusters(hierarchy: readonly ClusterLayer[], ref: ClusterRef): (ClusterBranch & { edgeCount: number })[] {
  return (clusterAt(hierarchy, ref)?.bridges ?? []).flatMap(({ target_cluster_id, edge_count }) => {
    const target = displayedCluster(hierarchy, { depth: ref.depth, clusterId: target_cluster_id });
    const cluster = target && clusterAt(hierarchy, target);
    return cluster ? [{ ref: target, cluster, edgeCount: edge_count }] : [];
  }).slice(0, 5);
}

/** Formats the displayed cluster path breadcrumb from coarse to fine. */
export function clusterBreadcrumb(hierarchy: readonly ClusterLayer[], ref: ClusterRef, mode: TopicNames = "short"): string {
  const labels = clusterAncestors(hierarchy, ref)
    .map((item) => clusterAt(hierarchy, item))
    .filter((c): c is ClusterSummary => c !== undefined)
    .map((c) => clusterLinkLabel(c, mode));
  return labels.filter((label, i) => label !== labels[i - 1]).join(" › ");
}

/** Resolves highest-scoring visible papers strictly from DB-hydrated graph nodes, respecting active filters. */
export function clusterRepresentatives(
  graph: PaperGraph,
  ref: ClusterRef,
  hidden: ReadonlySet<CorpusId> = new Set(),
): GraphNode[] {
  const cluster = clusterAt(graph.hierarchy, ref);
  if (!cluster) return [];
  // `representative_ids` are the best by the server's preset only, so they don't fit another one.
  return cluster.member_ids
    .flatMap((id) => hidden.has(id) ? [] : graph.papers.get(id) ?? [])
    .sort((a, b) => Number(isScored(b.ok_score)) - Number(isScored(a.ok_score)) || b.ok_score.total - a.ok_score.total)
    .slice(0, 5);
}

export interface ClusterStats {
  total: number;
  visible: number;
  yearMin: number | null;
  yearMax: number | null;
  citationsMin: number | null;
  citationsMax: number | null;
}

/** Computes counts, publication year range, and citation spread strictly from hydrated graph papers. */
export function clusterStats(
  graph: PaperGraph,
  cluster: ClusterSummary,
  hidden: ReadonlySet<CorpusId> = new Set(),
): ClusterStats {
  let visible = 0;
  let yearMin: number | null = null;
  let yearMax: number | null = null;
  let citationsMin: number | null = null;
  let citationsMax: number | null = null;
  for (const id of cluster.member_ids) {
    if (hidden.has(id)) continue;
    const paper = graph.papers.get(id);
    if (!paper) continue;
    visible += 1;
    if (paper.year !== null) {
      yearMin = yearMin === null ? paper.year : Math.min(yearMin, paper.year);
      yearMax = yearMax === null ? paper.year : Math.max(yearMax, paper.year);
    }
    if (paper.citation_count !== null) {
      citationsMin = citationsMin === null ? paper.citation_count : Math.min(citationsMin, paper.citation_count);
      citationsMax = citationsMax === null ? paper.citation_count : Math.max(citationsMax, paper.citation_count);
    }
  }
  return { total: cluster.size, visible, yearMin, yearMax, citationsMin, citationsMax };
}

/** Count of visible papers outside the clustered hierarchy (for example, added by incremental expansion). */
export function unclusteredCount(
  graph: PaperGraph,
  hidden: ReadonlySet<CorpusId> = new Set(),
): number {
  if (!graph.hierarchy.length) return 0;
  let count = 0;
  for (const paper of graph.papers.values()) {
    if (!paper.cluster_path.length && !hidden.has(paper.id)) count += 1;
  }
  return count;
}

/** Returns the deepest displayed cluster ref for a paper, or undefined if the paper was added after clustering. */
export function clusterForPaper(graph: PaperGraph, id: CorpusId): ClusterRef | undefined {
  const paper = graph.papers.get(id);
  if (!paper || !paper.cluster_path.length || !graph.hierarchy.length) return undefined;
  const maxDepth = Math.min(paper.cluster_path.length, graph.hierarchy.length) - 1;
  for (let depth = maxDepth; depth >= 0; depth--) {
    const resolved = displayedCluster(graph.hierarchy, { depth, clusterId: paper.cluster_path[depth]! });
    if (resolved) return resolved;
  }
  return undefined;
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
  return `${hop} ${hop === 1 ? "hop" : "hops"} away`;
}
