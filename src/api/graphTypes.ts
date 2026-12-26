/**
 * Wire types for the v1 graph exploration route.
 *
 * Mirrors `packages/contracts/src/openknowledge_contracts/graph.py` in OpenKnowledgeHub, field by
 * field. `export_json_schema()` in its `services/graph/explore.py` describes the same JSON. A newer
 * server can send fields that are missing here.
 */

export type Direction = "out" | "in" | "both";
export type FrontierSelection = "stratified_velocity" | "citation_velocity" | "corpusid";
export type ClusteringMethod =
  | "hybrid_leiden" | "leiden" | "bib_cocitation" | "embedding_knn" | "openalex_hierarchy" | "paris";
export type OKScorePreset = "balanced" | "foundational" | "recent_rising" | "custom";
export type SignalName = "relevance" | "recency_velocity" | "graph_authority" | "archetype_boost";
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
  /** Default "stratified_velocity". */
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
  /** Layers of the hierarchy, 1 to 4. Default 2. */
  layers?: number;
  /** Default "balanced". */
  score_preset?: OKScorePreset;
  /** Required with the "custom" preset and refused with any other. Not negative, not all zero. */
  custom_weights?: Partial<Record<SignalName, number>> | null;
  /** Default true. */
  include_labels?: boolean;
  /** Waits for generated labels. Default false, which gives labels made of keyphrases. */
  allow_llm_labels?: boolean;
}

/** What produced a response. A null model means that its signal was not used. */
export interface GraphProvenance {
  /** Release per source, null if the source did not state it. */
  releases: Record<string, string | null>;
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
  signal: SignalName;
  available: boolean;
  raw: number | null;
  /** 0 to 1. */
  normalized: number | null;
  /** As in the preset or `custom_weights`. Only the ratios between signals matter. */
  requested_weight: number;
  /** The share of the total after unavailable signals gave up theirs, 0 to 1. */
  weight_effective: number;
  /** `normalized` times `weight_effective`. The contributions add up to the total. */
  contribution: number;
  explanation: string;
}

export interface NodeOKScore {
  /** 0 to 1. */
  total: number;
  /** The total on a scale from 0 to 5, rounded for display. */
  display_score: number;
  preset: OKScorePreset;
  active_signals: SignalName[];
  missing_signals: SignalName[];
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
  /** 0 for seeds only. A paper found by similarity counts as one step away. */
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
  /** Empty if labels were not requested or no member has usable text. */
  label: string;
  /** Like the label, plain text that a model can have written. */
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
