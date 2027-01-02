import { ChevronDown, Minus, Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { CorpusId } from "../api/graphTypes";
import type { Paper } from "../api/types";
import { activeFilters, FilterButton, Filters } from "../components/Filters";
import { PANEL, usePopover } from "../components/overlay";
import { CITATION_INTENTS, GRAPH_HULLS } from "../features";
import { FeedbackButton } from "../feedback/Feedback";
import { EMPTY_STATE, type GraphScope, type SearchState } from "../search/params";
import type { SearchResult } from "../search/useSearch";
import { useMedia } from "../useMedia";
import { useAccount } from "../user/Session";
import { GraphCanvas, LOW_AND_WIDE, type CanvasHandle } from "./GraphCanvas";
import { ClusterInspector } from "./ClusterInspector";
import { ClusterPanel, TopicDot } from "./ClusterPanel";
import { byYear, radiusOf } from "./layout";
import {
  clusterAt,
  clusterBreadcrumb,
  clusterForPaper,
  hiddenPapers,
  relation,
  titleOf,
  topicColor,
  type TopicNames,
  type ClusterRef,
  type PaperGraph,
} from "./model";
import { NodeInspector } from "./NodeInspector";
import { PaperList, Partial } from "./PaperList";
import { topShare, withPreset, type Preset, type Sort } from "./score";
import { ScorePanel } from "./ScorePanel";
import { savedTopicNames, saveTopicNames } from "./topicPreference";
import { useGraph } from "./useGraph";

const accent = "bg-[var(--accent-fill)] text-white";
const tool = "h-8 px-2.5 max-sm:px-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5";
const plain = `${tool} text-ink hover:bg-black/5 dark:hover:bg-white/5`;
const intents = [
  ["uses", "#757baf"], ["extends", "#8ea99d"], ["differences", "#a35f70"],
  ["motivation", "#d4b344"], ["similarities", "#6e91b0"], ["future work", "#aea96e"],
  ["background", "var(--graph-edge-bg)"],
] as const;

/** On a phone the score panel says the same. */
function MarkLegend() {
  return (
    <div className="ok-float rounded-xl px-3 py-1 w-max max-md:hidden text-[11px] text-sec">
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-current" />Size: OK-Score, starting papers larger
      </span>
      <span className="flex items-center gap-1.5">
        <TopicDot color={0} later className="" />Added later, not ranked
      </span>
    </div>
  );
}

function Legend() {
  const [open, setOpen] = useState(true);
  return (
    <div className="ok-float rounded-2xl p-3 w-48">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between text-xs font-semibold text-ink">
        <span className="type-h6 text-sec">INTENT LEGEND</span>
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
      <button {...button} className={`${tool} hover:opacity-95 ${accent}`}>
        <Plus size={14} /><span className="max-sm:sr-only">Add<span className="sr-only"> paper</span></span>
      </button>
      <div {...panel} role="group" aria-label="Add paper" className={`${PANEL} overflow-y-auto`}>
        <div className="space-y-2">
          <div className="type-h6 text-sec">ADD PAPER</div>
          {!graph ? <p className="text-xs text-sec">There is no graph yet.</p>
            : !papers.length && <p className="text-xs text-sec">Search for a paper above. The results can then be added here.</p>}
          {graph && papers.map((paper) => (
            <div key={paper.id} className="ok-recessed-soft rounded-xl p-2.5 space-y-1.5">
              <div className="text-xs font-semibold text-ink">{titleOf(paper)}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-metric text-sec">{paper.year ?? "Year unknown"} · {paper.citation_count?.toLocaleString() ?? "—"} citations</span>
                <button aria-disabled={!!exploring} onClick={() => { close(); onAdd(paper.id); }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 aria-disabled:opacity-60 ${accent}`}>
                  {graph.papers.has(paper.id) ? "Show paper" : "Add"}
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

type Bring = "always" | "covered" | undefined;

const sameSelection = (a: Selection, b: Selection) =>
  a.kind === b.kind &&
  (a.kind === "none" ||
    (a.kind === "paper" && b.kind === "paper" && a.id === b.id) ||
    (a.kind === "cluster" && b.kind === "cluster" && a.ref.depth === b.ref.depth && a.ref.clusterId === b.ref.clusterId));

const isWide = () => window.matchMedia("(min-width: 48rem)").matches;
/** Whether the details are beside the drawing. On a phone they are above it, unless it lies on its side. See styles.css. */
const isBeside = () => window.matchMedia(`(min-width: 48rem), ${LOW_AND_WIDE}`).matches;

function CutNote({ note, bar }: { note: string; bar: RefObject<HTMLElement | null> }) {
  const { button, panel } = usePopover(bar);
  return (
    <>
      <button {...button} type="button" className="lg:hidden shrink-0 h-8 px-1.5 ml-auto rounded-lg flex items-center gap-1 text-[11px] text-sec hover:text-ink"><Partial /></button>
      <div {...panel} role="note" className={PANEL}>{note}</div>
    </>
  );
}

interface Props {
  scope: GraphScope;
  onScope: (scope: GraphScope) => void;
  /** The paper in the address, such as after a sign-in to save it. */
  paper: CorpusId | undefined;
  /** The search behind the graph. */
  result: SearchResult;
  filters: SearchState;
  onFilters: (next: SearchState) => void;
  collapsed: boolean;
  onCollapsed: (collapsed: boolean) => void;
  notify: (message: string) => void;
  notice: string;
}

export default function GraphPage({ scope, onScope, paper, result, filters, onFilters, collapsed, onCollapsed, notify, notice }: Props) {
  const papers = result.status === "success" ? result.response.data : [];
  const [hops, setHops] = useState(2);
  const [timeline, setTimeline] = useState(false);
  const [preset, setPreset] = useState<Preset>("balanced");
  const [percent, setPercent] = useState(100);
  const [sort, setSort] = useState<Sort>("closest");
  // Until someone picks a paper, cluster or none, the one in the address or the one that the graph starts from is selected.
  // `bring` also moves the drawing there, always or only if the controls would cover it.
  const [picked, setPicked] = useState<{ key: string; selection: Selection; bring: Bring }>();
  const [names, setNames] = useState(savedTopicNames);
  function chooseNames(next: TopicNames) {
    setNames(next);
    saveTopicNames(next);
  }
  const [preview, setPreview] = useState<ClusterRef>();
  const [topicsOpen, setTopicsOpen] = useState(true);
  const [papersOpen, setPapersOpen] = useState(false);
  const [dialogs, setDialogs] = useState(0);
  const [folded, setFolded] = useState(false);
  // Otherwise only one of the two lists is open at a time.
  const roomy = useMedia("(min-width: 64rem) and (min-height: 50rem)");
  const [undrawable, setUndrawable] = useState(false);
  const { csrf, accountsAvailable, signIn } = useAccount();
  const canvas = useRef<CanvasHandle>(null);
  const page = useRef<HTMLElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const fullTitle = useRef<HTMLSpanElement>(null);
  const [titleClosed, setTitleClosed] = useState(false);
  const focusInspector = useRef(false);
  /** What opened the details, which gets the focus back. */
  const opener = useRef<HTMLElement>(undefined);
  // In a narrow window the toolbar wraps, and the details and the years start below it.
  useEffect(() => {
    const bar = toolbar.current!;
    const observer = new ResizeObserver(() => page.current!.style.setProperty("--toolbar", `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => observer.disconnect();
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
  const previewed = graph && preview ? clusterAt(graph.hierarchy, preview) : undefined;
  const [shownMembers, highlighted] = useMemo(() => [activeCluster, previewed ?? activeCluster].map((cluster) =>
    cluster && new Set(cluster.member_ids.filter((id) => !hidden.has(id)))), [activeCluster, previewed, hidden]);
  const nodeClusterRef = graph && node ? clusterForPaper(graph, node.id) : undefined;
  const nodeClusterText = graph && nodeClusterRef ? clusterBreadcrumb(graph.hierarchy, nodeClusterRef, names) : undefined;

  const key = ready?.key;
  const setSelection = useCallback((next: Selection, bring?: Bring) => {
    setPreview(undefined);
    const active = document.activeElement;
    if (!active?.closest("#graph-inspector")) {
      opener.current = active instanceof HTMLElement && page.current?.contains(active) ? active : undefined;
    }
    if (key !== undefined) setPicked({ key, selection: next, bring });
  }, [key]);
  const select = useCallback((id: CorpusId | undefined) => {
    setSelection(id === undefined ? { kind: "none" } : { kind: "paper", id }, isWide() ? "covered" : "always");
    opener.current = undefined;
  }, [setSelection]);
  const closeDialog = () => dialog.current?.close();
  const pick = (id: CorpusId) => setSelection({ kind: "paper", id }, "always");
  function pickCluster(ref: ClusterRef) {
    setSelection({ kind: "cluster", ref }, "always");
    closeDialog();
  }
  // Once the details are on the page, which take a part of the room. A topic without visible papers shows what is left.
  const empty = shownMembers?.size === 0;
  useEffect(() => {
    if (!picked?.bring || picked.key !== key) return;
    if (picked.selection.kind === "paper") canvas.current?.show(picked.selection.id, picked.bring === "covered");
    else if (shownMembers) canvas.current?.focus(shownMembers);
  }, [picked, empty]);
  // The details have grown over the drawing.
  useEffect(() => {
    if (folded) return;
    if (node) canvas.current?.show(node.id, true);
    else if (shownMembers) canvas.current?.focus(shownMembers);
  }, [folded]);
  function reset() {
    // A copy, since a draft in Filters belongs to the state it was made in and would come back with it.
    onFilters({ ...EMPTY_STATE });
    setPercent(100);
    notify("All filters reset");
  }
  const topicsShown = topicsOpen && (roomy || !papersOpen);
  /** Goes back to what opened them, or else to their section, or to what opens that. */
  function closeDetails() {
    const back = opener.current;
    setSelection({ kind: "none" });
    for (const at of [back, activeClusterRef ? "#graph-clusters" : "#graph-papers", "#graph-view-panel", "#view-graph [aria-controls=left-sidebar]"]) {
      const control = typeof at === "string" ? document.querySelector<HTMLElement>(at) : at;
      control?.focus();
      if (control && document.activeElement === control) return;
    }
  }

  useEffect(() => {
    function leave({ key, target, defaultPrevented }: KeyboardEvent) {
      // A dialog or panel that is open closes first.
      if (key !== "Escape" || defaultPrevented || document.querySelector("dialog:modal, :popover-open")) return;
      if (fullTitle.current?.getClientRects().length) return setTitleClosed(true);
      if (!node && !activeCluster) return;
      if (target === document.body || page.current?.contains(target as Node)) closeDetails();
    }
    document.addEventListener("keydown", leave);
    return () => document.removeEventListener("keydown", leave);
  });

  const takeInspectorFocus = useCallback(() => {
    if (!focusInspector.current) return false;
    focusInspector.current = false;
    return true;
  }, []);
  function openClusterFromInspector(ref: ClusterRef) {
    focusInspector.current = true;
    pickCluster(ref);
  }
  function openPaperFromInspector(id: CorpusId) {
    focusInspector.current = true;
    pick(id);
  }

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
    if (hidden.has(id)) notify("Paper already in graph, but the score cutoff or a filter hides it");
    else if (graph?.papers.has(id)) {
      notify("Paper already in graph — highlighted");
      pick(id);
    } else void expand(id);
  }

  const own = graph?.papers.get([...graph.seeds][0]!) ?? papers.find((paper) => paper.id === scope);
  const title = scope === "results" ? "All Results" : own ? titleOf(own) : `Paper ${scope}`;
  const filtered = activeFilters(filters) > 0;
  const hiddenBy = [filtered && "your filters", percent < 100 && "the score cutoff"].filter(Boolean).join(" and ") || undefined;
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

  const sections = scored && scored.papers.size > 0 && (
    <>
      {scored.hierarchy.length > 0 && (
        <ClusterPanel graph={scored} names={names} onNames={chooseNames} hidden={hidden} selected={activeClusterRef} onSelect={pickCluster} onPreview={setPreview}
          open={topicsShown}
          onOpen={(open) => { setTopicsOpen(open); if (open && !roomy) setPapersOpen(false); }} />
      )}
      <PaperList graph={scored} names={names} hidden={hidden} selected={node?.id} note={note} percent={percent} preset={preset} onSelect={pick} onDone={closeDialog}
        sort={sort} onSort={setSort} open={papersOpen} onOpen={setPapersOpen} shown={dialogs} />
    </>
  );

  return (
    <section ref={page} id="view-graph" className="flex-1 flex min-h-0 h-full overflow-hidden">
      {/* Fills the whole workspace, also behind the sidebar, so nothing in between may be positioned or transformed. */}
      <div className="absolute inset-0 graph-dot-grid">
        {ready && ready.graph.papers.size > 0 && !undrawable && (
          <GraphCanvas ref={canvas} names={names} graph={ready.graph} places={years?.places ?? ready.places} years={years?.years} radius={radius}
            hidden={hidden} highlighted={highlighted} selected={node?.id} onSelect={select} onFail={() => setUndrawable(true)}
            frame={`${ready.key}/${timeline}`}
            onLayout={() => shownMembers ? canvas.current?.focus(shownMembers) : canvas.current?.fit()}
            label={`Citation graph with ${ready.graph.papers.size} papers and ${ready.graph.citations.size} citations. The list of papers says how each one relates to the starting ${ready.graph.seeds.size > 1 ? "papers" : "paper"}, but not which others it cites.`}
            margins={() => {
              const beside = isBeside();
              const side = isWide() ? 64 : 24;
              // In a low window the corner with the zoom bar has to do without a margin of its own.
              const low = window.matchMedia("(max-height: 30rem)").matches;
              const details = area.current!.querySelector<HTMLElement>("#graph-inspector");
              return {
                top: !beside && details ? details.offsetTop + details.offsetHeight + 20 : toolbar.current!.offsetHeight + (timeline ? 64 : low ? 24 : 36),
                bottom: low ? 16 : 76,
                left: area.current!.offsetLeft + side,
                right: beside && details ? details.offsetWidth + 16 + side : side,
              };
            }} />
        )}
      </div>
      <Filters state={filters} onNavigate={onFilters} notify={notify} dialog={dialog} notice={notice}
        collapsed={collapsed} onCollapsed={onCollapsed} graph={{ percent, onReset: reset, sections }} />
      <div ref={area} id="graph-container" className="flex-1 min-w-0 h-full overflow-hidden relative pointer-events-none">
        {/* Beside the details in a wide window. */}
        <div ref={toolbar} className="ok-float rounded-2xl p-1 absolute top-4 left-4 max-w-[calc(100%-2rem)] xl:max-w-[calc(100%-22rem)] max-md:right-4 flex flex-wrap md:flex-nowrap items-center gap-x-1 z-30 pointer-events-auto">
          <div onBlur={() => setTitleClosed(false)} onMouseLeave={() => setTitleClosed(false)} className="min-w-0 max-md:w-full flex items-center gap-1 pl-2.5">
            <h1 className="text-xs font-semibold text-ink truncate max-w-56">{title}</h1>
            {scope !== "results" && <>
              <button onClick={() => onScope("results")} aria-label="Return to all results" title="Return to all results"
                className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-sec hover:text-ink hover:bg-black/5 dark:hover:bg-white/5"><X size={14} /></button>
              <span ref={fullTitle} aria-hidden="true" className={`hidden ${titleClosed ? "" : "[h1:hover~&]:block [:focus-visible+&]:block"} absolute top-full left-0 mt-2 w-max max-w-80 ok-float rounded-xl px-3 py-2 text-xs text-ink`}>{title}</span>
            </>}
            {note && <CutNote note={note} bar={toolbar} />}
            <FilterButton id="graph-view-panel" label={<>Filters &amp; papers<span className="sr-only">, with topics</span></>} count={activeFilters(filters) + Number(percent < 100)}
              onOpen={() => { dialog.current?.showModal(); setDialogs((count) => count + 1); }} className={`h-8 px-2.5 max-sm:px-1.5 rounded-lg whitespace-nowrap ${note ? "" : "ml-auto"}`} />
          </div>
          <div className="shrink-0 max-md:w-full flex items-center md:gap-1 max-md:justify-between">
            <div role="group" aria-label="Hops" className="flex items-center gap-0.5 text-xs font-semibold md:border-l ok-divider">
              <span className="px-2.5 max-sm:pr-1.5 text-sec font-normal">Hops</span>
              {[1, 2, 3].map((n) => <button key={n} aria-pressed={n === hops} onClick={() => setHops(n)}
                className={`w-7 h-7 rounded-lg ${n === hops ? accent : "text-sec hover:text-ink"}`}>{n}</button>)}
            </div>
            <button className={timeline ? `${tool} ${accent}` : plain} aria-pressed={timeline} onClick={() => setTimeline(!timeline)}>Timeline</button>
            {GRAPH_HULLS && <button className={plain} aria-disabled onClick={() => notify("Communities aren't available yet.")}>Hulls</button>}
            <ScorePanel graph={scored} preset={preset} onPreset={setPreset} percent={percent} onPercent={setPercent} className={plain} />
            <AddPaper papers={papers} graph={graph} exploring={exploring} onAdd={add} />
          </div>
        </div>
        <div role="status" className={`absolute left-1/2 -translate-x-1/2 w-max max-w-[calc(100%-2rem)] text-center text-xs text-sec ${problem && "low" in problem ? "top-[62%]" : "top-1/2"}`}>
          {problem?.text}
          {problem?.action && <button onClick={problem.action.run} className={`${plain} ok-float mx-auto mt-3 pointer-events-auto`}>{problem.action.label}</button>}
        </div>
        {graph && graph.papers.size > 0 && !undrawable && (
          <div className="absolute bottom-4 left-4 z-10 space-y-2">
            {CITATION_INTENTS && <div className="pointer-events-auto"><Legend /></div>}
            <MarkLegend />
          </div>
        )}
        <div className="ok-float rounded-xl p-1 flex items-center gap-0.5 pointer-events-auto absolute bottom-4 right-4 z-20">
          {[1.18, 0.85, 0].map((factor) => (
            <button key={factor} title={factor === 0 ? "Reset Zoom & Pan" : factor > 1 ? "Zoom In" : "Zoom Out"}
              onClick={() => factor ? canvas.current?.zoom(factor) : canvas.current?.fit()}
              className={`h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-ink ${factor ? "w-8" : "px-2.5 font-mono-metric text-xs font-semibold"}`}>
              {factor === 0 ? "Fit" : factor > 1 ? <Plus size={16} /> : <Minus size={16} />}
            </button>
          ))}
          <FeedbackButton place="bar" />
        </div>
        {graph && node && <NodeInspector node={node} relation={relation(graph, node.id)} later={!graph.first.has(node.id)}
          clusterLabel={nodeClusterText} topic={topicColor(graph.hierarchy, nodeClusterRef)}
          onOpenCluster={nodeClusterRef ? () => openClusterFromInspector(nodeClusterRef) : undefined}
          takeFocus={takeInspectorFocus}
          exploring={exploring} onExplore={() => void expand(node.id)} notify={notify}
          folded={folded} onFolded={setFolded} onClose={closeDetails} />}
        {scored && !node && activeClusterRef && activeCluster && (
          <ClusterInspector
            graph={scored}
            names={names}
            clusterRef={activeClusterRef}
            hidden={hidden}
            hiddenBy={hiddenBy}
            onReset={reset}
            takeFocus={takeInspectorFocus}
            onSelectCluster={openClusterFromInspector}
            onSelectPaper={openPaperFromInspector}
            folded={folded}
            onFolded={setFolded}
            onClose={closeDetails}
          />
        )}
      </div>
    </section>
  );
}
