import type { CorpusId, GraphNode, NodeOKScore, OKScorePreset, SignalName } from "../api/graphTypes";
import type { PaperGraph } from "./model";

export type Preset = Exclude<OKScorePreset, "custom">;

export const PRESETS: Record<Preset, { label: string; about: string; weights: Record<SignalName, number> }> = {
  balanced: {
    label: "Balanced",
    about: "Recent citations and authority count the same.",
    weights: { relevance: 0.4, recency_velocity: 0.25, graph_authority: 0.25, archetype_boost: 0.1 },
  },
  foundational: {
    label: "Foundational",
    about: "Papers that others in this graph cite count more.",
    weights: { relevance: 0.3, recency_velocity: 0.1, graph_authority: 0.5, archetype_boost: 0.1 },
  },
  recent_rising: {
    label: "Recent & rising",
    about: "Papers that gain citations quickly count more.",
    weights: { relevance: 0.3, recency_velocity: 0.5, graph_authority: 0.1, archetype_boost: 0.1 },
  },
};

export const isScored = (score: NodeOKScore) => score.active_signals.length > 0;

/** A total as people see it, from 0 to 5 with two decimals. */
export const displayScore = (total: number) => Math.round(total * 500) / 100;

/** The score that the server would give with another preset, from the signals it sent. */
export function reweight(score: NodeOKScore, preset: Preset): NodeOKScore {
  if (score.preset === preset) return score;
  const weights: Record<string, number> = PRESETS[preset].weights;
  const parts = score.breakdown.map((part) => {
    const value = part.normalized ?? part.assumed;
    const requested_weight = Object.hasOwn(weights, part.signal) ? weights[part.signal]! : part.requested_weight;
    const weight = value === null || !isScored(score) ? 0 : requested_weight;
    return { part: { ...part, requested_weight }, value: value ?? 0, weight };
  });
  const sum = parts.reduce((all, { weight }) => all + weight, 0);
  const breakdown = parts.map(({ part, value, weight }) => {
    const weight_effective = sum ? weight / sum : 0;
    return { ...part, weight_effective, contribution: weight_effective * value };
  });
  const raw = Math.min(1, breakdown.reduce((all, { contribution }) => all + contribution, 0)) * (score.retraction_factor ?? 1);
  // Rounded as on the server, so that equal papers tie.
  const total = Math.round(raw * 1e12) / 1e12;
  return { ...score, preset, total, display_score: displayScore(total), breakdown };
}

export function withPreset(graph: PaperGraph, preset: Preset): PaperGraph {
  const papers = new Map([...graph.papers].map(([id, paper]) => [id, { ...paper, ok_score: reweight(paper.ok_score, preset) }]));
  return { ...graph, papers };
}

export type Sort = "closest" | "score";

// IDs can exceed what Number represents.
const compareIds = (a: CorpusId, b: CorpusId) => a.length - b.length || (a < b ? -1 : Number(a > b));

export function sortPapers(graph: PaperGraph, sort: Sort): GraphNode[] {
  const closest = [...graph.papers.values()].sort((a, b) => Number(graph.seeds.has(b.id)) - Number(graph.seeds.has(a.id))
    || a.hop - b.hop || (b.citation_count ?? 0) - (a.citation_count ?? 0));
  if (sort === "closest") return closest;
  // Starting papers, ranked ones, unscored ones, those added later, also if they are starting papers.
  const group = ({ id, ok_score }: GraphNode) => !graph.first.has(id) ? 3 : graph.seeds.has(id) ? 0 : isScored(ok_score) ? 1 : 2;
  return closest.sort((a, b) => group(a) - group(b)
    || (group(a) === 1 ? b.ok_score.total - a.ok_score.total || compareIds(a.id, b.id) : 0));
}

/** Papers below the best `percent` of the first answer. `cutoff` is the lowest total kept, null at 100 or if nothing is scored. */
export function topShare(graph: PaperGraph, percent: number): { kept: number; of: number; cutoff: number | null; hidden: Set<CorpusId> } {
  const first = [...graph.papers.values()].filter(({ id }) => graph.first.has(id) && !graph.seeds.has(id));
  const totals = first.filter(({ ok_score }) => isScored(ok_score)).map(({ ok_score }) => ok_score.total).sort((a, b) => b - a);
  const of = totals.length;
  if (percent >= 100) return { kept: of, of, cutoff: null, hidden: new Set() };
  const cutoff = totals[Math.ceil(of * percent / 100) - 1] ?? null;
  const hidden = first.filter(({ ok_score }) => !isScored(ok_score) || ok_score.total < (cutoff ?? Infinity));
  return { kept: totals.filter((total) => total >= (cutoff ?? Infinity)).length, of, cutoff, hidden: new Set(hidden.map(({ id }) => id)) };
}

/** Signals that were measured for at least one paper of the first answer. */
export function liveSignals(graph: PaperGraph): SignalName[] {
  const papers = [...graph.papers.values()].filter(({ id }) => graph.first.has(id));
  return (Object.keys(PRESETS.balanced.weights) as SignalName[])
    .filter((signal) => papers.some(({ ok_score }) => ok_score.active_signals.includes(signal)));
}
