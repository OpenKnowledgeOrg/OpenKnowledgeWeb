import type { NodeOKScore, OKScorePreset, SignalName } from "../api/graphTypes";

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

/** The score that the server would give with another preset, from the signals it sent. */
export function reweight(score: NodeOKScore, preset: Preset): NodeOKScore {
  if (score.preset === preset) return score;
  const weights: Partial<Record<string, number>> = PRESETS[preset].weights;
  const parts = score.breakdown.map((part) => {
    const value = part.normalized ?? part.assumed;
    const requested_weight = weights[part.signal] ?? part.requested_weight;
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
