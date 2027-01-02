import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path, { configFile: false })).module;
const { graphFragment, graphFromUrl, searchFromUrl, stateFromUrl } = await load("./src/search/params.ts");
const {
  clusterAncestors,
  clusterBreadcrumb,
  clusterDisplayLabel,
  clusterForPaper,
  clusterRepresentatives,
  clusterStats,
  displayedCluster,
  extend,
  graphFrom,
  hiddenPapers,
  MAX_PAPERS,
  parentCluster,
  relatedClusters,
  relation,
  roomFor,
  subClusters,
  topicColor,
  topicNames,
  unclusteredCount,
} = await load("./src/graph/model.ts");
const { arrange, byYear } = await load("./src/graph/layout.ts");

const paper = (id, hop, year = 2000 + Number(id), cluster_path = []) =>
  ({ id, hop, year, title: `Paper ${id}`, citation_count: Number(id), cluster_path, ok_score: { total: 0.5, display_score: 2.5, active_signals: ["graph_authority"] } });
const answer = (nodes, edges, cut = false, hierarchy = []) => ({
  nodes,
  edges: edges.map(([citing, cited]) => ({ citing, cited })),
  hierarchy,
  provenance: { nodes_truncated: cut, edges_truncated: false, naming_model: null },
});
/** 1 cites 2, and 3 cites 1. */
const start = graphFrom(answer([paper("1", 0), paper("2", 1), paper("3", 1)], [["1", "2"], ["3", "1"]]));

test("a graph has an address that keeps the search behind it", () => {
  const search = "#q=citation%20intent&flow=topic";
  for (const scope of ["results", "42"]) {
    const link = graphFragment(stateFromUrl(search), scope, true);
    assert.equal(graphFromUrl(link), scope);
    assert.deepEqual(stateFromUrl(link), stateFromUrl(search));
  }
  assert.equal(graphFromUrl(search), undefined);
  assert.equal(graphFromUrl("#graph=../1"), undefined);
});

test("a paper's graph opened where no search was shown does not give the last search away", () => {
  const last = stateFromUrl("#q=private&year_from=2020");
  const link = graphFragment(last, "42", false);
  assert.equal(link, "#graph=42");
  // Null leaves the last search in memory, for the way back.
  assert.equal(searchFromUrl(link), null);
  // A graph of the results needs their search.
  assert.deepEqual(searchFromUrl(graphFragment(last, "results", false)), last);
});

test("exploring a paper adds what is around it, seen from the paper the graph starts from", () => {
  const { graph, added } = extend(start, answer([paper("2", 0), paper("1", 1), paper("4", 1)], [["1", "2"], ["2", "4"]], true), "2");
  assert.equal(added, 1);
  assert.equal(graph.cut, true);
  assert.deepEqual([...graph.seeds], ["1"]);
  assert.deepEqual(["1", "2", "3", "4"].map((id) => relation(graph, id)),
    ["Starting paper", "Cited by the starting paper", "Cites the starting paper", "2 hops away"]);
  assert.equal(graph.citations.size, 3);
  // One that is not in the graph becomes a starting paper too.
  assert.deepEqual([...extend(start, answer([paper("9", 0)], []), "9").graph.seeds], ["1", "9"]);
});

test("exploring again asks for more than the last cut answer had, even if citations are missing", () => {
  const around = (count) => answer([paper("2", 0), ...Array.from({ length: count - 1 }, (_, index) => paper(String(index + 10), 1))], [], true);
  let graph = start;
  const rooms = [];
  for (let turn = 0; turn < 3; turn++) {
    rooms.push(roomFor(graph, "2"));
    const next = extend(graph, around(rooms.at(-1)), "2");
    assert.ok(next.added >= 99);
    graph = next.graph;
  }
  assert.deepEqual(rooms, [101, 201, 301]);
});

test("a new starting paper brings the papers around it closer, also those without a known citation", () => {
  const far = graphFrom(answer([paper("1", 0), paper("2", 1), paper("3", 2), paper("4", 3), paper("5", 3)],
    [["1", "2"], ["2", "3"], ["3", "4"]]));
  const { graph } = extend(far, answer([paper("9", 0), paper("3", 1)], [["9", "3"]]), "9");
  assert.deepEqual(["1", "2", "3", "4", "5", "9"].map((id) => graph.papers.get(id).hop), [0, 1, 1, 2, 3, 0]);
  assert.equal(relation(graph, "4"), "2 hops away");
});

test("a paper added to an almost full graph is there, and the graph says that others are not", () => {
  const nodes = Array.from({ length: MAX_PAPERS - 1 }, (_, index) => paper(String(index + 1), index ? 1 : 0));
  const { graph, added } = extend(graphFrom(answer(nodes, [])), answer([paper("5000", 1), paper("6000", 0)], []), "6000");
  assert.equal(added, 1);
  assert.ok(graph.papers.has("6000"));
  assert.equal(graph.cut, true);
});

test("filters hide papers without a year, but never a starting paper", () => {
  const graph = graphFrom(answer([paper("1", 0, null), paper("2", 1, null), paper("3", 1, 2020), paper("4", 1, 2010)], []));
  const none = { yearFrom: null, yearTo: null, citationMin: null, citationMax: null };
  assert.equal(hiddenPapers(graph, none).size, 0);
  assert.deepEqual([...hiddenPapers(graph, { ...none, yearFrom: 2015 })], ["2", "4"]);
});

test("the same graph always looks the same, and new papers do not move the others, even where it is crowded", () => {
  const around = (from, first) => {
    const ids = Array.from({ length: 150 }, (_, index) => String(first + index));
    return answer([paper(from, 0), ...ids.map((id) => paper(id, 1))], ids.map((id) => [id, from]));
  };
  let graph = graphFrom(around("1", 1000));
  let places = arrange(graph);
  assert.deepEqual(arrange(graph), places);
  for (const [from, first] of [["1000", 2000], ["2000", 3000]]) {
    ({ graph } = extend(graph, around(from, first), from));
    const more = arrange(graph, places);
    assert.equal(more.size, places.size + 150);
    for (const [id, place] of places) assert.deepEqual(more.get(id), place);
    places = more;
  }
});

test("the timeline goes from left to right, with papers without a year at the end", () => {
  const graph = graphFrom(answer([paper("1", 0, 2003), paper("2", 1, 2000), paper("3", 1, null)], []));
  const { places, years } = byYear(graph, arrange(graph));
  assert.deepEqual(years.map(({ label }) => label), ["2000", "2001", "2002", "2003", "No year"]);
  assert.ok(places.get("2").x < places.get("1").x && places.get("1").x < places.get("3").x);
  // Many empty years between two papers still fit on the page.
  const old = graphFrom(answer([paper("1", 0, 1900), paper("2", 1, 2025)], []));
  const wide = byYear(old, arrange(old)).places;
  assert.ok(wide.get("2").x - wide.get("1").x < 1100);
});

const cluster = (cluster_id, parent_id, member_ids, overrides = {}) => ({
  cluster_id,
  parent_id,
  size: member_ids.length,
  member_ids,
  representative_ids: member_ids.slice(0, 1),
  keyphrases: [],
  label: `Topic ${cluster_id + 1}`,
  summary: null,
  label_source: "ctfidf",
  role_counts: null,
  bridges: [],
  ...overrides,
});

test("topic names switch on the same hierarchy and keep keyword-only branches", async () => {
  const { ClusterPanel } = await load("./src/graph/ClusterPanel.tsx");
  const parent = cluster(0, null, ["1", "2"], { label: "Links · Citations" });
  const children = [cluster(0, 0, ["1"]), cluster(1, 0, ["2"])];
  const graph = (root) => graphFrom(answer([paper("1", 0), paper("2", 1)], [], false, [
    { depth: 0, clusters: [root] }, { depth: 1, clusters: children },
  ]));
  const panel = (graph, names) => renderToStaticMarkup(createElement(ClusterPanel, {
    graph, names, open: true, hidden: new Set(),
  }));
  assert.doesNotMatch(panel(graph(parent), "short"), /Topic names/);
  const legacy = graph({ ...parent, label_source: "llm", label: "Citation Link Prediction", keyphrases: ["Links"] });
  assert.match(panel(legacy, "short"), /Topic names.*Short.*Citation Link Prediction/);
  assert.doesNotMatch(panel(legacy, "long"), /value="long"/);
  assert.match(panel(legacy, "long"), /value="keywords" selected.*Links/);
  const generated = graph({
    ...parent, label_source: "llm", label: "Citation Link Prediction",
    keyword_label: parent.label, long_label: "Graph Networks for Ranking and Predicting Citation Links",
  });
  assert.match(panel(generated, topicNames(null)), /Citation Link Prediction/);
  assert.match(panel(generated, "long"), /Topic names.*Long.*AI.*Graph Networks/);
  const ref = { depth: 1, clusterId: 0 };
  assert.equal(clusterBreadcrumb(generated.hierarchy, ref, "keywords"), "Links · Citations › Topic 1");
  assert.equal(clusterBreadcrumb(generated.hierarchy, ref, "long"),
    "Graph Networks for Ranking and Predicting Citation Links (AI) › Topic 1");
});

test("names on a skipped single child do not enable the topic selector", async () => {
  const { ClusterPanel } = await load("./src/graph/ClusterPanel.tsx");
  const ids = ["1", "2"];
  const graph = graphFrom(answer([paper("1", 0), paper("2", 1)], [], false, [
    { depth: 0, clusters: [cluster(0, null, ids)] },
    { depth: 1, clusters: [cluster(0, 0, ids, {
      label_source: "llm", label: "Citation Link Prediction", long_label: "Graph Networks for Ranking and Predicting Citation Links",
    })] },
  ]));
  const html = renderToStaticMarkup(createElement(ClusterPanel, { graph, names: "long", open: true, hidden: new Set() }));
  assert.match(html, /Topic 1/);
  assert.doesNotMatch(html, /Topic names|AI writes names/);
});

test("the inspector marks generated names and links, omitting legacy summaries", async () => {
  const { ClusterInspector } = await load("./src/graph/ClusterInspector.tsx");
  const long = "Graph Networks for Ranking and Predicting Citation Links in Scientific Paper Collections";
  const parent = cluster(0, null, ["1", "2"], {
    label_source: "llm", label: "Citation Link Prediction", long_label: long,
    keyword_label: "Citation Networks", summary: "Old generated summary",
  });
  const graph = graphFrom(answer([paper("1", 0), paper("2", 1)], [], false, [
    { depth: 0, clusters: [parent] },
    { depth: 1, clusters: [cluster(0, 0, ["1"]), cluster(1, 0, ["2"])] },
  ]));
  const inspect = (depth, names) => renderToStaticMarkup(createElement(ClusterInspector, {
    graph, names, hidden: new Set(), clusterRef: { depth, clusterId: 0 },
  }));
  const html = inspect(0, "long");
  assert.ok(html.includes(long));
  assert.match(html, /AI-generated name/);
  assert.doesNotMatch(html, /Old generated summary|Topic 1 \(AI\)/);
  assert.ok(inspect(1, "long").includes(long + " (AI)"));
  assert.doesNotMatch(inspect(0, "keywords"), /AI|Old generated summary/);
});

test("topic preference survives reload and tolerates blocked storage", async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
  });
  const preference = () => load("./src/graph/topicPreference.ts");
  const { saveTopicNames, savedTopicNames } = await preference();
  assert.equal(savedTopicNames(), "short");
  saveTopicNames("long");
  assert.equal((await preference()).savedTopicNames(), "long");
  Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("blocked"); } });
  assert.doesNotThrow(() => saveTopicNames("keywords"));
  assert.equal(savedTopicNames(), "short");
});

test("cluster hierarchy collapses middle wrappers, computes hydrated stats, and stays coherent across expansion", () => {
  const hierarchy = [
    { depth: 0, clusters: [cluster(0, null, ["1", "2", "3", "4"], { label: "Graph Neural Networks", representative_ids: ["1", "3"] })] },
    { depth: 1, clusters: [cluster(0, 0, ["1", "2", "3", "4"], { label: "Graph Neural Networks" })] },
    {
      depth: 2,
      clusters: [
        cluster(0, 0, ["1", "2"], { label: "Link Prediction", bridges: [{ target_cluster_id: 1, edge_count: 1, weight: 1 }] }),
        cluster(1, 0, ["3", "4"], { label: "", bridges: [{ target_cluster_id: 0, edge_count: 1, weight: 1 }] }),
      ],
    },
  ];
  const initial = graphFrom(
    answer(
      [paper("1", 0, 2020, [0, 0, 0]), paper("2", 1, 2022, [0, 0, 0]), paper("3", 1, 2021, [0, 0, 1]), paper("4", 1, 2024, [0, 0, 1])],
      [["1", "2"], ["2", "3"], ["3", "4"]],
      false,
      hierarchy,
    ),
  );

  const subs = subClusters(initial.hierarchy, { depth: 0, clusterId: 0 });
  assert.deepEqual(subs.map(({ ref }) => ref), [{ depth: 2, clusterId: 0 }, { depth: 2, clusterId: 1 }]);
  assert.equal(clusterDisplayLabel(subs[0].cluster), "Link Prediction");
  assert.equal(clusterDisplayLabel(subs[1].cluster), "Topic 2");
  assert.deepEqual(parentCluster(initial.hierarchy, { depth: 2, clusterId: 0 }), { depth: 0, clusterId: 0 });

  const hidden = new Set(["2"]);
  assert.deepEqual(clusterStats(initial, initial.hierarchy[0].clusters[0], hidden),
    { total: 4, visible: 3, yearMin: 2020, yearMax: 2024, citationsMin: 1, citationsMax: 4 });
  assert.deepEqual(clusterRepresentatives(initial, { depth: 2, clusterId: 0 }, hidden).map((p) => p.id), ["1"]);
  // Another preset can rank papers differently from the server's `representative_ids`.
  const rescored = { ...initial, papers: new Map(initial.papers).set("2", { ...initial.papers.get("2"), ok_score: { total: 0.9, active_signals: ["graph_authority"] } }) };
  assert.deepEqual(clusterRepresentatives(rescored, { depth: 2, clusterId: 0 }).map((p) => p.id), ["2", "1"]);
  // A measured 0 comes before a paper without a score.
  const zeros = { ...initial, papers: new Map(["1", "2"].map((id) => [id, { ...initial.papers.get(id), ok_score: { total: 0, active_signals: id === "2" ? ["graph_authority"] : [] } }])) };
  assert.deepEqual(clusterRepresentatives(zeros, { depth: 2, clusterId: 0 }).map((p) => p.id), ["2", "1"]);
  assert.deepEqual(clusterForPaper(initial, "3"), { depth: 2, clusterId: 1 });
  assert.equal(clusterBreadcrumb(initial.hierarchy, { depth: 2, clusterId: 1 }), "Graph Neural Networks › Topic 2");
  assert.equal(unclusteredCount(initial), 0);

  // Incremental expansion carries incompatible local cluster_path ([0]) which must not leak.
  const expansion = answer(
    [paper("2", 0, 2022, [0]), paper("9", 1, 2025, [0])],
    [["2", "9"]],
    false,
    [{ depth: 0, clusters: [cluster(0, null, ["2", "9"], { label: "Local Expansion Cluster" })] }],
  );
  const { graph: expanded, added } = extend(initial, expansion, "2");
  assert.equal(added, 1);
  assert.deepEqual(expanded.hierarchy, initial.hierarchy);
  assert.deepEqual(expanded.papers.get("2").cluster_path, [0, 0, 0]);
  assert.deepEqual(expanded.papers.get("9").cluster_path, []);
  assert.equal(clusterForPaper(expanded, "9"), undefined);
  assert.equal(unclusteredCount(expanded), 1);
});

test("related topics lead to the topics that the panel shows, and back", () => {
  // Layer 2 splits only A, so B is a cluster there too, but the panel shows it in layer 1.
  const bridge = (target_cluster_id, edge_count) => ({ target_cluster_id, edge_count, weight: edge_count });
  const hierarchy = [
    { depth: 0, clusters: [cluster(0, null, ["1", "2", "3", "4"], { label: "Root" })] },
    { depth: 1, clusters: [
      cluster(0, 0, ["1", "2"], { label: "A", bridges: [bridge(1, 4)] }),
      cluster(1, 0, ["3", "4"], { label: "B", bridges: [bridge(0, 4)] }),
    ] },
    { depth: 2, clusters: [
      cluster(0, 0, ["1"], { label: "A1", bridges: [bridge(2, 3), bridge(1, 1), bridge(9, 1)] }),
      cluster(1, 0, ["2"], { label: "A2", bridges: [bridge(0, 1)] }),
      cluster(2, 1, ["3", "4"], { label: "B", bridges: [bridge(0, 3)] }),
    ] },
  ];
  const graph = graphFrom(answer([paper("1", 0, 2021, [0, 0, 0]), paper("3", 1, 2023, [0, 1, 2])], [["1", "3"]], false, hierarchy));
  const related = (ref) => relatedClusters(hierarchy, ref).map(({ ref, cluster, edgeCount }) => [ref, cluster.label, edgeCount]);
  const start = clusterForPaper(graph, "1");
  assert.deepEqual(start, { depth: 2, clusterId: 0 });
  assert.deepEqual(related(start), [[{ depth: 1, clusterId: 1 }, "B", 3], [{ depth: 2, clusterId: 1 }, "A2", 1]]);

  const [there] = relatedClusters(hierarchy, start);
  assert.deepEqual(there.ref, clusterForPaper(graph, "3"));
  assert.equal(clusterBreadcrumb(hierarchy, there.ref), "Root › B");
  const [back] = relatedClusters(hierarchy, there.ref);
  assert.deepEqual(back.ref, { depth: 1, clusterId: 0 });
  assert.deepEqual(subClusters(hierarchy, back.ref).map(({ ref }) => ref), [start, { depth: 2, clusterId: 1 }]);
  assert.deepEqual(clusterAncestors(hierarchy, start), [{ depth: 0, clusterId: 0 }, back.ref, start]);
  assert.deepEqual(displayedCluster(hierarchy, { depth: 2, clusterId: 2 }), there.ref);
});

test("topics get their colours by size, sub-topics their parent's, and there are only eight", () => {
  const sizes = [1, 3, 2, 3, 4, 5, 6, 7, 8, 9];
  const top = sizes.map((size, id) => cluster(id, null, [], { size }));
  const hierarchy = [{ depth: 0, clusters: top }, { depth: 1, clusters: [cluster(0, 9, []), cluster(1, 9, []), cluster(2, 0, []), cluster(3, 0, [])] }];
  const at = (clusterId, depth = 0) => topicColor(hierarchy, { depth, clusterId });
  assert.deepEqual(sizes.map((_, id) => at(id)), [0, 7, 0, 8, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual([0, 1, 2, 3].map((id) => at(id, 1)), [1, 1, 0, 0]);
  assert.equal(topicColor(hierarchy, undefined), 0);
});

test("a graph that was empty takes the topics of the first paper added", () => {
  const hierarchy = [{ depth: 0, clusters: [cluster(0, null, ["1", "2"])] }];
  const { graph } = extend(graphFrom(answer([], [])), answer([paper("1", 0, 2020, [0]), paper("2", 1, 2021, [0])], [["1", "2"]], false, hierarchy), "1");
  assert.deepEqual(graph.hierarchy, hierarchy);
  assert.deepEqual(clusterForPaper(graph, "2"), { depth: 0, clusterId: 0 });
});
