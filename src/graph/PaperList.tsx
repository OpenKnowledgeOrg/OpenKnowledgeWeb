import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import type { CorpusId } from "../api/graphTypes";
import { relation, titleOf, type PaperGraph } from "./model";

interface Props {
  graph: PaperGraph;
  hidden: ReadonlySet<CorpusId>;
  selected: CorpusId | undefined;
  /** What the drawing leaves out, if anything. */
  note: string | undefined;
  onSelect: (id: CorpusId) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
}

/** The papers of the drawing as a list, for keyboards, screen readers and anyone who prefers to read. */
export function PaperList({ graph, hidden, selected, note, onSelect, open, onOpen }: Props) {
  const box = useRef<HTMLUListElement>(null);
  const papers = useMemo(() => [...graph.papers.values()]
    .filter(({ id }) => !hidden.has(id))
    .sort((a, b) => Number(graph.seeds.has(b.id)) - Number(graph.seeds.has(a.id))
      || a.hop - b.hop || (b.citation_count ?? 0) - (a.citation_count ?? 0)), [graph, hidden]);
  const at = papers.findIndex(({ id }) => id === selected);

  useEffect(() => {
    // Scrolls only the list. scrollIntoView could also move the page around it.
    const row = box.current?.children[at] as HTMLElement | undefined;
    if (!row || !box.current) return;
    const { offsetTop: top, offsetHeight: height } = row;
    if (top < box.current.scrollTop) box.current.scrollTop = top;
    else if (top + height > box.current.scrollTop + box.current.clientHeight) box.current.scrollTop = top + height - box.current.clientHeight;
  }, [at, open]);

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
        <ul ref={box} role="listbox" aria-labelledby="graph-papers" tabIndex={0} onKeyDown={move}
          aria-activedescendant={at < 0 ? undefined : `graph-paper-${selected}`}
          className="mt-2 relative max-h-44 overflow-y-auto space-y-0.5 text-[11px] text-sec rounded-lg">
          {papers.map((paper) => (
            <li key={paper.id} id={`graph-paper-${paper.id}`} role="option" aria-selected={paper.id === selected}
              onClick={() => onSelect(paper.id)}
              className={`px-1.5 py-1 rounded-lg cursor-pointer ${paper.id === selected ? "ok-recessed" : "hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span className="line-clamp-2 text-ink">{titleOf(paper)}</span>
              <span className="text-mut">{paper.year ?? "Year unknown"} · {relation(graph, paper.id)}</span>
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
