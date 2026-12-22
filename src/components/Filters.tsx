import { useEffect, useState } from "react";
import {
  ChevronDown, ChevronLeft, Database, FileText, FlaskConical, Map,
  MessageCircle, Package, Sigma, Wrench,
} from "lucide-react";
import { GRAPH_ENABLED } from "../features";
import type { SearchState } from "../search/params";

const archetypes = [
  ["survey", Map, "#a17a9d", ["systematic_review", "scoping_review", "narrative_review", "meta_analysis"]],
  ["dataset_benchmark", Database, "#aea96e", ["introduces_dataset", "introduces_benchmark"]],
  ["artifact", Package, "#6e91b0", []],
  ["opinion", MessageCircle, "#d4b344", []],
  ["theoretical", Sigma, "#83834e", []],
  ["methodological", Wrench, "#757baf", []],
  ["empirical", FlaskConical, "#8ea99d", ["rct", "observational", "case_report", "meta_analysis"]],
  ["non_research", FileText, "#a35f70", []],
] as const;

const intents = [
  ["background", "var(--graph-edge-bg)"], ["motivation", "#d4b344"], ["uses", "#757baf"],
  ["extends", "#8ea99d"], ["similarities", "#6e91b0"], ["differences", "#a35f70"],
  ["future work", "#aea96e"],
] as const;

const ranking = [
  ["min-score", "Min Score", 5, 0.1, 0, "0.0"],
  ["min-sim", "Semantic Sim", 100, 1, 0, "0.00"],
  ["cit-weight", "Citation Weight", 100, 5, 35, "35%"],
] as const;

interface Props {
  state: SearchState;
  onNavigate: (next: SearchState) => void;
  notify: (message: string) => void;
  graph: boolean;
}

function Archetypes({ notify }: Pick<Props, "notify">) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const unavailable = "Paper archetype labels aren't available yet.";
  const checkbox = (
    <input type="checkbox" className="accent-[#757baf]" aria-disabled="true"
      checked={false} onChange={() => notify(unavailable)} />
  );

  return (
    <div className="pt-3 border-t ok-divider space-y-2">
      <div className="type-h6 text-mut">PAPER ARCHETYPES</div>
      <div id="sidebar-archetypes-tree" className="space-y-1" title={unavailable}>
        {archetypes.map(([name, Icon, color, children]) => {
          const open = expanded.includes(name);
          return (
            <div key={name} className="space-y-1">
              <div className="flex items-center justify-between gap-1 py-1 px-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                  {checkbox}
                  <span className="w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0"
                    style={{ background: color + "22", color }}>
                    <Icon strokeWidth={2.4} className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-medium text-ink truncate">{name}</span>
                </label>
                {children.length > 0 && (
                  <button aria-expanded={open} aria-label={`${name} sub-archetypes`}
                    onClick={() => setExpanded(open ? expanded.filter(x => x !== name) : [...expanded, name])}
                    title={open ? "Collapse sub-archetypes" : "Expand sub-archetypes"}
                    className="inline-flex items-center gap-1 text-[10px] font-mono-metric px-1.5 py-0.5 rounded ok-recessed text-sec hover:text-ink">
                    <span>+{children.length}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
                  </button>
                )}
              </div>
              {open && (
                <div className="pl-6 space-y-1">
                  {children.map(sub => (
                    <label key={sub} className="flex items-center gap-2 py-0.5 text-[11px] text-sec hover:text-ink cursor-pointer">
                      {checkbox}<span className="truncate">{sub}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div className="pt-1.5 mt-1.5 border-t ok-divider">
          <label className="flex items-center justify-between py-1 px-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-xs">
            <span className="flex items-center gap-2">
              {checkbox}<span className="font-medium text-ink">replication</span>
            </span>
            <span className="text-[10px] text-mut">cross-type</span>
          </label>
        </div>
      </div>
    </div>
  );
}

export function Filters({ state, onNavigate, notify, graph }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  // Show edits immediately, coalesce slider events and discard pending edits on navigation.
  const [edit, setEdit] = useState<{ origin: SearchState; next: SearchState } | null>(null);
  const filters = edit?.origin === state ? edit.next : state;
  const { yearFrom, yearTo, citationMin, citationMax, openAccess } = filters;
  const count = Number(yearFrom !== null || yearTo !== null)
    + Number(citationMin !== null || citationMax !== null) + Number(openAccess !== "any");

  const ranges = [
    ["year", "PUBLICATION YEAR", "yearFrom", "yearTo", 1000, 9999, "2015", "2026"],
    ["cit", "CITATIONS", "citationMin", "citationMax", 0, 4294967295, "0", "Max"],
  ] as const;
  const invalid = ranges.find(([, , from, to, min, max]) => {
    const a = filters[from] ?? min;
    const b = filters[to] ?? max;
    return !Number.isInteger(a) || !Number.isInteger(b) || a < min || b > max || a > b;
  });

  useEffect(() => {
    if (filters === state || invalid) return;
    const id = window.setTimeout(() => onNavigate(filters), 280);
    return () => window.clearTimeout(id);
  }, [filters, state, invalid, onNavigate]);

  function reset() {
    setEdit(null);
    onNavigate({ ...state, yearFrom: null, yearTo: null, citationMin: null, citationMax: null,
      openAccess: "any", offset: 0 });
    notify("All filters reset");
  }

  return (
    <>
      <aside id="left-sidebar" aria-label="Filters" style={{ display: collapsed ? "none" : undefined }}
        className="w-72 shrink-0 p-4 overflow-y-auto max-h-[calc(100vh-4rem)] sticky top-16 hidden lg:block space-y-4">
        <div className="ok-panel rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="type-h6 text-mut">FILTERS</span>
              <span id="active-filter-count" className="font-mono-metric text-[10px] px-1.5 py-0.5 rounded-full ok-recessed text-ink">{count}</span>
            </div>
            <button onClick={reset} className="text-xs font-semibold hover:underline" style={{ color: "var(--accent-primary-text)" }}>Reset</button>
          </div>
          {ranking.map(([id, label, max, step, value, text]) => (
            <div key={id} className="space-y-1.5" title="Ranking controls are unavailable in this search.">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`filter-${id}`} className="font-medium text-ink">{label}</label>
                <span id={`val-${id}`} className="font-mono-metric text-sec">{text}</span>
              </div>
              <input id={`filter-${id}`} type="range" min={0} max={max} step={step} value={value}
                aria-disabled="true" className="w-full" onChange={() => notify("Ranking controls are unavailable in this search.")} />
            </div>
          ))}
          <Archetypes notify={notify} />
          {ranges.map(([id, label, from, to, min, max, lowerHint, upperHint]) => (
            <div key={id} className="pt-3 border-t ok-divider space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="type-h6 text-mut">{label}</span>
                <span id={`val-${id}-range`} className="font-mono-metric text-sec">
                  {filters[from] ?? "Any"}{id === "year" ? "–" : " – "}{filters[to] ?? "Any"}
                </span>
              </div>
              {id === "year" && (
                <input id="filter-year-slider" type="range" min={2015} max={2026} className="w-full"
                  aria-label="Minimum year" value={yearFrom ?? 2015}
                  onChange={e => setEdit({ origin: state, next: { ...filters, yearFrom: e.target.valueAsNumber, offset: 0 } })} />
              )}
              <div className="grid grid-cols-2 gap-2">
                {[from, to].map(field => (
                  <input key={field} id={`filter-${id}-${field === from ? "min" : "max"}`}
                    aria-label={`${field === from ? "Minimum" : "Maximum"} ${label.toLowerCase()}`}
                    type="number" min={min} max={max} value={filters[field] ?? ""}
                    placeholder={field === from ? lowerHint : upperHint} aria-invalid={invalid?.[0] === id}
                    onChange={e => setEdit({ origin: state, next: {
                      ...filters, [field]: e.target.value === "" ? null : e.target.valueAsNumber, offset: 0,
                    } })}
                    className="w-full px-2.5 py-1 rounded-lg ok-recessed text-xs font-mono-metric text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[#757baf]" />
                ))}
              </div>
              {invalid?.[0] === id && <p role="alert" className="text-xs text-sec">Enter a range from {min} to {max}, lowest first.</p>}
            </div>
          ))}
          <div className="pt-3 border-t ok-divider space-y-2.5">
            {(["pr", "oa"] as const).map(id => {
              const peer = id === "pr";
              const label = peer ? "PEER REVIEWED" : "OPEN ACCESS";
              return (
                <div key={id} className="space-y-1" role="group" aria-label={label}>
                  <div className="type-h6 text-mut">{label}</div>
                  <div className="grid grid-cols-3 gap-1 ok-recessed rounded-xl p-1">
                    {(["any", "yes", "no"] as const).map(value => {
                      const active = value === (peer ? "any" : openAccess);
                      const choice = value === "any" ? "all" : value;
                      return (
                        <button key={value} id={`${id}-${choice}`} aria-pressed={active} aria-disabled={peer}
                          onClick={() => {
                            if (peer) notify("Peer review status isn't available yet.");
                            else if (invalid) notify("Check the filter range first.");
                            else onNavigate({ ...filters, openAccess: value, offset: 0 });
                          }}
                          className="py-1 rounded-lg text-[11px] font-semibold transition-colors motion-reduce:transition-none"
                          style={active ? { backgroundColor: "#757baf", color: "#fff" } : { backgroundColor: "transparent" }}>
                          {choice === "all" ? "All" : choice === "yes" ? "Yes" : "No"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div id="intent-filter-wrap" hidden={!GRAPH_ENABLED} className={`pt-3 border-t ok-divider space-y-2 ${graph ? "" : "opacity-55"}`}>
            <div className="flex items-center justify-between">
              <span className="type-h6 text-mut">CITATION INTENT</span>
              {!graph && <span id="intent-lock-pill" className="text-[10px] font-mono-metric px-1.5 py-0.5 rounded ok-recessed text-mut">Graph only</span>}
            </div>
            <div id="sidebar-intent-list" className="space-y-1">
              {intents.map(([name, color]) => (
                <label key={name} className="flex items-center gap-2 py-1 px-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-xs">
                  <input type="checkbox" disabled={!graph} aria-disabled="true" checked={false}
                    onChange={() => notify("Citation intent labels aren't available yet.")} className="accent-[#757baf]" />
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
                  <span className="text-ink">{name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </aside>
      <div className="hidden lg:block shrink-0 relative z-30">
        <button onClick={() => setCollapsed(!collapsed)} title="Toggle filters sidebar"
          aria-controls="left-sidebar" aria-expanded={!collapsed}
          className="edge-handle flex items-center justify-center w-6 h-12 rounded-r-xl sticky top-[50vh] -translate-y-1/2 -ml-1">
          <span id="left-edge-chevron" className={`inline-flex transition-transform duration-200 motion-reduce:transition-none ${collapsed ? "rotate-180" : ""}`}>
            <ChevronLeft className="w-4 h-4" />
          </span>
        </button>
      </div>
    </>
  );
}
