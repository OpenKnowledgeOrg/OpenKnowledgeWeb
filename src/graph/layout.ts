import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import noverlap from "graphology-layout-noverlap";
import type { CorpusId } from "../api/graphTypes";
import type { PaperGraph } from "./model";

/** Papers are placed around 0, in pixels of a stage of about the size that the page has for them. */
export const STAGE = globalThis.matchMedia?.("(max-width: 767px)").matches ? { width: 340, height: 460 } : { width: 960, height: 700 };

export interface Place { x: number; y: number }
export type Places = ReadonlyMap<CorpusId, Place>;

/** Dots of 9 to 18 pixels by score, smaller where many papers share the stage. Those added later can't be compared, so they get 9. */
export function radiusOf(graph: PaperGraph): (id: CorpusId) => number {
  const scale = Math.max(0.5, Math.min(1, Math.sqrt(45 / graph.papers.size)));
  return (id) => {
    const score = graph.first.has(id) ? graph.papers.get(id)?.ok_score.total ?? 0 : 0;
    return (9 + 9 * Math.min(1, Math.max(0, score))) * (graph.seeds.has(id) ? Math.max(scale, 0.8) : scale);
  };
}

/**
 * Papers that cite each other end up close together. The same graph always looks the same, and `old` papers keep their
 * place. This takes long for many papers, so the page runs it in layout.worker.ts, where STAGE cannot know the screen.
 */
export function arrange(graph: PaperGraph, old: Places = new Map(), stage = STAGE): Places {
  const radius = radiusOf(graph);
  const net = new Graph<{ x: number; y: number; size: number; fixed: boolean }>({ type: "directed" });
  const near = new Map<CorpusId, CorpusId>();
  for (const { citing, cited } of graph.citations.values()) {
    if (old.has(citing) && !old.has(cited)) near.set(cited, citing);
    if (old.has(cited) && !old.has(citing)) near.set(citing, cited);
  }
  let index = 0;
  for (const { id, hop } of graph.papers.values()) {
    // A spiral, so that no two papers start in the same place.
    const angle = index++ * 2.39996;
    const start = old.get(near.get(id) ?? "") ?? { x: 0, y: 0 };
    const distance = old.size ? 30 + index % 40 : 20 + hop * 140 + index % 60;
    const place = old.get(id) ?? { x: start.x + distance * Math.cos(angle), y: start.y + distance * Math.sin(angle) };
    net.addNode(id, { ...place, size: radius(id), fixed: old.has(id) });
  }
  for (const { citing, cited } of graph.citations.values()) {
    if (citing !== cited) net.mergeDirectedEdge(citing, cited);
  }
  forceAtlas2.assign(net, {
    iterations: net.order > 400 ? 200 : 400,
    settings: {
      ...forceAtlas2.inferSettings(net), barnesHutOptimize: net.order > 400, adjustSizes: false,
      linLogMode: false, gravity: 1, scalingRatio: 12, slowDown: 4,
    },
  });
  if (!old.size) fill(net, stage);
  for (let step = 0; step < 150; step++) {
    noverlap.assign(net, {
      maxIterations: 1,
      settings: { margin: 5, ratio: 1, expansion: 1.1, gridSize: 20, speed: 3 },
      // It moves `fixed` papers too. Putting them back after each step makes the new ones give way.
      outputReducer: (id, place) => old.get(id) ?? place,
    });
  }
  return new Map(net.mapNodes((id, { x, y }) => [id, { x, y }]));
}

/** Stretches the drawing to the stage. */
function fill(net: Graph<{ x: number; y: number }>, stage: typeof STAGE) {
  const reach = { x: 1, y: 1 };
  const middle = { x: 0, y: 0 };
  net.forEachNode((_, { x, y }) => { middle.x += x / net.order; middle.y += y / net.order; });
  net.forEachNode((_, { x, y }) => {
    reach.x = Math.max(reach.x, Math.abs(x - middle.x));
    reach.y = Math.max(reach.y, Math.abs(y - middle.y));
  });
  net.updateEachNodeAttributes((_, node) => ({
    ...node,
    x: (node.x - middle.x) / reach.x * stage.width / 2,
    y: (node.y - middle.y) / reach.y * stage.height / 2,
  }));
}

export interface Timeline {
  places: Places;
  /** Where each year is. The last one can be the column of papers without a year. */
  years: { label: string; x: number }[];
}

/** Papers from left to right by year. Within a year they keep their order from top to bottom. */
export function byYear(graph: PaperGraph, places: Places): Timeline {
  const radius = radiusOf(graph);
  const others = [...graph.papers.keys()].filter((id) => !graph.seeds.has(id));
  const cell = 2 * Math.max(9, ...others.map(radius)) + 8;
  const rows = Math.max(1, Math.floor(STAGE.height / cell));
  const columns = new Map<number, CorpusId[]>();
  for (const { id, year } of graph.papers.values()) {
    const key = year ?? Infinity;
    columns.set(key, [...(columns.get(key) ?? []), id]);
  }
  const dated = [...columns.keys()].filter(Number.isFinite);
  const [first, last] = [Math.min(...dated), Math.max(...dated)];
  const keys = dated.length ? Array.from({ length: last - first + 1 }, (_, index) => first + index) : [];
  if (columns.has(Infinity)) keys.push(Infinity);
  const spread = new Map<CorpusId, Place>();
  const years: Timeline["years"] = [];
  let left = 0;
  for (const year of keys) {
    const ids = (columns.get(year) ?? []).sort((a, b) => places.get(a)!.y - places.get(b)!.y);
    const lanes = Math.ceil(ids.length / rows);
    // Years without papers can be narrow, or a single old paper would make the timeline too wide for a phone.
    const width = Math.max(lanes && lanes * cell + 14, year === Infinity ? 60 : Math.min(60, STAGE.width / keys.length));
    const x = left + width / 2;
    left += width;
    years.push({ label: year === Infinity ? "No year" : String(year), x });
    const used = Math.ceil(ids.length / lanes);
    const gap = Math.min(cell * 3, STAGE.height / used);
    ids.forEach((id, index) => {
      const lane = index % lanes;
      spread.set(id, {
        x: x + (lane - (lanes - 1) / 2) * cell,
        y: ids.length > 1 ? (Math.floor(index / lanes) - (used - 1) / 2) * gap : places.get(id)!.y,
      });
    });
  }
  // As tall as the stage would be at this width.
  const stretch = Math.max(1, left / STAGE.width);
  for (const place of spread.values()) {
    place.x -= left / 2;
    place.y *= stretch;
  }
  for (const year of years) year.x -= left / 2;
  return { places: spread, years };
}
