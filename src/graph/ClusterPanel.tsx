import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ClusterLayer, ClusterSummary, CorpusId } from "../api/graphTypes";
import {
  clusterAncestors,
  clusterDisplayLabel,
  clusterStats,
  subClusters,
  unclusteredCount,
  type ClusterRef,
  type PaperGraph,
} from "./model";

interface Props {
  graph: PaperGraph;
  hidden: ReadonlySet<CorpusId>;
  selected: ClusterRef | undefined;
  onSelect: (ref: ClusterRef) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
}

const EMPTY_KEYS: ReadonlySet<string> = new Set();
const refKey = (ref: ClusterRef) => `${ref.depth}:${ref.clusterId}`;
const sameRef = (a: ClusterRef | undefined, b: ClusterRef) =>
  a !== undefined && a.depth === b.depth && a.clusterId === b.clusterId;

/** Clickable nested cluster hierarchy with member counts and deterministic labels. */
export function ClusterPanel({ graph, hidden, selected, onSelect, open, onOpen }: Props) {
  const selectedAncestors = useMemo(
    () => (selected ? clusterAncestors(graph.hierarchy, selected).slice(0, -1).map(refKey) : []),
    [graph.hierarchy, selected],
  );
  const [expanded, setExpanded] = useState<{ hierarchy: readonly ClusterLayer[]; keys: ReadonlySet<string> }>(() => ({
    hierarchy: graph.hierarchy,
    keys: selectedAncestors.length ? new Set(selectedAncestors) : EMPTY_KEYS,
  }));
  const expandedKeys = expanded.hierarchy === graph.hierarchy ? expanded.keys : EMPTY_KEYS;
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
    const label = clusterDisplayLabel(cluster);
    const stats = clusterStats(graph, cluster, hidden);
    const count = stats.visible !== stats.total ? `${stats.visible}/${stats.total}` : String(stats.total);

    return (
      <li key={key}>
        <div
          className={`flex items-start gap-1 rounded-lg px-1.5 py-1 ${isSelected ? "ok-recessed" : "hover:bg-black/5 dark:hover:bg-white/5"}`}
        >
          {children.length > 0 ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} sub-clusters of ${label}`}
              onClick={() => toggle(key)}
              className="mt-0.5 shrink-0 text-sec hover:text-ink"
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          ) : (
            <span className="w-[13px] shrink-0" aria-hidden="true" />
          )}
          <button
            type="button"
            aria-current={isSelected ? "true" : undefined}
            onClick={() => onSelect(ref)}
            className="flex-1 min-w-0 text-left flex items-start justify-between gap-2"
          >
            <span className="line-clamp-2 text-ink leading-snug">{label}</span>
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
    <div className="ok-float rounded-2xl p-3">
      <button
        id="graph-clusters"
        type="button"
        onClick={() => onOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-ink"
      >
        <span className="type-h6 text-sec flex items-center gap-1.5">
          <Layers size={12} /> CLUSTERS
        </span>
        <span className="flex items-center gap-1.5 font-mono-metric text-[10px]">
          {topClusters.length}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "" : "rotate-180"}`} />
        </span>
      </button>
      {open && (
        <div className="mt-2">
          <ul
            aria-labelledby="graph-clusters"
            className="max-h-24 md:max-h-[clamp(4rem,calc(50vh-12.5rem),12rem)] overflow-y-auto space-y-0.5 text-[11px] text-sec rounded-lg"
          >
            {topClusters.map((cluster) =>
              renderBranch({ depth: 0, clusterId: cluster.cluster_id }, cluster),
            )}
          </ul>
          {added > 0 && (
            <div className="mt-2 pt-2 border-t ok-divider flex items-center justify-between text-[11px] text-sec">
              <span>Added later · outside clusters</span>
              <span className="font-mono-metric text-[10px]">{added}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
