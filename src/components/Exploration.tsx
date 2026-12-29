import { ChevronRight, GitFork, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { GRAPH_ENABLED } from "../features";

interface Props {
  onNavigate: (view: "graph") => void;
  notify: (message: string) => void;
}

const accent = "bg-[#757baf] text-white";
function CommunityInspector({ notify, onNavigate }: Props) {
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
            <h2 className="type-h4 text-ink">No community selected</h2>
            <p className="text-xs text-sec leading-relaxed">Communities aren’t available yet.</p>
            <div className="space-y-2 pt-2 border-t ok-divider">
              <div className="type-h6 text-mut">KEY SYNTHESIS CLAIMS</div>
              <div className="ok-recessed-soft rounded-xl p-2.5 text-xs text-sec">No claims available.</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t ok-divider">
              <span className="type-h6 text-mut">PAPERS IN COMMUNITY</span>
              <button className="text-[11px] font-semibold hover:underline text-[var(--accent-primary-text)]"
                onClick={() => notify("Communities aren't available yet.")}>Save All</button>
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

export function Exploration({ onNavigate, notify }: Props) {
  const [layout, setLayout] = useState("Constellation");
  const [bridges, setBridges] = useState(true);
  const empty = "Communities aren’t available yet.";

  return (
    <section id="view-clusters" className="flex-1 flex gap-3 min-h-0 h-full overflow-hidden">
      <div id="clusters-container" className="flex-1 min-w-0 h-full overflow-hidden relative graph-dot-grid">
        <div className="absolute top-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 z-30 pointer-events-none">
          <div className="ok-float rounded-full px-3.5 py-1.5 flex items-center gap-2 pointer-events-auto">
            <span className="w-2 h-2 rounded-full bg-[#757baf]" />
            <h1 className="text-xs font-semibold text-ink">Relevance-Ranked Communities (–)</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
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
          </div>
        </div>
        <p role="status" key={layout} className="absolute left-1/2 -translate-x-1/2 text-center text-xs text-sec top-1/2">{empty}</p>
        <div className="ok-float rounded-xl p-1 flex items-center gap-0.5 absolute bottom-4 right-4 z-20">
          {["Zoom In", "Zoom Out", "Reset Zoom & Pan"].map(title => (
            <button key={title} title={title} onClick={() => notify(empty)}
              className={`h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-ink ${title.startsWith("Zoom") ? "w-8" : "px-2.5 font-mono-metric text-xs font-semibold"}`}>
              {title === "Zoom In" ? <Plus size={16} /> : title === "Zoom Out" ? <Minus size={16} /> : "Fit"}
            </button>
          ))}
        </div>
      </div>
      <CommunityInspector notify={notify} onNavigate={onNavigate} />
    </section>
  );
}
