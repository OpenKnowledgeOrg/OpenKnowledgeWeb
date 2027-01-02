/** Everything a view needs to request and describe a citation graph. */

import type { ArchetypeTag, ClusterLayer, DiscoverySource, GraphNode, NodeOKScore, ReportedSignal, SignalName } from "../api/graphTypes";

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
  recency_velocity: "Citation rate and recency",
  graph_authority: "Graph authority",
  archetype_boost: "Paper type",
};

export interface ScoreRow {
  signal: ReportedSignal;
  label: string;
  /** For example "80% × 50% weight", "Assumed 40% × 25% weight" if it was not measured, or "Not available". */
  text: string;
  /** What the signal adds to the total before any retraction factor, null if it has no value. */
  contribution: number | null;
  explanation: string;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

// A newer server can send a signal that this version does not know.
const isNamed = (signal: ReportedSignal): signal is SignalName => Object.hasOwn(SIGNAL_LABELS, signal);

export const signalLabel = (signal: ReportedSignal) => isNamed(signal) ? SIGNAL_LABELS[signal] : signal;

/** Lists the signals of a score by their contribution, those without a value last. */
export function formatScoreBreakdown(score: NodeOKScore): ScoreRow[] {
  return score.breakdown
    .map(({ signal, normalized, assumed, weight_effective, contribution, explanation }): ScoreRow => {
      const label = signalLabel(signal);
      const value = normalized ?? assumed;
      if (value === null) return { signal, label, text: "Not available", contribution: null, explanation };
      const text = `${percent(value)} × ${percent(weight_effective)} weight`;
      return { signal, label, text: normalized === null ? `Assumed ${text}` : text, contribution, explanation };
    })
    .sort((a, b) => (b.contribution ?? -1) - (a.contribution ?? -1));
}

/** Names a paper's clusters from coarse to fine, for example "Machine Learning › Cluster 3". */
export function clusterPathLabel(node: Pick<GraphNode, "cluster_path">, hierarchy: ClusterLayer[]): string {
  const labels = node.cluster_path.map((id, depth) =>
    hierarchy[depth]?.clusters.find(c => c.cluster_id === id)?.label.trim());
  return node.cluster_path
    .flatMap((id, depth) => {
      const label = labels[depth];
      // Numbers start again in each layer, so the same one names another cluster.
      if (!label) return `Cluster ${id + 1}`;
      // A cluster that the next layer leaves whole often keeps its label.
      return label === labels[depth - 1] ? [] : label;
    })
    .join(" › ");
}
