import type { CorpusId, GraphNode, NodeOKScore, OKScorePreset, ReportedSignal, SignalName } from "../api/graphTypes";
import type { PaperGraph } from "./model";

export type Preset = Exclude<OKScorePreset, "custom">;

export const PRESETS: Record<Preset, { label: string; about: string; weights: Record<SignalName, number> }> = {
  balanced: {
    label: "Balanced",
    about: "Citation rate and authority count the same.",
    weights: { relevance: 0.4, recency_velocity: 0.25, graph_authority: 0.25, archetype_boost: 0.1 },
  },
  foundational: {
    label: "Foundational",
    about: "Papers that others in this graph cite count more.",
    weights: { relevance: 0.3, recency_velocity: 0.1, graph_authority: 0.5, archetype_boost: 0.1 },
  },
  recent_rising: {
    label: "Recent & rising",
    about: "Papers with more citations per year count more, with a small bonus for newer ones.",
    weights: { relevance: 0.3, recency_velocity: 0.5, graph_authority: 0.1, archetype_boost: 0.1 },
  },
};

export const isScored = (score: NodeOKScore) => score.active_signals.length > 0;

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
  return { ...score, preset, total, display_score: Math.round(total * 500) / 100, breakdown };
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
  // Starting papers, then the others, each with unscored ones last. Those added later end the list, also if they are starting papers.
  const group = ({ id, ok_score }: GraphNode) => graph.first.has(id) ? (graph.seeds.has(id) ? 0 : 2) + Number(!isScored(ok_score)) : 4;
  return closest.sort((a, b) => group(a) - group(b)
    || (graph.first.has(a.id) && isScored(a.ok_score) ? b.ok_score.total - a.ok_score.total || compareIds(a.id, b.id) : 0));
}

/** Papers below the best `percent` of the first answer. `lowest` is the display score of the last one kept. At 100 or with nothing to rank it is null and nothing is hidden. */
export function topShare(graph: PaperGraph, percent: number): { kept: number; of: number; lowest: number | null; hidden: Set<CorpusId> } {
  const first = [...graph.papers.values()].filter(({ id }) => graph.first.has(id) && !graph.seeds.has(id));
  const scores = first.map(({ ok_score }) => ok_score).filter(isScored).sort((a, b) => b.total - a.total);
  const of = scores.length;
  if (percent >= 100 || !of) return { kept: of, of, lowest: null, hidden: new Set() };
  const last = scores[Math.ceil(of * percent / 100) - 1]!;
  const hidden = first.filter(({ ok_score }) => !isScored(ok_score) || ok_score.total < last.total);
  return { kept: scores.filter(({ total }) => total >= last.total).length, of, lowest: last.display_score, hidden: new Set(hidden.map(({ id }) => id)) };
}

/** What the visible papers are, such as "1 starting + 30 ranked". With a cutoff the count alone would look wrong. */
export function breakdown(graph: PaperGraph, papers: readonly GraphNode[]): string {
  const counts = { starting: 0, ranked: 0, "without a score": 0, "added later": 0 };
  for (const { id, ok_score } of papers) {
    counts[graph.seeds.has(id) ? "starting" : !graph.first.has(id) ? "added later" : isScored(ok_score) ? "ranked" : "without a score"]++;
  }
  return Object.entries(counts).filter(([, count]) => count).map(([name, count]) => `${count} ${name}`).join(" + ");
}

/** Signals that were measured for at least one paper of the first answer, those that this version does not know last. */
export function liveSignals(graph: PaperGraph): ReportedSignal[] {
  const active = new Set([...graph.papers.values()].flatMap(({ id, ok_score }) => graph.first.has(id) ? ok_score.active_signals : []));
  return [...new Set([...Object.keys(PRESETS.balanced.weights).filter((signal) => active.has(signal)), ...active])];
}
