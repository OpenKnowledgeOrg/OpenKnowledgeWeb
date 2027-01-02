import { ArrowUpLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import type { CorpusId } from "../api/graphTypes";
import {
  clusterAt,
  clusterDisplayLabel,
  clusterLinkLabel,
  generatedName,
  type TopicNames,
  clusterRepresentatives,
  clusterStats,
  parentCluster,
  relatedClusters,
  subClusters,
  titleOf,
  topicColor,
  type ClusterRef,
  type PaperGraph,
} from "./model";
import { TopicDot } from "./ClusterPanel";
import { INSPECTOR_ACTION, INSPECTOR_SHELL, InspectorHead } from "./NodeInspector";
import { isScored } from "./score";

interface Props {
  graph: PaperGraph;
  names: TopicNames;
  clusterRef: ClusterRef;
  hidden: ReadonlySet<CorpusId>;
  /** What hides papers, if anything. */
  hiddenBy: string | undefined;
  onReset: () => void;
  takeFocus: () => boolean;
  onSelectCluster: (ref: ClusterRef) => void;
  onSelectPaper: (id: CorpusId) => void;
  folded: boolean;
  onFolded: (folded: boolean) => void;
  onClose: () => void;
}

function formatYears(min: number | null, max: number | null): string | null {
  if (min === null || max === null) return null;
  return min === max ? String(min) : `${min}–${max}`;
}

function formatCitations(min: number | null, max: number | null): string | null {
  if (min === null || max === null) return null;
  if (min === max) return `${min.toLocaleString()} ${min === 1 ? "citation" : "citations"}`;
  return `${min.toLocaleString()}–${max.toLocaleString()} citations`;
}

export function ClusterInspector({
  graph,
  names,
  clusterRef,
  hidden,
  hiddenBy,
  onReset,
  takeFocus,
  onSelectCluster,
  onSelectPaper,
  folded,
  onFolded,
  onClose,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const cluster = clusterAt(graph.hierarchy, clusterRef);

  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
    if (cluster && takeFocus()) heading.current?.focus();
  }, [clusterRef.depth, clusterRef.clusterId, takeFocus]);

  if (!cluster) return null;

  const parentRef = parentCluster(graph.hierarchy, clusterRef);
  const parent = parentRef ? clusterAt(graph.hierarchy, parentRef) : undefined;
  const children = subClusters(graph.hierarchy, clusterRef);
  const reps = clusterRepresentatives(graph, clusterRef, hidden);
  const stats = clusterStats(graph, cluster, hidden);
  const years = formatYears(stats.yearMin, stats.yearMax);
  const citations = formatCitations(stats.citationsMin, stats.citationsMax);
  const hasLabel = cluster.label.trim().length > 0;
  const generated = generatedName(cluster, names);
  const label = clusterDisplayLabel(cluster, names);
  const sourceTitle = generated
    ? graph.namingModel ?? "AI-generated name"
    : "Keywords from paper titles";

  const related = relatedClusters(graph.hierarchy, clusterRef);

  return (
    <div ref={box} id="graph-inspector" data-folded={folded || undefined} className={INSPECTOR_SHELL}>
      <InspectorHead closeLabel="Close topic details" {...{ folded, onFolded, onClose }}>
        <TopicDot color={topicColor(graph.hierarchy, clusterRef)} className="" /> {parentRef ? "SUB-TOPIC" : "TOPIC"}
      </InspectorHead>

      {parentRef && parent && (
        <button
          type="button"
          onClick={() => onSelectCluster(parentRef)}
          className="inline-flex max-w-full items-center gap-1 text-left text-[11px] font-semibold text-sec hover:text-ink"
        >
          <ArrowUpLeft size={13} className="shrink-0" />
          <span className="min-w-0 wrap-anywhere">{clusterLinkLabel(parent, names)}</span>
        </button>
      )}

      <div className="space-y-1">
        <h2 ref={heading} tabIndex={-1} className="type-h5 text-ink">
          {label}
        </h2>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-metric text-sec">
          <span className="px-2 py-0.5 rounded ok-recessed text-ink">
            {stats.visible !== stats.total ? `${stats.visible} of ${stats.total}` : stats.total}{" "}
            {stats.total === 1 ? "paper" : "papers"}
          </span>
          {hasLabel && (
            <span title={sourceTitle} className="px-2 py-0.5 rounded ok-recessed-soft text-sec">
              {generated ? "AI-generated name" : "Keywords"}
            </span>
          )}
        </div>
        {(years || citations) && (
          <div className="text-[11px] text-sec">
            {[years, citations].filter(Boolean).join(" · ")}
          </div>
        )}
      </div>

      {!stats.visible && hiddenBy && (
        <div className="space-y-2">
          <p role="status" className="text-xs text-ink">
            All papers of this topic are hidden by {hiddenBy}, so the graph shows the others. Broaden your filters or reset them to see these again.
          </p>
          <button type="button" onClick={onReset} className={INSPECTOR_ACTION}>Reset filters and score cutoff</button>
        </div>
      )}

      {cluster.keyphrases.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {cluster.keyphrases.slice(0, 6).map((phrase) => (
            <span key={phrase} className="px-2 py-0.5 rounded-full ok-recessed-soft text-[11px] text-sec">
              {phrase}
            </span>
          ))}
        </div>
      )}

      {children.length > 0 && (
        <div className="space-y-1.5">
          <div className="type-h6 text-sec">SUB-TOPICS ({children.length})</div>
          <ul className="space-y-1">
            {children.map(({ ref, cluster: child }) => {
              const childStats = clusterStats(graph, child, hidden);
              return (
                <li key={`${ref.depth}:${ref.clusterId}`}>
                  <button
                    type="button"
                    onClick={() => onSelectCluster(ref)}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl ok-recessed-soft hover:opacity-90 flex items-start justify-between gap-2 text-xs"
                  >
                    <span className="min-w-0 wrap-anywhere text-ink font-medium leading-snug">{clusterLinkLabel(child, names)}</span>
                    <span className="shrink-0 font-mono-metric text-[10px] text-sec mt-0.5">
                      {childStats.visible !== childStats.total
                        ? `${childStats.visible}/${childStats.total}`
                        : childStats.total}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {reps.length > 0 && (
        <div className="space-y-1.5">
          <div className="type-h6 text-sec">
            {reps.some((paper) => !isScored(paper.ok_score))
              ? "REPRESENTATIVE PAPERS"
              : stats.visible !== stats.total ? "HIGHEST-SCORING VISIBLE PAPERS" : "HIGHEST-SCORING PAPERS"}
          </div>
          <ul className="space-y-1.5">
            {reps.map((paper) => (
              <li key={paper.id}>
                <button
                  type="button"
                  onClick={() => onSelectPaper(paper.id)}
                  className="w-full text-left px-2.5 py-2 rounded-xl ok-recessed-soft hover:opacity-90 space-y-0.5"
                >
                  <div className="text-xs font-medium text-ink line-clamp-2 leading-snug">{titleOf(paper)}</div>
                  <div className="text-[10px] font-mono-metric text-sec">
                    {paper.year ?? "Year unknown"} · {paper.citation_count?.toLocaleString() ?? "—"} citations · Score{" "}
                    {isScored(paper.ok_score) ? paper.ok_score.display_score.toFixed(1) : "—"}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {related.length > 0 && (
        <div className="space-y-1.5">
          <div className="type-h6 text-sec">RELATED TOPICS</div>
          <p className="text-[11px] text-sec">
            Link counts come from the original graph, before filters or expansion.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {related.map(({ ref, cluster: other, edgeCount }) => (
              <button
                key={`${ref.depth}:${ref.clusterId}`}
                type="button"
                onClick={() => onSelectCluster(ref)}
                className="px-2.5 py-1 rounded-xl ok-recessed-soft hover:opacity-90 text-[11px] text-ink text-left"
              >
                {clusterLinkLabel(other, names)}{" "}
                <span className="font-mono-metric text-[10px] text-sec">({edgeCount})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
