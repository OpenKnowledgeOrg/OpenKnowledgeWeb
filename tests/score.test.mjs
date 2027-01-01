import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runnerImport } from "vite";

const { isScored, PRESETS, reweight } = (await runnerImport("./src/graph/score.ts", { configFile: false })).module;
/** Invented papers run through the released Hub scorer. */
const cases = JSON.parse(readFileSync(new URL("./fixtures/ok-score-presets.json", import.meta.url), "utf8"));

test("a preset gives the same scores as the server", () => {
  for (const { papers } of cases) for (const { score, expected } of papers) for (const preset of Object.keys(PRESETS)) {
    const before = structuredClone(score);
    const made = reweight(score, preset);
    assert.ok(Math.abs(made.total - expected[preset].total) < 1e-9);
    assert.ok(Math.abs(made.display_score - expected[preset].display_score) < 0.011);
    assert.equal(made.preset, preset);
    for (const { signal, requested_weight, weight_effective, contribution } of made.breakdown) {
      assert.equal(requested_weight, PRESETS[preset].weights[signal]);
      assert.ok(Math.abs(weight_effective - expected[preset].weight_effective[signal]) < 1e-9);
      assert.ok(Math.abs(contribution - expected[preset].contribution[signal]) < 1e-9);
    }
    assert.deepEqual(score, before);
  }
});

test("an unknown signal keeps the weight the server gave it, and a paper without signals stays unscored", () => {
  const part = (signal, normalized, requested_weight) => ({ signal, available: normalized !== null, raw: null, normalized,
    assumed: null, requested_weight, weight_effective: 0, contribution: 0, explanation: "x" });
  const score = (active_signals, breakdown) => ({ total: 0, display_score: 0, preset: "balanced", retraction_factor: null,
    active_signals, missing_signals: [], breakdown });
  const made = reweight(score(["graph_authority", "novelty"], [part("graph_authority", 1, 0.25), part("novelty", 0, 0.5)]), "foundational");
  assert.equal(made.total, 0.5);
  const none = reweight(score([], [part("relevance", null, 0.4)]), "foundational");
  assert.equal(none.total, 0);
  assert.equal(isScored(none), false);
});
