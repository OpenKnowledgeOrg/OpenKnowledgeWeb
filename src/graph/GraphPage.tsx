import { ChevronDown, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CorpusId } from "../api/graphTypes";
import type { Paper } from "../api/types";
import { FilterButton } from "../components/Filters";
import { PANEL, usePopover } from "../components/overlay";
import { CITATION_INTENTS, GRAPH_HULLS } from "../features";
import type { GraphScope, SearchState } from "../search/params";
import type { SearchResult } from "../search/useSearch";
import { useAccount } from "../user/Session";
import { GraphCanvas, type CanvasHandle } from "./GraphCanvas";
import { ClusterInspector } from "./ClusterInspector";
import { ClusterPanel } from "./ClusterPanel";
import { byYear, radiusOf } from "./layout";
import {
  clusterAt,
  clusterBreadcrumb,
  clusterForPaper,
  hiddenPapers,
  relation,
  shorten,
  titleOf,
  type ClusterRef,
  type PaperGraph,
} from "./model";
import { NodeInspector } from "./NodeInspector";
import { PaperList } from "./PaperList";
import { topShare, withPreset, type Preset, type Sort } from "./score";
import { ScorePanel } from "./ScorePanel";
import { useGraph } from "./useGraph";

const accent = "bg-[#757baf] text-white";
const pill = "ok-float px-3.5 py-1.5 rounded-full text-xs font-semibold text-ink hover:opacity-85";
const intents = [
  ["uses", "#757baf"], ["extends", "#8ea99d"], ["differences", "#a35f70"],
  ["motivation", "#d4b344"], ["similarities", "#6e91b0"], ["future work", "#aea96e"],
  ["background", "var(--graph-edge-bg)"],
] as const;

function Legend() {
  const [open, setOpen] = useState(true);
  return (
    <div className="ok-float rounded-2xl p-3 w-48">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between text-xs font-semibold text-ink">
        <span className="type-h6 text-mut">INTENT LEGEND</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "" : "rotate-180"}`} />
      </button>
      {open && <div id="graph-legend-body" className="mt-2 space-y-1.5 text-[11px] text-sec">
        {intents.map(([name, background]) => (
          <div key={name} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background }} />{name}
          </div>
        ))}
      </div>}
    </div>
  );
}

function AddPaper({ papers, graph, exploring, onAdd }: {
  papers: Paper[];
  graph: PaperGraph | undefined;
  exploring: CorpusId | undefined;
  onAdd: (id: CorpusId) => void;
}) {
  const { button, panel, close } = usePopover();
  return (
    <div>
      <button {...button} className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-95 ${accent}`}>
        <Plus size={14} /> Add Paper
      </button>
      <div {...panel} role="group" aria-label="Add paper" className={`${PANEL} overflow-y-auto`}>
        <div className="space-y-2">
          <div className="type-h6 text-mut">INJECT PAPER INTO GRAPH</div>
          {!graph ? <p className="text-xs text-sec">There is no graph yet.</p>
            : !papers.length && <p className="text-xs text-sec">Search for a paper above. The results can then be added here.</p>}
          {graph && papers.map((paper) => (
            <div key={paper.id} className="ok-recessed-soft rounded-xl p-2.5 space-y-1.5">
              <div className="text-xs font-semibold text-ink">{titleOf(paper)}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-metric text-mut">{paper.year ?? "Year unknown"} · {paper.citation_count?.toLocaleString() ?? "—"} citations</span>
                <button aria-disabled={!!exploring} onClick={() => { close(); onAdd(paper.id); }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 aria-disabled:opacity-60 ${accent}`}>
                  {graph.papers.has(paper.id) ? "Highlight Node" : "+ Inject"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const NONE: ReadonlySet<CorpusId> = new Set();

type Selection =
  | { kind: "none" }
  | { kind: "paper"; id: CorpusId }
  | { kind: "cluster"; ref: ClusterRef };

const sameSelection = (a: Selection, b: Selection) =>
  a.kind === b.kind &&
  (a.kind === "none" ||
    (a.kind === "paper" && b.kind === "paper" && a.id === b.id) ||
    (a.kind === "cluster" && b.kind === "cluster" && a.ref.depth === b.ref.depth && a.ref.clusterId === b.ref.clusterId));

const isWide = () => window.matchMedia("(min-width: 768px)").matches;

interface Props {
  scope: GraphScope;
  onScope: (scope: GraphScope) => void;
  /** The paper in the address, such as after a sign-in to save it. */
  paper: CorpusId | undefined;
  /** The search behind the graph. */
  result: SearchResult;
  filters: SearchState;
  onFilters: () => void;
  notify: (message: string) => void;
}

export default function GraphPage({ scope, onScope, paper, result, filters, onFilters, notify }: Props) {
  const papers = result.status === "success" ? result.response.data : [];
  const [hops, setHops] = useState(2);
  const [timeline, setTimeline] = useState(false);
  const [preset, setPreset] = useState<Preset>("balanced");
  const [percent, setPercent] = useState(100);
  const [sort, setSort] = useState<Sort>("closest");
  // Until someone picks a paper, cluster or none, the one in the address or the one that the graph starts from is selected.
  const [picked, setPicked] = useState<{ key: string; selection: Selection }>();
  const [clustersOpen, setClustersOpen] = useState(isWide);
  const [listed, setListed] = useState(false);
  const [undrawable, setUndrawable] = useState(false);
  const { csrf, accountsAvailable, signIn } = useAccount();
  const canvas = useRef<CanvasHandle>(null);
  const page = useRef<HTMLElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const focusInspector = useRef(false);
  // In a narrow window the toolbar wraps, and the inspector and the years start below it.
  useEffect(() => {
    const bar = toolbar.current!;
    const observer = new ResizeObserver(() => page.current!.style.setProperty("--toolbar", `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  // Keep at most one bottom list open on narrow screens when resizing down.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setListed(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const seeds = scope === "results" ? papers.map((paper) => paper.id) : [scope];
  const { state, explore, exploring, retry } = useGraph(seeds, hops, notify);
  const ready = state.status === "ready" ? state : undefined;
  const graph = ready?.graph;
  // Only for sizes and texts. The drawing and its layout keep `graph`, so another preset moves nothing.
  const scored = useMemo(() => graph && withPreset(graph, preset), [graph, preset]);
  const hidden = useMemo(() => scored
    ? new Set([...hiddenPapers(scored, filters), ...topShare(scored, percent).hidden]) : NONE, [scored, filters, percent]);
  const radius = useMemo(() => scored ? radiusOf(scored) : () => 0, [scored]);
  const years = useMemo(() => timeline && ready ? byYear(ready.graph, ready.places) : undefined, [timeline, ready]);
  // On a phone the inspector covers most of the drawing, so it waits for a tap.
  const first = graph && isWide()
    ? seeds.find((id) => graph.seeds.has(id)) ?? [...graph.seeds][0] : undefined;
  const selection: Selection = ready && picked?.key === ready.key
    ? picked.selection
    : paper && graph?.papers.has(paper)
      ? { kind: "paper", id: paper }
      : first !== undefined
        ? { kind: "paper", id: first }
        : { kind: "none" };
  const selected = selection.kind === "paper" ? selection.id : undefined;
  const node = selected !== undefined && !hidden.has(selected) ? scored?.papers.get(selected) : undefined;
  const activeClusterRef = selection.kind === "cluster" ? selection.ref : undefined;
  const activeCluster = graph && activeClusterRef ? clusterAt(graph.hierarchy, activeClusterRef) : undefined;
  const highlightedClusterIds = useMemo(
    () => (activeCluster ? new Set(activeCluster.member_ids.filter((id) => !hidden.has(id))) : undefined),
    [activeCluster, hidden],
  );
  const nodeClusterRef = graph && node ? clusterForPaper(graph, node.id) : undefined;
  const nodeClusterText = graph && nodeClusterRef ? clusterBreadcrumb(graph.hierarchy, nodeClusterRef) : undefined;

  const key = ready?.key;
  const setSelection = useCallback((next: Selection) => {
    if (key === undefined) return;
    setPicked({ key, selection: next });
  }, [key]);
  const select = useCallback((id: CorpusId | undefined) => {
    setSelection(id === undefined ? { kind: "none" } : { kind: "paper", id });
  }, [setSelection]);
  const selectCluster = useCallback((ref: ClusterRef | undefined) => {
    setSelection(ref === undefined ? { kind: "none" } : { kind: "cluster", ref });
  }, [setSelection]);
  const takeInspectorFocus = useCallback(() => {
    if (!focusInspector.current) return false;
    focusInspector.current = false;
    return true;
  }, []);
  const pick = useCallback((id: CorpusId) => { select(id); canvas.current?.show(id); }, [select]);
  const focusCluster = useCallback((ref: ClusterRef) => {
    if (!graph) return;
    const cluster = clusterAt(graph.hierarchy, ref);
    if (!cluster) return;
    const visibleIds = cluster.member_ids.filter((id) => !hidden.has(id));
    if (visibleIds.length) canvas.current?.focus(visibleIds);
  }, [graph, hidden]);
  const pickCluster = useCallback((ref: ClusterRef) => {
    selectCluster(ref);
    focusCluster(ref);
  }, [selectCluster, focusCluster]);
  const openClusterFromInspector = useCallback((ref: ClusterRef) => {
    focusInspector.current = true;
    pickCluster(ref);
  }, [pickCluster]);
  const openPaperFromInspector = useCallback((id: CorpusId) => {
    focusInspector.current = true;
    pick(id);
  }, [pick]);
  const toggleClusters = useCallback((open: boolean) => {
    setClustersOpen(open);
    if (open && !isWide()) setListed(false);
  }, []);
  const toggleListed = useCallback((open: boolean) => {
    setListed(open);
    if (open && !isWide()) setClustersOpen(false);
  }, []);

  const currentSelection = useRef<{ key: string | undefined; selection: Selection }>({ key, selection });
  currentSelection.current = { key, selection };
  const currentHidden = useRef(hidden);
  currentHidden.current = hidden;
  async function expand(id: CorpusId) {
    const before = currentSelection.current;
    const found = await explore(id);
    // Whoever has picked another paper or cluster in the meantime stays there, and a filter can hide this one by now.
    if (
      found &&
      currentSelection.current.key === before.key &&
      sameSelection(currentSelection.current.selection, before.selection) &&
      !currentHidden.current.has(found)
    ) {
      pick(found);
    }
  }
  function add(id: CorpusId) {
    if (hidden.has(id)) notify("Paper already in graph, but Min Score or a filter hides it");
    else if (graph?.papers.has(id)) {
      notify("Paper already in graph — highlighted");
      pick(id);
    } else void expand(id);
  }

  const own = graph?.papers.get([...graph.seeds][0]!) ?? papers.find((paper) => paper.id === scope);
  const title = scope === "results" ? "All Results" : own ? shorten(titleOf(own), 34) : `Paper ${scope}`;
  const reached = graph ? Math.max(0, ...[...graph.papers.values()].map((paper) => paper.hop)) : 0;
  const note = graph?.cut
    ? `Only a part: there are more papers or citations than fit here${reached < hops ? ", so further hops are missing" : ""}.` : undefined;
  const problem = scope === "results" && result.status === "idle" ? { text: "Search for papers first, or open the graph of one paper from the results." }
    : scope === "results" && result.status === "error" ? { text: result.error.message }
    : scope === "results" && result.status === "success" && !papers.length ? { text: "This search has no results to draw." }
    // The server alone knows whether the graph needs an account.
    : state.status === "error" && state.error.kind === "access" && !csrf ? accountsAvailable
      ? { text: "Sign in to see the citation graph.", action: { label: "Sign In", run: () => signIn() } }
      : { text: "The citation graph isn’t available here." }
    : state.status === "error" ? { text: state.error.message, action: { label: "Try again", run: retry } }
    : !graph ? { text: "Loading the citation graph…" }
    : !graph.papers.size ? { text: "The citation data doesn’t have this yet." }
    : undrawable ? { text: "This browser can’t draw the graph, because WebGL 2 is off or missing. The list has all papers." }
    : !graph.citations.size && graph.papers.size === graph.seeds.size ? { text: "No citations are known here yet.", low: true }
    : undefined;

  return (
    <section ref={page} id="view-graph" className="flex-1 flex gap-3 min-h-0 h-full overflow-hidden">
      {/* Fills the whole workspace, also behind the filters, so nothing in between may be positioned or transformed. */}
      <div className="absolute inset-0 graph-dot-grid">
        {ready && ready.graph.papers.size > 0 && !undrawable && (
          <GraphCanvas ref={canvas} graph={ready.graph} places={years?.places ?? ready.places} years={years?.years} radius={radius}
            hidden={hidden} highlighted={highlightedClusterIds} selected={node?.id} onSelect={select} onFail={() => setUndrawable(true)}
            frame={`${ready.key}/${timeline}`}
            label={`Citation graph with ${ready.graph.papers.size} papers and ${ready.graph.citations.size} citations. The list of papers says how each one relates to the starting ${ready.graph.seeds.size > 1 ? "papers" : "paper"}, but not which others it cites.`}
            margins={() => {
              const wide = window.matchMedia("(min-width: 768px)").matches;
              const side = wide ? 64 : 24;
              return {
                top: (toolbar.current?.offsetHeight ?? 0) + (timeline ? 56 : 34), bottom: wide ? 48 : 116, left: (area.current?.offsetLeft ?? 0) + side,
                right: window.matchMedia("(min-width: 1024px)").matches && (node || activeCluster) ? 390 : side,
              };
            }} />
        )}
      </div>
      <div ref={area} id="graph-container" className="flex-1 min-w-0 h-full overflow-hidden relative pointer-events-none">
        <div ref={toolbar} className="absolute top-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 z-30 pointer-events-none">
          <div className="ok-float rounded-full px-3.5 py-1.5 flex items-center gap-2 pointer-events-auto">
            <span className="shrink-0 w-2 h-2 rounded-full bg-[#757baf]" />
            <span className="type-h6 text-mut">SCOPE:</span>
            <h1 className="text-xs font-semibold text-ink">{title}</h1>
            {scope !== "results" && (
              <button onClick={() => onScope("results")} className="px-2 py-0.5 rounded-full ok-recessed text-[11px] font-semibold text-sec hover:text-ink">Clear</button>
            )}
            {note && (
              <span title={note} className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-mono-metric font-semibold bg-[rgba(212,179,68,0.22)] text-[#8d7319] dark:text-[#d4bd6a]">
                {graph!.papers.size} papers
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <div role="group" aria-label="Hops" className="ok-float rounded-full p-1 flex items-center gap-0.5 text-[11px] font-semibold">
              <span className="px-2.5 text-mut">Hops</span>
              {[1, 2, 3].map((n) => <button key={n} aria-pressed={n === hops} onClick={() => setHops(n)}
                className={`w-6 h-6 rounded-full ${n === hops ? accent : "text-sec"}`}>{n}</button>)}
            </div>
            <button className={pill} aria-pressed={timeline} onClick={() => setTimeline(!timeline)}>
              Timeline: <span className="font-mono-metric">{timeline ? "ON" : "OFF"}</span>
            </button>
            {GRAPH_HULLS && <button className={pill} aria-disabled onClick={() => notify("Communities aren't available yet.")}>Hulls: <span className="font-mono-metric">OFF</span></button>}
            <ScorePanel graph={scored} preset={preset} onPreset={setPreset} percent={percent} onPercent={setPercent} />
            <AddPaper papers={papers} graph={graph} exploring={exploring} onAdd={add} />
            <FilterButton state={filters} onOpen={onFilters} className="px-3.5 rounded-full ok-float" />
          </div>
        </div>
        <div role="status" className={`absolute left-1/2 -translate-x-1/2 w-max max-w-[calc(100%-2rem)] text-center text-xs text-sec ${problem && "low" in problem ? "top-[62%]" : "top-1/2"}`}>
          {problem?.text}
          {problem?.action && <button onClick={problem.action.run} className={`${pill} block mx-auto mt-3 pointer-events-auto`}>{problem.action.label}</button>}
        </div>
        {/* Scrolls in a low window. The padding keeps the shadows, which scrolling would cut off. */}
        <div className="graph-lists pointer-events-auto absolute bottom-0 left-0 z-20 p-4 pt-2.5 w-68 md:w-80 max-w-[calc(100%-8rem)] max-h-[calc(100%-var(--toolbar,8rem)-0.875rem)] overflow-y-auto space-y-2">
          {CITATION_INTENTS && <Legend />}
          {scored && scored.hierarchy.length > 0 && (
            <ClusterPanel graph={scored} hidden={hidden} selected={activeClusterRef}
              onSelect={pickCluster} open={clustersOpen} onOpen={toggleClusters} />
          )}
          {scored && scored.papers.size > 0 && <PaperList graph={scored} hidden={hidden} selected={node?.id} note={note} onSelect={pick}
            sort={sort} onSort={setSort} open={listed} onOpen={toggleListed} />}
        </div>
        <div className="ok-float rounded-xl p-1 flex items-center gap-0.5 pointer-events-auto absolute bottom-4 right-4 z-20">
          {[1.18, 0.85, 0].map((factor) => (
            <button key={factor} title={factor === 0 ? "Reset Zoom & Pan" : factor > 1 ? "Zoom In" : "Zoom Out"}
              onClick={() => factor ? canvas.current?.zoom(factor) : canvas.current?.fit()}
              className={`h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-ink ${factor ? "w-8" : "px-2.5 font-mono-metric text-xs font-semibold"}`}>
              {factor === 0 ? "Fit" : factor > 1 ? <Plus size={16} /> : <Minus size={16} />}
            </button>
          ))}
        </div>
        {graph && node && <NodeInspector node={node} relation={relation(graph, node.id)} later={!graph.first.has(node.id)}
          clusterLabel={nodeClusterText}
          onOpenCluster={nodeClusterRef ? () => openClusterFromInspector(nodeClusterRef) : undefined}
          takeFocus={takeInspectorFocus}
          exploring={exploring} onExplore={() => void expand(node.id)} notify={notify}
          onClose={() => { select(undefined); document.getElementById("graph-papers")?.focus(); }} />}
        {scored && !node && activeClusterRef && activeCluster && (
          <ClusterInspector
            graph={scored}
            clusterRef={activeClusterRef}
            hidden={hidden}
            takeFocus={takeInspectorFocus}
            onSelectCluster={openClusterFromInspector}
            onSelectPaper={openPaperFromInspector}
            onClose={() => { selectCluster(undefined); document.getElementById("graph-clusters")?.focus(); }}
          />
        )}
      </div>
    </section>
  );
}
