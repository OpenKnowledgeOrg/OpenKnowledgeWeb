import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { PANEL, usePopover } from "../components/overlay";
import { signalLabel } from ".";
import type { PaperGraph } from "./model";
import { liveSignals, PRESETS, topShare, type Preset } from "./score";

interface Props {
  graph: PaperGraph | undefined;
  preset: Preset;
  onPreset: (preset: Preset) => void;
  /** Only the best papers up to this share are shown, all of them at 100. */
  percent: number;
  onPercent: (percent: number) => void;
}

/** The first answer's papers never leave the graph. */
const hasLater = (graph: PaperGraph) => graph.papers.size > graph.first.size;

function basis(graph: PaperGraph) {
  const live = liveSignals(graph);
  if (!live.length) return "None of the papers this graph opened with has a score.";
  // A label can have an "and" of its own.
  const names = live.map((signal) => signalLabel(signal).toLowerCase()).join(" plus ");
  return `Based on ${names}, compared among the papers this graph opened with.${live.includes("relevance") ? "" : " It doesn’t say how well a paper fits your topic."}`;
}

function shareText(graph: PaperGraph | undefined, percent: number) {
  if (percent >= 100) return "Off";
  if (!graph) return `Top ${percent}%`;
  const { kept, of, lowest } = topShare(graph, percent);
  const text = `Top ${percent}%: ${lowest === null ? "no scored papers to rank"
    : `${kept} of ${of} ranked ${of === 1 ? "paper" : "papers"}, lowest score ${lowest.toFixed(1)}`}`;
  return `${text}. ${hasLater(graph) ? "Min Score never hides starting papers or those added later." : "Starting papers always stay."}`;
}

function NerdView({ graph, percent, onPercent }: Pick<Props, "graph" | "percent" | "onPercent">) {
  const id = useId();
  const text = shareText(graph, percent);
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={id} className="font-medium text-ink">Min Score</label>
        <input id={id} type="range" min={0} max={95} step={5} value={100 - percent} aria-valuetext={text}
          onChange={(event) => onPercent(100 - event.target.valueAsNumber)} className="block w-full" />
        <p className="text-[11px] text-sec">{text}</p>
      </div>
      <div>
        <div className="font-medium text-ink">Semantic Sim</div>
        <p className="text-[11px] text-sec">Not available yet. The graph has no similarity values.</p>
      </div>
    </div>
  );
}

export function ScorePanel({ graph, preset, onPreset, percent, onPercent }: Props) {
  const { button, panel } = usePopover();
  const [nerdy, setNerdy] = useState(false);
  const name = useId();
  return (
    <div>
      <button {...button} className="ok-float px-3.5 py-1.5 rounded-full text-xs font-semibold text-ink hover:opacity-85">
        Score: {PRESETS[preset].label}{percent < 100 && ` · top ${percent}%`}
      </button>
      <div {...panel} role="group" aria-label="Score" className={`${PANEL} overflow-y-auto`}>
        <div className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="type-h6 text-mut">OK-SCORE</legend>
            {(Object.keys(PRESETS) as Preset[]).map((value) => (
              <label key={value} className="flex items-start gap-2">
                <input type="radio" name={name} checked={value === preset} onChange={() => onPreset(value)} className="mt-0.5 accent-[#757baf]" />
                <span>
                  <span className="block font-semibold text-ink">{PRESETS[value].label}</span>
                  <span className="block text-[11px] text-sec">{PRESETS[value].about}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {graph && <p className="text-[11px] text-sec">{basis(graph)}</p>}
          {graph && hasLater(graph) && <p className="text-[11px] text-sec">Papers added later are shown as rings and aren’t ranked.</p>}
          <button onClick={() => setNerdy(!nerdy)} aria-expanded={nerdy} className="w-full flex items-center justify-between text-xs font-semibold text-ink">
            Nerd view
            <ChevronDown className={`w-4 h-4 transition-transform ${nerdy ? "rotate-180" : ""}`} />
          </button>
          {nerdy && <NerdView graph={graph} percent={percent} onPercent={onPercent} />}
        </div>
      </div>
    </div>
  );
}
