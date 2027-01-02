/**
 * Wire types for the v1 graph exploration route.
 *
 * Mirrors `packages/contracts/src/openknowledge_contracts/graph.py` in OpenKnowledgeHub, field by
 * field. `export_json_schema()` in its `services/graph/explore.py` describes the same JSON. A newer
 * server can send fields that are missing here.
 */

export type Direction = "out" | "in" | "both";
/** Which papers a hop keeps when `max_nodes` cuts it: those with the lowest IDs. */
export type FrontierSelection = "corpusid";
/** The listings that share a node: those of one version of a paper, or of all versions of a work. */
export type DuplicateLayer = "version" | "work";
export type ClusteringMethod =
  | "hybrid_leiden" | "leiden" | "bib_cocitation" | "embedding_knn" | "openalex_hierarchy" | "paris";
export type OKScorePreset = "balanced" | "foundational" | "recent_rising" | "custom";
/** The signals that a request can weigh. */
export type SignalName = "relevance" | "recency_velocity" | "graph_authority" | "archetype_boost";
/** A signal in a response. A newer server can send names that are missing here. */
export type ReportedSignal = SignalName | (string & {});
export type LabelSource = "ctfidf" | "llm";
/** How a paper got into the graph: requested, over citations, or by similarity to the seeds. */
export type DiscoverySource = "seed" | "citation" | "semantic_ann";
/** The parts of an exploration that can fail without failing the request. */
export type OptionalStage = "semantic_expansion" | "vectors" | "intents" | "archetypes";
/** The v0.5 taxonomy. A paper can have several tags. */
export type ArchetypeTag =
  | "empirical" | "methodological" | "survey" | "dataset_benchmark" | "theoretical"
  | "artifact_system" | "opinion" | "interpretive" | "non_research";

/** A decimal string, since the number can exceed what JavaScript represents exactly. */
export type CorpusId = string;

/** The body of `POST /api/v1/graph/explore`. A field left out takes the default given here. */
export interface GraphExploreRequest {
  /** 1 */
  schema_version?: 1;
  /** 1 to 50 different papers, no more than `max_nodes`. */
  seeds: CorpusId[];
  /** Hops from the seeds, 1 to 3. Default 2. */
  k?: number;
  /** Default "both". */
  direction?: Direction;
  /** Default "corpusid". */
  frontier_selection?: FrontierSelection;
  /** 1 to 4096, counting the seeds. Default 500. */
  max_nodes?: number;
  /** 0 to 20000. Default 5000. */
  max_edges?: number;
  /** Papers similar to the seeds to add where citations leave room under `max_nodes`, 0 to 500. Default 0, which is off. */
  semantic_expansion_limit?: number;
  /** Inclusive publication years, 0 to 9999. They restrict only those similar papers. */
  expansion_year_min?: number | null;
  expansion_year_max?: number | null;
  /** Default "hybrid_leiden". */
  clustering_method?: ClusteringMethod;
  /** Layers of the hierarchy at most, 1 to 4, since one that splits no cluster is left out. Default 2. */
  layers?: number;
  /** Default "balanced". */
  score_preset?: OKScorePreset;
  /** Required with the "custom" preset and refused with any other. Not negative, not all zero. */
  custom_weights?: Partial<Record<SignalName, number>> | null;
  /** Default true. The server decides whether a language model may improve the labels. */
  include_labels?: boolean;
}

/** What produced a response. A null model means that its signal was not used. */
export interface GraphProvenance {
  /** Release per source, null if the source did not state it. */
  releases: Record<string, string | null>;
  /** The verified duplicate groups behind the nodes. Null if every listing is a node of its own. */
  duplicate_layer: DuplicateLayer | null;
  group_build: number | null;
  /**
   * The node that stands for each requested seed. With duplicate groups that can be another listing
   * of the same paper, and two seeds can share one. Seeds that the store lacks are absent.
   */
  seed_nodes: Record<CorpusId, CorpusId>;
  /** Behind similar papers, clusters or scores, which never mix two models. */
  embedding_model: string | null;
  intent_model: string | null;
  archetype_model: string | null;
  naming_model: string | null;
  /** As requested. `clustering_engine` is what ran, which can be a fallback. */
  clustering_method: ClusteringMethod;
  clustering_engine: string;
  /** `max_nodes` left out papers. A graph that citations fill is not searched for similar papers, which does not count. */
  nodes_truncated: boolean;
  /** `max_edges` left out citations between the papers shown. */
  edges_truncated: boolean;
  /** Nodes whose `discovery_source` is "semantic_ann". */
  semantic_candidates_added: number;
  /** Stages that failed or took too long, so that the response does without them. */
  degraded: OptionalStage[];
  elapsed_ms: number;
}

export interface ScoreSignalDetail {
  signal: ReportedSignal;
  available: boolean;
  raw: number | null;
  /** 0 to 1. */
  normalized: number | null;
  /** Stands in for the missing value of a signal that other papers have, 0 to 1. It was not measured. */
  assumed: number | null;
  /** As in the preset or `custom_weights`. Only the ratios between signals matter. */
  requested_weight: number;
  /** The share of the total after signals without a measured or assumed value gave up theirs, 0 to 1. */
  weight_effective: number;
  /** `weight_effective` times the normalized or assumed value. */
  contribution: number;
  explanation: string;
}

export interface NodeOKScore {
  /** The sum of the contributions, times the retraction factor if there is one. 0 to 1. */
  total: number;
  /** The total on a scale from 0 to 5, rounded for display. */
  display_score: number;
  preset: OKScorePreset;
  /** Null unless the paper is known to be retracted. */
  retraction_factor: number | null;
  /** Measured for this paper. An assumed value leaves a signal missing. */
  active_signals: ReportedSignal[];
  missing_signals: ReportedSignal[];
  breakdown: ScoreSignalDetail[];
}

export interface NodeArchetype {
  main_tags: ArchetypeTag[];
  unsure: boolean;
  model_version: string | null;
}

export interface GraphNode {
  id: CorpusId;
  discovery_source: DiscoverySource;
  /** 0 for the nodes of seeds only. A paper found by similarity counts as one step away. */
  hop: number;
  title: string | null;
  year: number | null;
  venue: string | null;
  citation_count: number | null;
  /** The paper's `cluster_id` in each layer of the hierarchy, coarsest first. */
  cluster_path: number[];
  ok_score: NodeOKScore;
  archetype: NodeArchetype | null;
}

export interface GraphEdge {
  citing: CorpusId;
  cited: CorpusId;
  is_influential: boolean;
  intent_label: string | null;
  /** 0 to 1. */
  intent_confidence: number | null;
  /** The strength that clustering gave this citation, 1 if it did not weigh citations. */
  weight: number;
}

/** Citations in either direction between two clusters with the same parent. */
export interface ClusterBridge {
  target_cluster_id: number;
  edge_count: number;
  weight: number;
}

export interface ClusterSummary {
  /** Unique within its layer only. */
  cluster_id: number;
  /** A cluster of the previous layer, null in the first one. */
  parent_id: number | null;
  size: number;
  member_ids: CorpusId[];
  representative_ids: CorpusId[];
  keyphrases: string[];
  /** Empty if labels were not requested or no member has a usable title. */
  label: string;
  /** With generated names, label is the short form. Older servers omit the alternatives. */
  keyword_label?: string | null;
  long_label?: string | null;
  /** Legacy field. New responses send null. */
  summary: string | null;
  label_source: LabelSource;
  /** Papers per tag, leaving out those the model was unsure about. Null without archetypes. */
  role_counts: Partial<Record<ArchetypeTag, number>> | null;
  bridges: ClusterBridge[];
}

export interface ClusterLayer {
  /** The position in the hierarchy. 0 is the coarsest layer. */
  depth: number;
  clusters: ClusterSummary[];
}

/** Every layer of `hierarchy` holds each node in exactly one cluster. */
export interface GraphExploreResponse {
  schema_version: 1;
  provenance: GraphProvenance;
  nodes: GraphNode[];
  edges: GraphEdge[];
  hierarchy: ClusterLayer[];
}
