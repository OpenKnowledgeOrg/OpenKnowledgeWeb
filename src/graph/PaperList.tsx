import { Info } from "lucide-react";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import type { CorpusId, GraphNode } from "../api/graphTypes";
import { Section, useKeptScroll } from "../components/Filters";
import { PANEL, usePopover } from "../components/overlay";
import { TopicDot } from "./ClusterPanel";
import { clusterBreadcrumb, clusterForPaper, relation, titleOf, topicColor, type PaperGraph } from "./model";
import { isScored, sortPapers, type Sort } from "./score";

const sorts = [["closest", "Closest first"], ["score", "OK-Score"]] as const;

interface Props {
  graph: PaperGraph;
  hidden: ReadonlySet<CorpusId>;
  selected: CorpusId | undefined;
  /** What the drawing leaves out, if anything. */
  note: string | undefined;
  /** The score cutoff, 100 if it is off. */
  percent: number;
  onSelect: (id: CorpusId) => void;
  /** Chosen with a click or Enter, not only passed with the arrow keys. */
  onDone: () => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Changes when the dialog around the list opens. */
  shown: number;
}

function scoreText(graph: PaperGraph, { id, ok_score }: GraphNode) {
  if (!graph.first.has(id)) return "Added later";
  return `Score ${isScored(ok_score) ? ok_score.display_score.toFixed(1) : "—"}`;
}

function CutNote({ note }: { note: string }) {
  const { button, panel } = usePopover();
  return (
    <>
      <button {...button} type="button" className="p-1 flex items-center gap-1 text-[11px] text-sec hover:text-ink">
        <Info size={14} aria-hidden="true" /> Partial<span className="sr-only">: why some papers are missing</span>
      </button>
      <div {...panel} role="note" className={PANEL}>{note}</div>
    </>
  );
}

/** The papers of the drawing as a list, for keyboards, screen readers and anyone who prefers to read. */
export function PaperList({ graph, hidden, selected, note, percent, onSelect, onDone, sort, onSort, open, onOpen, shown }: Props) {
  const box = useKeptScroll<HTMLUListElement>(open);
  const papers = useMemo(() => sortPapers(graph, sort).filter(({ id }) => !hidden.has(id)), [graph, sort, hidden]);
  const at = papers.findIndex(({ id }) => id === selected);
  // The arrow keys go on from here after the details were closed.
  const last = useRef(selected);
  if (selected !== undefined) last.current = selected;

  // First, so that a selected paper wins.
  useEffect(() => { if (box.ref.current && at < 0) box.ref.current.scrollTop = 0; }, [sort]);
  // Not when the papers change, so that whoever has scrolled away stays there.
  useEffect(() => {
    // Scrolls only the list. scrollIntoView could also move the page around it.
    const list = box.ref.current;
    const row = list?.children[at] as HTMLElement | undefined;
    if (!row || !list) return;
    const { offsetTop: top, offsetHeight: height } = row;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + height > list.scrollTop + list.clientHeight) list.scrollTop = top + height - list.clientHeight;
  }, [selected, open, sort, shown]);

  function move(event: KeyboardEvent) {
    if (event.key === "Enter" && at >= 0) return onDone();
    const from = at < 0 ? papers.findIndex(({ id }) => id === last.current) : at;
    const next = { ArrowDown: from + 1, ArrowUp: from - 1, Home: 0, End: papers.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const paper = papers[Math.max(0, Math.min(papers.length - 1, next))];
    if (paper) onSelect(paper.id);
  }

  // A cutoff keeps the starting papers and those added later, so the count alone would look wrong.
  const ranked = papers.filter(({ id, ok_score }) => graph.first.has(id) && !graph.seeds.has(id) && isScored(ok_score)).length;
  const later = papers.filter(({ id }) => !graph.first.has(id)).length;
  const split = percent < 100 && [[papers.length - ranked - later, "starting"], [ranked, "ranked"], [later, "added later"]]
    .filter(([number]) => number).map((part) => part.join(" ")).join(" + ");
  const count = hidden.size ? `${papers.length} of ${graph.papers.size}` : papers.length;
  return (
    <Section id="graph-papers" title="PAPERS" count={count} action={note && <CutNote note={note} />} note={split} open={open} onOpen={onOpen}
      className="flex-[1_1_0] min-h-40">
      <div role="group" aria-label="Sort papers" className="mt-2 shrink-0 grid grid-cols-2 gap-1 ok-recessed rounded-xl p-1">
        {sorts.map(([value, label]) => (
          <button key={value} aria-pressed={value === sort} onClick={() => onSort(value)}
            className={`py-1 rounded-lg text-[11px] font-semibold ${value === sort ? "bg-[#757baf] text-white" : "text-sec"}`}>{label}</button>
        ))}
      </div>
      <ul {...box} id="graph-paper-list" role="listbox" aria-labelledby="graph-papers" tabIndex={0} onKeyDown={move}
        aria-activedescendant={at < 0 ? undefined : `graph-paper-${selected}`}
        className="mt-2 relative flex-1 min-h-0 overflow-y-auto space-y-0.5 text-[11px] text-sec rounded-lg">
        {papers.map((paper) => {
          const topic = clusterForPaper(graph, paper.id);
          const name = topic && clusterBreadcrumb(graph.hierarchy, topic);
          const chosen = paper.id === selected;
          return (
            <li key={paper.id} id={`graph-paper-${paper.id}`} role="option" aria-selected={chosen} title={name}
              onClick={() => { onSelect(paper.id); onDone(); }}
              className={`pl-2 pr-1.5 py-1 flex gap-2 rounded-lg cursor-pointer ${chosen ? "ok-row-selected" : "hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <TopicDot color={topicColor(graph.hierarchy, topic)} later={!graph.first.has(paper.id)} />
              <span className="min-w-0">
                <span className={`line-clamp-2 text-ink ${chosen ? "font-semibold" : ""}`}>{titleOf(paper)}</span>
                <span className="block">{paper.year ?? "Year unknown"} · {relation(graph, paper.id)} · {scoreText(graph, paper)}</span>
                {chosen && name && <span className="block">{name}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
