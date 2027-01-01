import "./webgl";
import Graph from "graphology";
import Sigma from "sigma";
import { extremityArrow, pathLine, sdfCircle, type FragmentLayer } from "sigma/rendering";
import type { StylesDeclaration } from "sigma/types";
import { animateNodes } from "sigma/utils";
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { CorpusId } from "../api/graphTypes";
import { STAGE, type Places, type Timeline } from "./layout";
import { nodeLabel, type PaperGraph } from "./model";

interface Dot { x: number; y: number; size: number; label: string; seed: boolean; later: boolean }
type Line = Record<string, never>;
interface Chosen { isSelected: boolean; isDimmed: boolean }
interface Look { ink: string; card: string; line: string; crowded: boolean }

export interface CanvasHandle {
  zoom: (factor: number) => void;
  fit: () => void;
  /** Brings a paper to the middle, one that is about to be added as soon as it is there. */
  show: (id: CorpusId) => void;
  /** Frames the given visible papers on the canvas, such as the members of a selected cluster. */
  focus: (ids: Iterable<CorpusId>) => void;
}

const ACCENT = "#757baf";
/** From the edge of a selected dot to the outside of its ring. */
const RING = 7;

/** A dot with a rim in the colour of cards, the other way round if it is hollow. A selected one has a ring around it, with a gap. */
const dot: FragmentLayer = {
  name: "dot",
  uniforms: [],
  // 5121 is WebGL's UNSIGNED_BYTE and 5126 its FLOAT.
  attributes: [
    { name: "fill", size: 4, type: 5121, normalized: true, source: "color" },
    { name: "rim", size: 4, type: 5121, normalized: true, source: "rim" },
    { name: "ring", size: 1, type: 5126, source: "ring" },
    { name: "hollow", size: 1, type: 5126, source: "hollow" },
  ],
  glsl: `
vec4 layer_dot(vec4 fill, vec4 rim, float ring, float hollow) {
  float inside = -context.sdf / context.pixelToUV - ring;
  if (ring > 0.0 && inside < -0.5) {
    return vec4(fill.rgb, fill.a * (1.0 - smoothstep(2.0, 3.0, inside + ring)));
  }
  float edge = min(2.0, mix(0.25, 0.4, hollow) / context.pixelToUV);
  return mix(mix(rim, fill, hollow), mix(fill, rim, hollow), smoothstep(edge - 0.5, edge + 0.5, inside));
}`,
};

const primitives = {
  nodes: {
    shapes: [sdfCircle()],
    variables: { rim: { type: "color", default: "#ffffff" }, ring: { type: "number", default: 0 }, hollow: { type: "number", default: 0 } },
    layers: [dot],
    label: { margin: 4, font: { family: "Inter, sans-serif", weight: "500" } },
  },
  edges: { paths: [pathLine()], extremities: [extremityArrow()] },
} as const;

type View = Sigma<Dot, Line, {}, Chosen, {}, Look, typeof primitives>;

const styles: StylesDeclaration<Dot, Line, Chosen, {}, Look, { rim: string; ring: number; hollow: number }> = {
  nodes: [
    {
      x: { attribute: "x" },
      y: { attribute: "y" },
      size: { attribute: "size" },
      color: ACCENT,
      rim: (_dot, _state, { card }) => card,
      ring: 0,
      hollow: ({ later }) => Number(later),
      cursor: "pointer",
      label: { attribute: "label" },
      labelFont: "Inter, sans-serif",
      labelSize: 11,
      labelPosition: "below",
      labelColor: (_dot, _state, { ink }) => ink,
      labelVisibility: ({ seed }, { isHovered, isSelected }) => seed || isHovered || isSelected ? "visible" : "auto",
      visibility: (_dot, { isHidden }) => isHidden ? "hidden" : "visible",
      depth: ({ seed }, { isHovered, isSelected }) => seed || isHovered || isSelected ? "topNodes" : "nodes",
      // With labels at two depths, Sigma 4.0.3 loses those of the lower one in a frame where nothing changed.
      labelDepth: "topNodes",
    },
    {
      whenState: "isDimmed",
      then: {
        color: (_dot, _state, { line }) => line,
        opacity: 0.35,
        labelVisibility: (_dot, { isHovered, isSelected }) => isHovered || isSelected ? "visible" : "hidden",
      },
    },
    { whenState: "isSelected", then: { ring: RING, size: ({ size }) => size + RING } },
  ],
  edges: [
    {
      color: (_line, _state, { line }) => line,
      size: 1.2,
      opacity: 0.55,
      head: "arrow",
      visibility: (_line, { isHidden }) => isHidden ? "hidden" : "visible",
      depth: "edges",
    },
    {
      whenState: "isHighlighted",
      then: {
        color: ACCENT,
        size: (_line, _state, { crowded }) => crowded ? 1.2 : 2,
        opacity: (_line, _state, { crowded }) => crowded ? 0.45 : 1,
        depth: "topEdges",
      },
    },
  ],
};

function colors(): Omit<Look, "crowded"> {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  return { ink: color("--text-primary"), card: color("--bg-card"), line: color("--graph-edge-bg") };
}

const duration = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450;

/** Room for the controls that lie over the drawing. */
interface Margins { top: number; right: number; bottom: number; left: number }

function fit(view: View, margins: Margins, animated: boolean, subset?: ReadonlySet<CorpusId>) {
  const { width, height } = view.getDimensions();
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  view.getGraph().forEachNode((id, { x, y, size }) => {
    if (view.getNodeState(id).isHidden) return;
    if (subset && !subset.has(id)) return;
    const at = view.graphToViewport({ x, y });
    box.left = Math.min(box.left, at.x - size);
    box.right = Math.max(box.right, at.x + size);
    box.top = Math.min(box.top, at.y - size);
    box.bottom = Math.max(box.bottom, at.y + size);
  });
  if (box.left > box.right) return;
  const camera = view.getCamera();
  const room = {
    width: Math.max(80, width - margins.left - margins.right),
    height: Math.max(80, height - margins.top - margins.bottom),
  };
  const change = Math.max((box.right - box.left) / room.width, (box.bottom - box.top) / room.height);
  // A few papers would otherwise fill the page.
  const ratio = Math.max(camera.getState().ratio * change, 0.6);
  const grown = ratio / camera.getState().ratio;
  // What has to be in the middle of the canvas, so that the papers are in the middle of the room.
  const { x, y } = view.viewportToFramedGraph({
    x: (box.left + box.right) / 2 - (margins.left - margins.right) / 2 * grown,
    y: (box.top + box.bottom) / 2 - (margins.top - margins.bottom) / 2 * grown,
  });
  const state = { x, y, ratio, angle: 0 };
  if (animated && duration()) void camera.animate(state, { duration: duration() });
  else camera.setState(state);
}

interface Props {
  graph: PaperGraph;
  places: Places;
  radius: (id: CorpusId) => number;
  years: Timeline["years"] | undefined;
  hidden: ReadonlySet<CorpusId>;
  highlighted?: ReadonlySet<CorpusId> | undefined;
  selected: CorpusId | undefined;
  onSelect: (id: CorpusId | undefined) => void;
  /** This browser cannot draw it. */
  onFail: () => void;
  margins: () => Margins;
  /** The whole graph comes into view whenever this changes. */
  frame: string;
  label: string;
  ref: Ref<CanvasHandle>;
}

export function GraphCanvas({ graph, places, radius, years, hidden, highlighted, selected, onSelect, onFail, margins, frame, label, ref }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const axis = useRef<HTMLDivElement>(null);
  const view = useRef<View>(undefined);
  const framed = useRef("");
  const awaited = useRef<CorpusId>(undefined);
  const latest = useRef({ onSelect, onFail, margins, years });
  latest.current = { onSelect, onFail, margins, years };

  const show = useCallback((id: CorpusId) => {
    const sigma = view.current;
    awaited.current = sigma?.getGraph().hasNode(id) ? undefined : id;
    if (!sigma || awaited.current) return;
    const { x, y } = sigma.viewportToFramedGraph(sigma.graphToViewport(sigma.getGraph().getNodeAttributes(id)));
    void sigma.getCamera().animate({ x, y }, { duration: duration() || 1 });
  }, []);

  useImperativeHandle(ref, () => ({
    zoom: (factor) => {
      const camera = view.current?.getCamera();
      if (camera) void camera.animate({ ratio: camera.getBoundedRatio(camera.getState().ratio / factor) }, { duration: duration() || 1 });
    },
    fit: () => { if (view.current) fit(view.current, latest.current.margins(), true); },
    show,
    focus: (ids) => {
      if (!view.current) return;
      const subset = new Set(ids);
      if (subset.size) fit(view.current, latest.current.margins(), true, subset);
    },
  }), []);

  useEffect(() => {
    const container = stage.current!;
    let sigma: View;
    try {
      sigma = new Sigma<Dot, Line, {}, Chosen, {}, Look, typeof primitives>(new Graph<Dot, Line>({ type: "directed" }), container, {
        primitives,
        styles,
        customNodeState: { isSelected: false, isDimmed: false },
        customGraphState: { ...colors(), crowded: false },
        settings: {
          itemSizesReference: "screen",
          // Dots shrink a little on the way out, but can still be seen and tapped.
          zoomToSizeRatioFunction: (ratio) => Math.sqrt(Math.min(ratio, 2)),
          enableCameraRotation: false,
          enableCameraMouseRotation: false,
          stagePadding: 0,
          labelGridCellSize: 210,
          nodeLabelEvents: "extend",
          labelRenderedSizeThreshold: 4,
          minCameraRatio: 0.05,
          maxCameraRatio: 30,
          ...(!duration() && { zoomDuration: 1, doubleClickZoomingDuration: 1, inertiaDuration: 1, inertiaRatio: 0 }),
        },
      });
    } catch {
      latest.current.onFail();
      return;
    }
    view.current = sigma;
    // A fixed frame, so that new papers do not move the others.
    sigma.setCustomBBox({ x: [-STAGE.width / 2, STAGE.width / 2], y: [-STAGE.height / 2, STAGE.height / 2] });
    sigma.on("clickNode", ({ node }) => latest.current.onSelect(node));
    sigma.on("clickStage", () => latest.current.onSelect(undefined));
    sigma.on("afterRender", () => {
      let free = -Infinity;
      latest.current.years?.forEach(({ x }, index) => {
        const mark = axis.current?.children[index] as HTMLElement | undefined;
        if (!mark) return;
        const at = sigma.graphToViewport({ x, y: 0 }).x;
        const room = at >= free;
        mark.style.transform = `translateX(${at}px)`;
        mark.style.visibility = room ? "visible" : "hidden";
        if (room) free = at + 48;
      });
    });
    const theme = new MutationObserver(() => sigma.setGraphState(colors()));
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    const size = new ResizeObserver(() => {
      sigma.resize();
      sigma.refresh({ partialGraph: { nodes: [], edges: [] }, skipIndexation: true });
    });
    size.observe(container);
    return () => {
      theme.disconnect();
      size.disconnect();
      view.current = undefined;
      framed.current = "";
      sigma.kill();
    };
  }, []);

  useEffect(() => {
    const sigma = view.current;
    if (!sigma) return;
    const net = sigma.getGraph();
    net.forEachNode((id) => { if (!graph.papers.has(id)) net.dropNode(id); });
    const targets: Record<string, { x: number; y: number }> = {};
    for (const paper of graph.papers.values()) {
      const place = places.get(paper.id)!;
      const looks = { size: radius(paper.id), label: nodeLabel(paper), seed: graph.seeds.has(paper.id), later: !graph.first.has(paper.id) };
      if (net.hasNode(paper.id)) {
        net.mergeNodeAttributes(paper.id, looks);
        targets[paper.id] = place;
      } else net.addNode(paper.id, { ...looks, ...place });
    }
    for (const [key, { citing, cited }] of graph.citations) {
      if (!net.hasEdge(key)) net.addEdgeWithKey(key, citing, cited);
    }
    const settle = () => {
      if (framed.current !== frame) fit(sigma, latest.current.margins(), framed.current !== "");
      framed.current = frame;
      if (awaited.current) show(awaited.current);
    };
    const moving = Object.entries(targets).some(([id, { x, y }]) => {
      const now = net.getNodeAttributes(id);
      return now.x !== x || now.y !== y;
    });
    if (moving && duration()) return animateNodes(net, targets, { duration: duration() }, settle);
    for (const [id, place] of Object.entries(targets)) net.mergeNodeAttributes(id, place);
    sigma.refresh();
    settle();
  }, [graph, places, radius, frame]);

  useEffect(() => {
    const sigma = view.current;
    if (!sigma) return;
    const net = sigma.getGraph();
    const dimming = highlighted !== undefined && highlighted.size > 0;
    for (const id of net.nodes()) {
      sigma.setNodeState(id, {
        isHidden: hidden.has(id),
        isSelected: id === selected,
        isDimmed: dimming && !highlighted.has(id),
      });
    }
    let highlightedEdges = 0;
    net.forEachEdge((edge, _attributes, citing, cited) => {
      const isHidden = hidden.has(citing) || hidden.has(cited);
      const isHighlighted =
        citing === selected ||
        cited === selected ||
        (dimming && highlighted.has(citing) && highlighted.has(cited));
      if (isHighlighted && !isHidden) highlightedEdges += 1;
      sigma.setEdgeState(edge, { isHidden, isHighlighted });
    });
    // Many bold lines would cover the papers.
    sigma.setGraphState({ crowded: highlightedEdges > 80 });
  }, [graph, hidden, highlighted, selected]);

  return (
    <>
      <div ref={axis} aria-hidden="true" className="absolute inset-x-0 top-[calc(var(--toolbar)+1.375rem)] bottom-4 overflow-hidden pointer-events-none">
        {years?.map(({ label }) => (
          <div key={label} className="absolute inset-y-0 left-0 w-0 invisible">
            <div className="absolute top-6 bottom-0 border-l-[1.5px] border-dashed ok-divider" />
            <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono-metric text-[11px] text-mut">{label}</span>
          </div>
        ))}
      </div>
      <div ref={stage} role="img" aria-label={label} className="absolute inset-0 select-none" />
    </>
  );
}
