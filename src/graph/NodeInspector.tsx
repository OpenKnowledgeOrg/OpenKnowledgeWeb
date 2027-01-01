import { GitFork, Layers, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { paperDetails } from "../api/client";
import type { GraphNode } from "../api/graphTypes";
import { doiLink } from "../api/links";
import type { PaperDetail } from "../api/types";
import { AbstractLink, IdentifierRow } from "../components/ResultCard";
import { SaveButton } from "../user/SaveButton";
import { formatScoreBreakdown } from ".";
import { titleOf } from "./model";
import { isScored } from "./score";

/** The graph has no authors or abstracts, so they come from the search index. Null if it can't give them. */
function useDetails(id: string) {
  const [found, setFound] = useState<{ id: string; paper: PaperDetail | null }>();
  useEffect(() => {
    const controller = new AbortController();
    // Going through the list with the arrow keys passes many papers.
    const timer = window.setTimeout(async () => {
      const paper = await paperDetails({ id }, null, controller.signal).catch(() => null);
      if (!controller.signal.aborted) setFound({ id, paper });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [id]);
  return found?.id === id ? found.paper : undefined;
}

function ScoreRow({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-sec">{label}</dt>
      <dd className="text-right font-mono-metric text-ink">{text}</dd>
    </div>
  );
}

export const INSPECTOR_SHELL =
  "ok-float rounded-2xl p-4 w-80 max-w-[calc(100%-2rem)] max-h-[min(76%,calc(76%+2.625rem-var(--toolbar)))] overflow-y-auto pointer-events-auto absolute top-[max(4rem,calc(var(--toolbar)+1.375rem))] right-4 z-20 space-y-3 [overflow-wrap:anywhere]";
export const INSPECTOR_ACTION =
  "w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ok-recessed text-ink";

interface Props {
  node: GraphNode;
  relation: string;
  /** It came with a later answer than the first. */
  later: boolean;
  clusterLabel?: string | undefined;
  onOpenCluster?: (() => void) | undefined;
  takeFocus?: (() => boolean) | undefined;
  /** The paper whose citations are being added. */
  exploring: string | undefined;
  onExplore: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}

export function NodeInspector({ node, relation, later, clusterLabel, onOpenCluster, takeFocus, exploring, onExplore, onClose, notify }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const paper = useDetails(node.id);
  const { ok_score: score } = node;
  const scored = isScored(score);
  const authors = paper?.authors?.filter(Boolean) ?? [];
  useEffect(() => {
    if (takeFocus?.()) heading.current?.focus();
  }, [node.id, takeFocus]);
  return (
    <div id="graph-inspector" className={INSPECTOR_SHELL}>
      <div className="flex items-center justify-between">
        <span className="type-h6 text-mut">SELECTED NODE</span>
        <button onClick={onClose} aria-label="Close inspector" className="text-mut hover:text-ink"><X size={16} /></button>
      </div>
      <h2 ref={heading} tabIndex={-1} className="type-h5 text-ink">{titleOf(node)}</h2>
      <div className="text-xs text-sec">
        {paper === undefined ? "Loading authors…" : authors.length
          ? authors.slice(0, 6).join(", ") + ((paper?.author_count ?? authors.length) > 6 ? " and others" : "") : paper ? "Authors unknown" : "Authors unavailable"}
        {" · "}{node.venue || "Venue unknown"} ({node.year ?? "Year unknown"})
      </div>
      <div className="flex items-center gap-2 font-mono-metric text-xs">
        <span className="px-2 py-0.5 rounded ok-recessed text-ink">Score {scored ? score.display_score.toFixed(1) : "—"}</span>
        <span className="text-mut">{node.citation_count?.toLocaleString() ?? "—"} citations</span>
      </div>
      <dl className="space-y-1 text-[11px]">
        {formatScoreBreakdown(score).map(({ signal, label, text }) => <ScoreRow key={signal} label={label} text={text} />)}
        {score.retraction_factor !== null && <ScoreRow label="Retracted" text={`total × ${Math.round(score.retraction_factor * 100)}%`} />}
      </dl>
      {later && scored && <p className="text-[11px] text-sec">Scored with the papers it was added with, so it can’t be compared with the others.</p>}
      <p className="text-xs text-sec">{relation}</p>
      {clusterLabel && onOpenCluster && (
        <button
          type="button"
          onClick={onOpenCluster}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl ok-recessed-soft text-[11px] text-ink hover:opacity-90 text-left"
        >
          <Layers size={12} className="shrink-0 text-[#757baf]" />
          <span>{clusterLabel}</span>
        </button>
      )}
      {paper && <IdentifierRow {...(doiLink(paper.ids.doi) ?? { label: "DOI", value: null, href: null })} notify={notify} />}
      <p className="text-xs text-sec leading-relaxed">
        {paper === undefined ? "Loading the abstract…"
          : paper?.abstract || (paper?.text_hidden ? <AbstractLink paper={paper} /> : "Abstract unavailable")}
      </p>
      {paper && <p className="text-xs text-mut">Semantic Scholar · {paper.release || "release not stated"}
        {paper.abstract_source === "openalex" && " · Abstract from OpenAlex"}</p>}
      <button className={`${INSPECTOR_ACTION} aria-disabled:opacity-60`} aria-disabled={!!exploring} onClick={onExplore}>
        <GitFork className="w-3.5 h-3.5 text-[#757baf]" /> {exploring === node.id ? "Loading its citations…" : "Expand from Here"}
      </button>
      <SaveButton id={node.id} label="Save to Library" className={INSPECTOR_ACTION} />
    </div>
  );
}
