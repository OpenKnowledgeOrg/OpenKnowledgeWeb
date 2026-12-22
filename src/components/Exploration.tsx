import { Bookmark, ChevronDown, ChevronRight, GitFork, Minus, Plus, X } from "lucide-react";
import { useState } from "react";
import type { Paper } from "../api/types";
import { GRAPH_ENABLED } from "../features";
import { abstractsHidden, IdentifierRow } from "./ResultCard";

interface Props {
  graph: boolean;
  paperId: string | undefined;
  papers: Paper[];
  onNavigate: (view: "graph") => void;
  notify: (message: string) => void;
}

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
    <div className="ok-float rounded-2xl p-3 absolute bottom-4 left-4 z-20 w-48 max-[365px]:w-36">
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

function CommunityInspector({ notify, onNavigate }: Pick<Props, "notify" | "onNavigate">) {
  const [closed, setClosed] = useState(false);
  return (
    <>
      <div className="hidden xl:block shrink-0 relative z-30">
        <button title="Toggle Community Inspector" aria-expanded={!closed} onClick={() => setClosed(!closed)}
          className="edge-handle flex items-center justify-center w-6 h-12 rounded-l-xl sticky top-[50vh] -translate-y-1/2 -mr-1">
          <ChevronRight className={`w-4 h-4 transition-transform duration-200 ${closed ? "rotate-180" : ""}`} />
        </button>
      </div>
      <aside id="cluster-inspector-aside" inert={closed}
        className={`hidden xl:flex flex-col shrink-0 h-full min-h-0 overflow-hidden transition-[width] duration-200 ${closed ? "w-0" : "w-[350px]"}`}>
        <div className="p-3 pl-0 w-[350px] h-full flex flex-col">
          <div id="cluster-inspector-card" className="ok-panel rounded-2xl p-4 flex-1 min-h-0 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <span className="type-h6 text-mut">COMMUNITY SYNTHESIS</span>
              <span className="w-2.5 h-2.5 rounded-full bg-[#8ea99d]" />
            </div>
            <h3 className="type-h4 text-ink">No community selected</h3>
            <p className="text-xs text-sec leading-relaxed">Community detection and synthesis are unavailable in this build.</p>
            <div className="space-y-2 pt-2 border-t ok-divider">
              <div className="type-h6 text-mut">KEY SYNTHESIS CLAIMS</div>
              <div className="ok-recessed-soft rounded-xl p-2.5 text-xs text-sec">No claims available.</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t ok-divider">
              <span className="type-h6 text-mut">PAPERS IN COMMUNITY</span>
              <button className="text-[11px] font-semibold hover:underline text-[var(--accent-primary-text)]"
                onClick={() => notify("No community is available to save.")}>Save All</button>
            </div>
            {GRAPH_ENABLED && <button className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${accent}`}
              onClick={() => onNavigate("graph")}>
              <GitFork className="w-4 h-4" /> Explore Community in Citation Graph
            </button>}
          </div>
        </div>
      </aside>
    </>
  );
}

function NodeInspector({ paper, close, notify }: { paper: Paper; close: () => void; notify: Props["notify"] }) {
  return (
    <div id="graph-inspector" className="ok-float rounded-2xl p-4 w-80 max-w-[calc(100%-2rem)] max-h-[76%] overflow-y-auto absolute top-16 right-4 z-20 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between">
        <span className="type-h6 text-mut">SELECTED NODE</span>
        <button onClick={close} aria-label="Close inspector" className="text-mut hover:text-ink"><X size={16} /></button>
      </div>
      <h4 className="type-h5 text-ink">{paper.title || "Untitled paper"}</h4>
      <div className="text-xs text-sec">{paper.authors?.filter(Boolean).join(", ") || "Authors unknown"} · {paper.venue || "Venue unknown"} ({paper.year ?? "Year unknown"})</div>
      <div className="flex items-center gap-2 font-mono-metric text-xs">
        <span className="px-2 py-0.5 rounded ok-recessed text-ink">Score —</span>
        <span className="text-mut">{paper.citation_count?.toLocaleString() ?? "—"} citations</span>
      </div>
      <IdentifierRow label="DOI" value={paper.ids.doi} url="https://doi.org/" notify={notify} />
      <p className="text-xs text-sec leading-relaxed">{paper.abstract || (paper.text_hidden ? abstractsHidden : "Abstract unavailable")}</p>
      <p className="text-xs text-mut">Semantic Scholar · {paper.release || "release not stated"}
        {paper.abstract_source === "openalex" && " · Abstract from OpenAlex"}</p>
      <button onClick={() => notify("Saving papers is unavailable.")}
        className="w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ok-recessed text-ink">
        <Bookmark size={14} /> Save to Library
      </button>
    </div>
  );
}

export function Exploration({ graph, paperId, papers, onNavigate, notify }: Props) {
  const [layout, setLayout] = useState("Constellation");
  const [bridges, setBridges] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [add, setAdd] = useState(false);
  const selected = paperId ?? papers[0]?.id;
  const [inspect, setInspect] = useState(() => !!paperId || window.matchMedia("(min-width: 768px)").matches);
  const paper = papers.find(p => p.id === selected);
  const unavailable = () => notify("Citation expansion and graph layouts are unavailable in this build.");
  const empty = graph ? "Citation expansion is unavailable." : "Community detection is unavailable.";
  const adjust = (factor: number) => setZoom(current => Math.min(2.5, Math.max(0.5, current * factor)));

  return (
    <section id={graph ? "view-graph" : "view-clusters"} className="flex-1 flex gap-3 min-h-0 h-full overflow-hidden">
      <div id={graph ? "graph-container" : "clusters-container"} className="flex-1 min-w-0 h-full overflow-hidden relative graph-dot-grid">
        <div className="absolute top-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 z-30 pointer-events-none">
          <div className="ok-float rounded-full px-3.5 py-1.5 flex items-center gap-2 pointer-events-auto">
            <span className="w-2 h-2 rounded-full bg-[#757baf]" />
            {graph && <span className="type-h6 text-mut">SCOPE:</span>}
            <span className="text-xs font-semibold text-ink">{graph ? (paperId ? `Seed Paper #${paperId}` : "All Results") : "Relevance-Ranked Communities (–)"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            {graph ? <>
              <div className="ok-float rounded-full p-1 flex items-center gap-0.5 text-[11px] font-semibold">
                <span className="px-2.5 text-mut">Hops</span>
                {[1,2,3].map(n => <button key={n} aria-disabled onClick={unavailable}
                  className={`w-6 h-6 rounded-full ${n === 2 ? accent : "text-sec"}`}>{n}</button>)}
              </div>
              <button className={pill} aria-disabled onClick={unavailable}>Timeline: <span className="font-mono-metric">OFF</span></button>
              <button className={pill} aria-disabled onClick={unavailable}>Hulls: <span className="font-mono-metric">ON</span></button>
              <div className="relative">
                <button aria-expanded={add} onClick={() => setAdd(!add)} className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-95 ${accent}`}>
                  <Plus size={14} /> Add Paper
                </button>
                {add && <div className="ok-float rounded-2xl p-3 w-72 absolute right-0 top-10 z-30 space-y-2 max-sm:fixed max-sm:top-52 max-sm:right-4">
                  <div className="type-h6 text-mut">INJECT PAPER INTO GRAPH</div>
                  <p className="text-xs text-sec">Adding papers requires a graph. Citation expansion is unavailable.</p>
                </div>}
              </div>
            </> : <>
              <button aria-pressed={bridges} onClick={() => setBridges(!bridges)} className="ok-float px-3 py-1.5 rounded-full text-xs font-semibold text-ink hover:opacity-85">
                Bridges: <span className="font-mono-metric">{bridges ? "ON" : "OFF"}</span>
              </button>
              <div className="ok-float rounded-full p-1 flex items-center gap-0.5">
                {["Constellation","Grid","Outline"].map(name => (
                  <button key={name} aria-pressed={layout === name} onClick={() => setLayout(name)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${layout === name ? accent : "text-sec hover:text-ink"}`}>
                    {name}
                  </button>
                ))}
              </div>
            </>}
          </div>
        </div>
        <svg id={graph ? "citation-graph-svg" : "cluster-constellation-svg"} viewBox={graph ? "0 0 1100 660" : "0 0 1020 620"} className="w-full h-full select-none">
          <g id={graph ? "graph-viewport-group" : "cluster-viewport-group"} className="origin-center transition-transform duration-200" style={{ transform: `scale(${zoom})` }}>
            {graph && paper && <g className="graph-node-g" onClick={() => setInspect(true)} role="button" tabIndex={0}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setInspect(true); }} aria-label={paper.title || "Inspect paper"}>
              <circle cx="550" cy="330" r="18" fill="#757baf" />
              <text x="550" y="370" textAnchor="middle" fill="var(--text-primary)">{paper.title?.slice(0, 56) || paper.id}</text>
            </g>}
          </g>
        </svg>
        <p role="status" key={layout} className={`absolute left-1/2 -translate-x-1/2 text-center text-xs text-sec ${graph && paper ? "top-[62%] max-md:top-[57%]" : "top-1/2"} ${graph && paper && inspect ? "max-md:sr-only" : ""}`}>{empty}</p>
        {graph && <Legend />}
        <div className="ok-float rounded-xl p-1 flex items-center gap-0.5 absolute bottom-4 right-4 z-20">
          {[1.18, 0.85, 0].map(factor => (
            <button key={factor} title={factor === 0 ? "Reset Zoom & Pan" : factor > 1 ? "Zoom In" : "Zoom Out"}
              onClick={() => !graph || !paper ? notify(empty) : factor ? adjust(factor) : setZoom(1)}
              className={`h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-ink ${factor ? "w-8" : "px-2.5 font-mono-metric text-xs font-semibold"}`}>
              {factor === 0 ? "Fit" : factor > 1 ? <Plus size={16} /> : <Minus size={16} />}
            </button>
          ))}
        </div>
        {graph && paper && inspect && <NodeInspector paper={paper} notify={notify} close={() => setInspect(false)} />}
      </div>
      {!graph && <CommunityInspector notify={notify} onNavigate={onNavigate} />}
    </section>
  );
}
