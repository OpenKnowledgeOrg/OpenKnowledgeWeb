import assert from "node:assert/strict";
import test from "node:test";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path, { configFile: false })).module;
const { graphFragment, graphFromUrl, searchFromUrl, stateFromUrl } = await load("./src/search/params.ts");
const { extend, graphFrom, hiddenPapers, MAX_PAPERS, relation, roomFor } = await load("./src/graph/model.ts");
const { arrange, byYear } = await load("./src/graph/layout.ts");

const paper = (id, hop, year = 2000 + Number(id)) =>
  ({ id, hop, year, title: `Paper ${id}`, citation_count: Number(id), ok_score: { total: 0.5 } });
const answer = (nodes, edges, cut = false) => ({
  nodes,
  edges: edges.map(([citing, cited]) => ({ citing, cited })),
  provenance: { nodes_truncated: cut, edges_truncated: false },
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
