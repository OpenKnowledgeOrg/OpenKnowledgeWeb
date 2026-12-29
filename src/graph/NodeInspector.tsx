import { GitFork, X } from "lucide-react";
import { useEffect, useState } from "react";
import { paperDetails } from "../api/client";
import type { GraphNode } from "../api/graphTypes";
import { doiLink } from "../api/links";
import type { PaperDetail } from "../api/types";
import { AbstractLink, IdentifierRow } from "../components/ResultCard";
import { SaveButton } from "../user/SaveButton";
import { formatScoreBreakdown } from ".";
import { titleOf } from "./model";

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

interface Props {
  node: GraphNode;
  relation: string;
  /** The paper whose citations are being added. */
  exploring: string | undefined;
  onExplore: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}

export function NodeInspector({ node, relation, exploring, onExplore, onClose, notify }: Props) {
  const paper = useDetails(node.id);
  const action = "w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ok-recessed text-ink";
  const authors = paper?.authors?.filter(Boolean) ?? [];
  return (
    <div id="graph-inspector" className="ok-float rounded-2xl p-4 w-80 max-w-[calc(100%-2rem)] max-h-[76%] max-lg:max-h-[calc(76%+2.625rem-var(--toolbar))] overflow-y-auto pointer-events-auto absolute top-16 max-lg:top-[calc(var(--toolbar)+1.375rem)] right-4 z-20 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between">
        <span className="type-h6 text-mut">SELECTED NODE</span>
        <button onClick={onClose} aria-label="Close inspector" className="text-mut hover:text-ink"><X size={16} /></button>
      </div>
      <h2 className="type-h5 text-ink">{titleOf(node)}</h2>
      <div className="text-xs text-sec">
        {paper === undefined ? "Loading authors…" : authors.length
          ? authors.slice(0, 6).join(", ") + ((paper?.author_count ?? authors.length) > 6 ? " and others" : "") : paper ? "Authors unknown" : "Authors unavailable"}
        {" · "}{node.venue || "Venue unknown"} ({node.year ?? "Year unknown"})
      </div>
      <div className="flex items-center gap-2 font-mono-metric text-xs">
        <span className="px-2 py-0.5 rounded ok-recessed text-ink"
          title={formatScoreBreakdown(node.ok_score).map(({ label, text }) => `${label}: ${text}`).join("\n")}>
          Score {node.ok_score.display_score.toFixed(1)}
        </span>
        <span className="text-mut">{node.citation_count?.toLocaleString() ?? "—"} citations</span>
      </div>
      <p className="text-xs text-sec">{relation}</p>
      {paper && <IdentifierRow {...(doiLink(paper.ids.doi) ?? { label: "DOI", value: null, href: null })} notify={notify} />}
      <p className="text-xs text-sec leading-relaxed">
        {paper === undefined ? "Loading the abstract…"
          : paper?.abstract || (paper?.text_hidden ? <AbstractLink paper={paper} /> : "Abstract unavailable")}
      </p>
      {paper && <p className="text-xs text-mut">Semantic Scholar · {paper.release || "release not stated"}
        {paper.abstract_source === "openalex" && " · Abstract from OpenAlex"}</p>}
      <button className={`${action} aria-disabled:opacity-60`} aria-disabled={!!exploring} onClick={onExplore}>
        <GitFork className="w-3.5 h-3.5 text-[#757baf]" /> {exploring === node.id ? "Loading its citations…" : "Expand from Here"}
      </button>
      <SaveButton id={node.id} label="Save to Library" className={action} />
    </div>
  );
}
