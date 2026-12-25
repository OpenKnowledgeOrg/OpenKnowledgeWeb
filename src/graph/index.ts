/** Everything a view needs to request and describe a citation graph. */

import type { ArchetypeTag, ClusterLayer, DiscoverySource, GraphNode, NodeOKScore, SignalName } from "../api/graphTypes";

export { exploreGraph, GraphError } from "../api/graphClient";
export type * from "../api/graphTypes";

export const ARCHETYPE_LABELS: Record<ArchetypeTag, string> = {
  empirical: "Empirical",
  methodological: "Methodological",
  survey: "Survey",
  dataset_benchmark: "Dataset or benchmark",
  theoretical: "Theoretical",
  artifact_system: "Artifact or system",
  opinion: "Opinion",
  interpretive: "Interpretive",
  non_research: "Non-research",
};

export const DISCOVERY_LABELS: Record<DiscoverySource, string> = {
  seed: "Starting paper",
  citation: "Found through citations",
  semantic_ann: "Found by similarity",
};

export const SIGNAL_LABELS: Record<SignalName, string> = {
  relevance: "Relevance",
  recency_velocity: "Recent citations",
  graph_authority: "Graph authority",
  archetype_boost: "Paper type",
};

export interface ScoreRow {
  signal: SignalName;
  label: string;
  /** For example "80% × 50% weight", or "Not available". */
  text: string;
  /** What the signal adds to the total, null if it is not available. */
  contribution: number | null;
  explanation: string;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Lists the signals of a score by their contribution, the unavailable ones last. */
export function formatScoreBreakdown(score: NodeOKScore): ScoreRow[] {
  return score.breakdown
    .map(({ signal, available, normalized, weight_effective, contribution, explanation }): ScoreRow => {
      // A newer server can send a signal that this version does not know.
      const label = SIGNAL_LABELS[signal] ?? signal;
      return available && normalized !== null
        ? {
            signal,
            label,
            text: `${percent(normalized)} × ${percent(weight_effective)} weight`,
            contribution,
            explanation,
          }
        : { signal, label, text: "Not available", contribution: null, explanation };
    })
    .sort((a, b) => (b.contribution ?? -1) - (a.contribution ?? -1));
}

/** Names a paper's clusters from coarse to fine, for example "Machine Learning › Cluster 3". */
export function clusterPathLabel(node: Pick<GraphNode, "cluster_path">, hierarchy: ClusterLayer[]): string {
  return node.cluster_path
    .map((id, depth) => hierarchy[depth]?.clusters.find(c => c.cluster_id === id)?.label.trim() || `Cluster ${id + 1}`)
    // A cluster that the next layer leaves whole often keeps its label.
    .filter((label, depth, labels) => label !== labels[depth - 1])
    .join(" › ");
}
