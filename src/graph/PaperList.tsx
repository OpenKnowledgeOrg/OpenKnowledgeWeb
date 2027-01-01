import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import type { CorpusId, GraphNode } from "../api/graphTypes";
import { relation, titleOf, type PaperGraph } from "./model";
import { isScored, sortPapers, type Sort } from "./score";

const sorts = [["closest", "Closest first"], ["score", "OK-Score"]] as const;

interface Props {
  graph: PaperGraph;
  hidden: ReadonlySet<CorpusId>;
  selected: CorpusId | undefined;
  /** What the drawing leaves out, if anything. */
  note: string | undefined;
  onSelect: (id: CorpusId) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
}

function scoreText(graph: PaperGraph, { id, ok_score }: GraphNode) {
  if (!graph.first.has(id)) return "Added later";
  return `Score ${isScored(ok_score) ? ok_score.display_score.toFixed(1) : "—"}`;
}

/** The papers of the drawing as a list, for keyboards, screen readers and anyone who prefers to read. */
export function PaperList({ graph, hidden, selected, note, onSelect, sort, onSort, open, onOpen }: Props) {
  const box = useRef<HTMLUListElement>(null);
  const papers = useMemo(() => sortPapers(graph, sort).filter(({ id }) => !hidden.has(id)), [graph, sort, hidden]);
  const at = papers.findIndex(({ id }) => id === selected);

  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [sort]);
  // Only for another selection or on opening, so that whoever has scrolled away stays there when the papers change.
  useEffect(() => {
    // Scrolls only the list. scrollIntoView could also move the page around it.
    const row = box.current?.children[at] as HTMLElement | undefined;
    if (!row || !box.current) return;
    const { offsetTop: top, offsetHeight: height } = row;
    if (top < box.current.scrollTop) box.current.scrollTop = top;
    else if (top + height > box.current.scrollTop + box.current.clientHeight) box.current.scrollTop = top + height - box.current.clientHeight;
  }, [selected, open]);

  function move(event: KeyboardEvent) {
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: papers.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const paper = papers[Math.max(0, Math.min(papers.length - 1, next))];
    if (paper) onSelect(paper.id);
  }

  const count = hidden.size ? `${papers.length} of ${graph.papers.size}` : String(papers.length);
  return (
    <div className="ok-float rounded-2xl p-3">
      <button id="graph-papers" onClick={() => onOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-ink">
        <span className="type-h6 text-mut">PAPERS IN GRAPH</span>
        <span className="flex items-center gap-1.5 font-mono-metric text-[10px]">
          {count}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "" : "rotate-180"}`} />
        </span>
      </button>
      {open && <>
        {note && <p className="mt-2 text-[11px] text-sec">{note}</p>}
        <div role="group" aria-label="Sort papers" className="mt-2 grid grid-cols-2 gap-1 ok-recessed rounded-xl p-1">
          {sorts.map(([value, label]) => (
            <button key={value} aria-pressed={value === sort} onClick={() => onSort(value)}
              className={`py-1 rounded-lg text-[11px] font-semibold ${value === sort ? "bg-[#757baf] text-white" : "text-sec"}`}>{label}</button>
          ))}
        </div>
        <ul ref={box} role="listbox" aria-labelledby="graph-papers" tabIndex={0} onKeyDown={move}
          aria-activedescendant={at < 0 ? undefined : `graph-paper-${selected}`}
          className="mt-2 relative max-h-24 md:max-h-[clamp(6rem,calc(50vh-12.5rem),11rem)] overflow-y-auto space-y-0.5 text-[11px] text-sec rounded-lg">
          {papers.map((paper) => (
            <li key={paper.id} id={`graph-paper-${paper.id}`} role="option" aria-selected={paper.id === selected}
              onClick={() => onSelect(paper.id)}
              className={`px-1.5 py-1 rounded-lg cursor-pointer ${paper.id === selected ? "ok-recessed" : "hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span className="line-clamp-2 text-ink">{titleOf(paper)}</span>
              <span className="text-mut">{paper.year ?? "Year unknown"} · {relation(graph, paper.id)} · {scoreText(graph, paper)}</span>
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
