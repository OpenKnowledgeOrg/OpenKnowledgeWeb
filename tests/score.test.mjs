import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path, { configFile: false })).module;
const { breakdown, isScored, liveSignals, PRESETS, reweight, sortPapers, topShare } = await load("./src/graph/score.ts");
const { extend, graphFrom } = await load("./src/graph/model.ts");
const { radiusOf } = await load("./src/graph/layout.ts");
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
  assert.equal(made.breakdown[1].requested_weight, 0.5);
  const none = reweight(score([], [part("relevance", null, 0.4)]), "foundational");
  assert.equal(none.total, 0);
  assert.equal(isScored(none), false);
});

// b and c are the same as a Number.
const [s, a, b, c, d, e, later] = ["1", "2", "9007199254740992", "9007199254740993", "5", "6", "7"];
const paper = (id, hop, total) => ({ id, hop, citation_count: 0,
  // Not exactly 5 × total, as the server can round differently.
  ok_score: { total: total ?? 0, display_score: 5 * (total ?? 0) - 0.01, active_signals: total === undefined ? [] : ["relevance"] } });
const answer = (nodes) => ({ nodes, edges: [], provenance: { nodes_truncated: false, edges_truncated: false } });
const grown = extend(
  graphFrom(answer([paper(s, 0, 0.2), paper(e, 1), paper(d, 1, 0.1), paper(c, 1, 0.5), paper(b, 1, 0.5), paper(a, 1, 0.9)])),
  answer([paper(a, 0, 0.9), paper(later, 1, 0.99)]),
  a,
).graph;

test("papers are ranked only against those they were scored with", () => {
  const ids = (sort) => sortPapers(grown, sort).map(({ id }) => id);
  assert.deepEqual(ids("score"), [s, a, b, c, d, e, later]);
  assert.equal(ids("closest")[0], s);
  // A starting paper that was added later is not ranked either.
  const added = extend(grown, answer([paper("8", 0, 0.95)]), "8").graph;
  assert.deepEqual(sortPapers(added, "score").map(({ id }) => id), [s, a, b, c, d, e, "8", later]);
  // Nor does their score show in the drawing.
  assert.ok(radiusOf(grown)(later) < radiusOf(grown)(d));
  const seeds = graphFrom(answer([paper(e, 0), paper(d, 0, 0.1), paper(c, 0, 0.5), paper(b, 0, 0.5), paper(a, 1, 0.9)]));
  assert.deepEqual(sortPapers(seeds, "score").map(({ id }) => id), [b, c, d, e, a]);
});

test("the first answer with papers is the one that is ranked, also by signals this version does not know", () => {
  const node = paper(a, 0, 0.9);
  const { graph } = extend(graphFrom(answer([])), answer([{ ...node, ok_score: { ...node.ok_score, active_signals: ["novelty"] } }]), a);
  assert.deepEqual([...graph.first], [a]);
  assert.deepEqual(liveSignals(graph), ["novelty"]);
});

test("a minimum score keeps ties, starting papers and papers added later", () => {
  assert.deepEqual(topShare(grown, 50), { kept: 3, of: 4, lowest: 2.49, hidden: new Set([d, e]) });
  assert.equal(topShare(grown, 100).hidden.size, 0);
  // Without a ranked paper there is nothing to compare with.
  assert.equal(topShare(graphFrom(answer([paper(s, 0, 0.2), paper(d, 1), paper(e, 1)])), 25).hidden.size, 0);
});

test("the count names starting papers, ranked ones, those without a score and those added later apart", () => {
  const paper = (id, scored) => ({ id, ok_score: { active_signals: scored ? ["graph_authority"] : [] } });
  const papers = [paper("1", true), paper("2", false), paper("3", false), paper("4", true), paper("5", true)];
  const graph = { seeds: new Set(["1"]), first: new Set(["1", "2", "3", "4"]) };
  assert.equal(breakdown(graph, papers), "1 starting + 1 ranked + 2 without a score + 1 added later");
  assert.equal(breakdown(graph, papers.slice(0, 3)), "1 starting + 2 without a score");
});
