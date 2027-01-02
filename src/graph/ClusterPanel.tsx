import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { ClusterLayer, ClusterSummary, CorpusId } from "../api/graphTypes";
import { Section, useKeptScroll } from "../components/Filters";
import {
  clusterAncestors,
  clusterDisplayLabel,
  clusterStats,
  displayedCluster,
  subClusters,
  topicColor,
  generatedName,
  topicNames,
  type TopicNames,
  unclusteredCount,
  type ClusterRef,
  type PaperGraph,
} from "./model";

interface Props {
  graph: PaperGraph;
  names: TopicNames;
  onNames: (mode: TopicNames) => void;
  hidden: ReadonlySet<CorpusId>;
  selected: ClusterRef | undefined;
  onSelect: (ref: ClusterRef) => void;
  /** The topic whose papers stand out while the mouse or the keyboard focus is on its row. */
  onPreview: (ref: ClusterRef | undefined) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
}

const EMPTY_KEYS: ReadonlySet<string> = new Set();
const refKey = (ref: ClusterRef) => `${ref.depth}:${ref.clusterId}`;
const sameRef = (a: ClusterRef | undefined, b: ClusterRef) =>
  a !== undefined && a.depth === b.depth && a.clusterId === b.clusterId;

/** The colour of a topic, next to its name or a paper's title. A ring for a paper that was added later. */
export const TopicDot = ({ color, later = false, className = "mt-1" }: { color: number; later?: boolean; className?: string }) =>
  <span aria-hidden="true" data-later={later || undefined} className={`topic-dot ${className}`} style={{ "--topic": `var(--c${color})` } as CSSProperties} />;

/** Clickable nested cluster hierarchy with member counts and topic names. */
export function ClusterPanel({ graph, names, onNames, hidden, selected, onSelect, onPreview, open, onOpen }: Props) {
  const box = useKeptScroll<HTMLUListElement>(open);
  const selectedAncestors = useMemo(
    () => (selected ? clusterAncestors(graph.hierarchy, selected).slice(0, -1).map(refKey) : []),
    [graph.hierarchy, selected],
  );
  const [expanded, setExpanded] = useState<{ hierarchy: readonly ClusterLayer[]; keys: ReadonlySet<string> }>(() => ({
    hierarchy: graph.hierarchy,
    keys: selectedAncestors.length ? new Set(selectedAncestors) : EMPTY_KEYS,
  }));
  const expandedKeys = expanded.hierarchy === graph.hierarchy ? expanded.keys : EMPTY_KEYS;
  const options = useMemo(() => (["short", "long"] as const).filter((mode) =>
    graph.hierarchy.some((layer, depth) => layer.clusters.some((cluster) => {
      if (!generatedName(cluster, mode)) return false;
      const ref = { depth, clusterId: cluster.cluster_id };
      return sameRef(displayedCluster(graph.hierarchy, ref), ref);
    })),
  ), [graph.hierarchy]);
  const topClusters = graph.hierarchy[0]?.clusters ?? [];
  const added = useMemo(() => unclusteredCount(graph, hidden), [graph, hidden]);

  useEffect(() => {
    if (!selectedAncestors.length) return;
    setExpanded((prev) => {
      const base = prev.hierarchy === graph.hierarchy ? prev.keys : EMPTY_KEYS;
      if (selectedAncestors.every((key) => base.has(key))) return prev;
      const next = new Set(base);
      for (const key of selectedAncestors) next.add(key);
      return { hierarchy: graph.hierarchy, keys: next };
    });
  }, [graph.hierarchy, selectedAncestors]);

  if (!topClusters.length) return null;

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev.hierarchy === graph.hierarchy ? prev.keys : EMPTY_KEYS);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { hierarchy: graph.hierarchy, keys: next };
    });
  }

  function renderBranch(ref: ClusterRef, cluster: ClusterSummary) {
    const key = refKey(ref);
    const children = subClusters(graph.hierarchy, ref);
    const isExpanded = expandedKeys.has(key);
    const isSelected = sameRef(selected, ref);
    const label = clusterDisplayLabel(cluster, names);
    const stats = clusterStats(graph, cluster, hidden);
    const count = stats.visible !== stats.total ? `${stats.visible}/${stats.total}` : String(stats.total);

    return (
      <li key={key}>
        <div
          onPointerEnter={({ pointerType }) => { if (pointerType === "mouse") onPreview(ref); }}
          onPointerLeave={() => onPreview(undefined)}
          className={`flex items-start rounded-lg pr-1.5 ${isSelected ? "ok-row-selected" : "hover:bg-black/5 dark:hover:bg-white/5"}`}
        >
          {children.length > 0 ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} sub-topics of ${label}`}
              onClick={() => toggle(key)}
              className="shrink-0 w-7 h-7 max-lg:w-9 max-lg:h-9 flex items-center justify-center text-sec hover:text-ink"
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          ) : (
            <span className="w-7 max-lg:w-9 shrink-0" aria-hidden="true" />
          )}
          <button
            id={`graph-topic-${ref.depth}-${ref.clusterId}`}
            type="button"
            aria-current={isSelected ? "true" : undefined}
            onClick={() => onSelect(ref)}
            onFocus={({ currentTarget }) => { if (currentTarget.matches(":focus-visible")) onPreview(ref); }}
            onBlur={() => onPreview(undefined)}
            className="flex-1 min-w-0 py-1.5 max-lg:py-2.5 text-left flex items-start gap-2"
          >
            <TopicDot color={topicColor(graph.hierarchy, ref)} />
            <span title={label} className={`flex-1 min-w-0 wrap-anywhere line-clamp-3 text-ink leading-snug ${isSelected ? "font-semibold" : ""}`}>{label}</span>
            <span className="shrink-0 font-mono-metric text-[10px] text-sec mt-0.5">{count}</span>
          </button>
        </div>
        {children.length > 0 && isExpanded && (
          <ul className="mt-0.5 pl-3 space-y-0.5">
            {children.map((child) => renderBranch(child.ref, child.cluster))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <Section id="graph-clusters" title="TOPICS" count={topClusters.length}
      action={options.length > 0 && (
        <select
          aria-label="Topic names"
          value={names !== "keywords" && options.includes(names) ? names : "keywords"}
          onChange={(event) => onNames(topicNames(event.target.value))}
          className="ok-recessed rounded-lg px-2 py-1 max-lg:py-2 text-[11px] text-ink"
        >
          <option value="keywords">Keywords</option>
          {options.includes("short") && <option value="short">Short</option>}
          {options.includes("long") && <option value="long">Long</option>}
        </select>
      )}
      note={open && "Grouped automatically from citations."} open={open} onOpen={onOpen} className="flex-initial min-h-24">
      {open && <>
      {options.length > 0 && <p className="text-[11px] text-sec shrink-0">AI writes names. Keywords come from titles.</p>}
      <ul {...box} aria-labelledby="graph-clusters" className="mt-1.5 min-h-0 overflow-y-auto space-y-0.5 text-[11px] text-sec rounded-lg">
        {topClusters.map((cluster) =>
          renderBranch({ depth: 0, clusterId: cluster.cluster_id }, cluster),
        )}
      </ul>
      {added > 0 && (
        <div className="mt-2 pl-8 pr-1.5 shrink-0 flex items-center gap-2 text-[11px] text-sec">
          <TopicDot color={0} later className="" />
          <span className="flex-1">Added later, without a topic</span>
          <span className="font-mono-metric text-[10px]">{added}</span>
        </div>
      )}
      </>}
    </Section>
  );
}
