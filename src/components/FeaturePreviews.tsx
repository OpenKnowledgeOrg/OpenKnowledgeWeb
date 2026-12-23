import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  FileText,
  Folder,
  GitFork,
  Layers,
  MessageSquareText,
  Plus,
  Search,
  ShieldAlert,
  ArrowUp,
} from "lucide-react";
import type { ReactNode } from "react";

export type FeaturePreviewId =
  | "composer"
  | "ranking"
  | "communities"
  | "graph"
  | "library"
  | "alerts";

function PreviewFrame({
  bar,
  label,
  children,
}: {
  bar: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="ok-card rounded-3xl p-4 sm:p-5 relative overflow-hidden select-none pointer-events-none"
    >
      <span className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: bar }} />
      <div className="ok-recessed-soft rounded-2xl overflow-hidden">
        <div className="px-3.5 py-2 border-b ok-divider flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-black/15 dark:bg-white/20" />
            <span className="w-2 h-2 rounded-full bg-black/15 dark:bg-white/20" />
            <span className="w-2 h-2 rounded-full bg-black/15 dark:bg-white/20" />
          </div>
          <span className="font-mono-metric text-[10px] text-mut tracking-wide">{label}</span>
          <span className="w-8" />
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

function ComposerPreview() {
  return (
    <div className="space-y-3.5">
      <div className="ok-card rounded-2xl p-4 space-y-3">
        <p className="text-xs sm:text-sm text-ink leading-relaxed">
          How can graph neural networks classify citation intent in scientific papers?
        </p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-7 h-7 rounded-full ok-recessed inline-flex items-center justify-center text-ink">
              <Plus className="w-3.5 h-3.5" />
            </span>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
              style={{ backgroundColor: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" }}
            >
              Research Question
            </span>
            <span className="px-2.5 py-1 rounded-full ok-recessed text-[11px] font-medium text-sec">
              Seed Paper
            </span>
            <span className="px-2.5 py-1 rounded-full ok-recessed text-[11px] font-mono-metric text-sec">
              references.bib
            </span>
          </div>
          <span className="w-7 h-7 rounded-full inline-flex items-center justify-center text-white shrink-0 bg-[#757baf]">
            <ArrowUp className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      <div className="ok-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="type-h6 text-mut">MATCHED FROM REFERENCES.BIB</span>
          <span className="font-mono-metric px-2 py-0.5 rounded-full" style={{ background: "rgba(142,169,157,0.18)", color: "#567d6c" }}>
            12 matched · 0 duplicates
          </span>
        </div>
        <div className="space-y-1.5">
          {[
            { title: "Structural Scaffolds for Citation Intent Classification (SciCite)", meta: "Cohan et al. · NAACL 2019", doi: "10.18653/v1/N19-1361" },
            { title: "Measuring the Evolution of a Scientific Field through Citation Frames", meta: "Jurgens et al. · TACL 2018", doi: "10.1162/tacl_a_00028" },
          ].map((item) => (
            <div key={item.doi} className="ok-recessed-soft rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-ink truncate">{item.title}</div>
                <div className="text-[10px] text-mut">{item.meta}</div>
              </div>
              <span className="font-mono-metric text-[10px] px-1.5 py-0.5 rounded ok-card text-sec shrink-0">
                DOI ✓
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RankingPreview() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
      <div className="sm:col-span-5 ok-card rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="type-h6 text-mut">RANKING</span>
          <span className="font-mono-metric text-[10px] px-1.5 py-0.5 rounded-full ok-recessed text-sec">Live</span>
        </div>
        {[
          { label: "Citation Weight", val: "25%", pct: "25%", color: "#8ea99d" },
          { label: "Semantic Sim", val: "0.86", pct: "86%", color: "#757baf" },
        ].map((slider) => (
          <div key={slider.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-ink">{slider.label}</span>
              <span className="font-mono-metric text-sec">{slider.val}</span>
            </div>
            <div className="h-1.5 rounded-full ok-recessed relative">
              <div className="h-full rounded-full" style={{ width: slider.pct, backgroundColor: slider.color }} />
              <span
                className="w-3 h-3 rounded-full absolute top-1/2 -translate-y-1/2 -translate-x-1/2 shadow-sm"
                style={{ left: slider.pct, backgroundColor: slider.color }}
              />
            </div>
          </div>
        ))}
        <div className="pt-2 border-t ok-divider space-y-1.5">
          <span className="type-h6 text-mut">ARCHETYPES</span>
          <div className="flex flex-wrap gap-1">
            {[
              { name: "methodological", bg: "rgba(117,123,175,0.16)", fg: "var(--accent-primary-text)" },
              { name: "empirical", bg: "rgba(142,169,157,0.2)", fg: "#567d6c" },
              { name: "survey", bg: "rgba(161,122,157,0.18)", fg: "#835c7f" },
            ].map((chip) => (
              <span
                key={chip.name}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                style={{ background: chip.bg, color: chip.fg }}
              >
                {chip.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="sm:col-span-7 space-y-2.5">
        {[
          {
            score: "4.9",
            title: "Multi-Task Graph Attention for Rhetorical Citation Classification",
            meta: "ACL 2024 · 48 citations · Open Access",
            badge: "methodological",
            selected: true,
          },
          {
            score: "4.6",
            title: "Evaluating Citation Intent Across Scientific Domains",
            meta: "EMNLP 2023 · 112 citations · Peer Reviewed",
            badge: "empirical",
            selected: false,
          },
        ].map((paper) => (
          <div
            key={paper.title}
            className={`ok-card rounded-2xl p-3.5 space-y-2 ${paper.selected ? "ok-card-selected" : ""}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-ink leading-snug">{paper.title}</div>
              <span
                className="font-mono-metric text-xs font-bold px-2 py-0.5 rounded-lg shrink-0"
                style={{ background: "rgba(142,169,157,0.2)", color: "#567d6c" }}
              >
                {paper.score}
              </span>
            </div>
            <div className="text-[10px] text-mut">{paper.meta}</div>
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full ok-recessed text-sec">
                {paper.badge}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono-metric text-sec">
                <Copy className="w-3 h-3" /> Copy DOI
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CommunitiesPreview() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
      <div className="sm:col-span-7 ok-card rounded-2xl p-3 relative overflow-hidden graph-dot-grid min-h-[210px] flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1.5 relative z-10">
          <span className="ok-recessed rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-ink">
            Constellation
          </span>
          <span className="ok-recessed rounded-full px-2 py-0.5 text-[10px] font-mono-metric text-sec">
            Bridges: ON
          </span>
        </div>
        <svg viewBox="0 0 320 175" className="w-full h-40">
          {/* Community hulls */}
          <ellipse cx="86" cy="72" rx="58" ry="42" fill="#757baf" fillOpacity="0.14" stroke="#757baf" strokeOpacity="0.4" strokeWidth="1.2" />
          <ellipse cx="228" cy="64" rx="56" ry="38" fill="#8ea99d" fillOpacity="0.18" stroke="#8ea99d" strokeOpacity="0.45" strokeWidth="1.2" />
          <ellipse cx="164" cy="134" rx="64" ry="32" fill="#a17a9d" fillOpacity="0.16" stroke="#a17a9d" strokeOpacity="0.45" strokeWidth="1.2" />
          {/* Inter-community citation bridges */}
          <path d="M114 68 Q160 44 202 60" fill="none" stroke="#a17a9d" strokeWidth="1.6" strokeDasharray="4 3" />
          <path d="M98 92 Q122 118 148 128" fill="none" stroke="#757baf" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d="M214 82 Q200 112 184 128" fill="none" stroke="#8ea99d" strokeWidth="1.5" strokeDasharray="4 3" />
          {/* Cluster 1 nodes */}
          <circle cx="64" cy="66" r="6" fill="#757baf" />
          <circle cx="92" cy="56" r="8" fill="#757baf" />
          <circle cx="110" cy="76" r="5.5" fill="#757baf" />
          <circle cx="78" cy="88" r="5" fill="#757baf" />
          {/* Cluster 2 nodes */}
          <circle cx="206" cy="60" r="7.5" fill="#8ea99d" />
          <circle cx="236" cy="54" r="6" fill="#8ea99d" />
          <circle cx="250" cy="74" r="5.5" fill="#8ea99d" />
          <circle cx="220" cy="78" r="5" fill="#8ea99d" />
          {/* Cluster 3 nodes */}
          <circle cx="144" cy="132" r="7" fill="#a17a9d" />
          <circle cx="174" cy="128" r="8.5" fill="#a17a9d" />
          <circle cx="198" cy="140" r="5" fill="#a17a9d" />
          <circle cx="128" cy="144" r="4.5" fill="#a17a9d" />
        </svg>
        <div className="flex items-center gap-3 text-[10px] text-sec relative z-10">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#757baf]" />GNN Models</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#8ea99d]" />Benchmarks</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#a17a9d]" />Synthesis</span>
        </div>
      </div>

      <div className="sm:col-span-5 ok-card rounded-2xl p-3.5 flex flex-col justify-between space-y-2.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="type-h6 text-mut">COMMUNITY SYNTHESIS</span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#a17a9d]" />
          </div>
          <div className="text-xs font-semibold text-ink">Structural Citation Classifiers</div>
          <div className="ok-recessed-soft rounded-xl p-2.5 text-[11px] text-sec leading-relaxed">
            Section-aware scaffolds improve rare intent recall by 9–14% over abstract-only baselines{" "}
            <span className="font-mono-metric text-[10px] font-semibold text-[#835c7f]">[1, 4]</span>.
          </div>
          <div className="ok-recessed-soft rounded-xl p-2.5 text-[11px] text-sec leading-relaxed">
            Cross-domain transfer drops sharply without domain-tuned negatives{" "}
            <span className="font-mono-metric text-[10px] font-semibold text-[#835c7f]">[7]</span>.
          </div>
        </div>
        <div className="flex items-center justify-between text-[10px] pt-1 border-t ok-divider">
          <span className="text-mut font-mono-metric">14 papers</span>
          <span className="font-semibold text-[#835c7f] inline-flex items-center gap-1">
            <GitFork className="w-3 h-3" /> Open in Graph
          </span>
        </div>
      </div>
    </div>
  );
}

function GraphPreview() {
  return (
    <div className="space-y-3">
      <div className="ok-card rounded-2xl p-3.5 graph-dot-grid relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="ok-recessed rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-ink">
            2-hop Citation Lineage
          </span>
          <div className="flex items-center gap-2 text-[10px] text-sec font-mono-metric">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#757baf]" />uses</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#8ea99d]" />extends</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#a35f70]" />differences</span>
          </div>
        </div>

        <svg viewBox="0 0 460 135" className="w-full h-32">
          <defs>
            <marker id="arrow-uses" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L7 4 L0 7 Z" fill="#757baf" />
            </marker>
            <marker id="arrow-extends" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L7 4 L0 7 Z" fill="#8ea99d" />
            </marker>
            <marker id="arrow-diff" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L7 4 L0 7 Z" fill="#a35f70" />
            </marker>
          </defs>
          {/* Timeline guide lines */}
          <line x1="65" y1="12" x2="65" y2="112" stroke="var(--divider-hairline)" strokeDasharray="3 3" />
          <line x1="185" y1="12" x2="185" y2="112" stroke="var(--divider-hairline)" strokeDasharray="3 3" />
          <line x1="305" y1="12" x2="305" y2="112" stroke="var(--divider-hairline)" strokeDasharray="3 3" />
          <line x1="410" y1="12" x2="410" y2="112" stroke="var(--divider-hairline)" strokeDasharray="3 3" />
          {/* Edges */}
          <path d="M78 62 L171 38" stroke="#757baf" strokeWidth="2" fill="none" markerEnd="url(#arrow-uses)" />
          <path d="M78 68 L171 88" stroke="#8ea99d" strokeWidth="2" fill="none" markerEnd="url(#arrow-extends)" />
          <path d="M198 38 L291 58" stroke="#8ea99d" strokeWidth="2" fill="none" markerEnd="url(#arrow-extends)" />
          <path d="M198 88 L291 66" stroke="#a35f70" strokeWidth="2.2" fill="none" markerEnd="url(#arrow-diff)" />
          <path d="M318 62 L396 48" stroke="#757baf" strokeWidth="2" fill="none" markerEnd="url(#arrow-uses)" />
          {/* Nodes */}
          <circle cx="65" cy="65" r="11" fill="#aea96e" />
          <circle cx="185" cy="36" r="10" fill="#757baf" />
          <circle cx="185" cy="90" r="10" fill="#8ea99d" />
          <circle cx="305" cy="62" r="13" fill="#757baf" stroke="#ffffff" strokeWidth="2.5" />
          <circle cx="410" cy="46" r="10" fill="#a35f70" />
          {/* Year labels */}
          <text x="65" y="128" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">2018</text>
          <text x="185" y="128" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">2020</text>
          <text x="305" y="128" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">2023</text>
          <text x="410" y="128" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">2025</text>
        </svg>
      </div>

      <div className="ok-card rounded-2xl p-3.5 flex items-start gap-3">
        <span
          className="px-2 py-0.5 rounded-full text-[10px] font-mono-metric font-semibold shrink-0 mt-0.5"
          style={{ background: "rgba(163,95,112,0.18)", color: "#8f4c5d" }}
        >
          differences
        </span>
        <p className="text-[11px] text-sec leading-relaxed">
          “Unlike prior citation frame classifiers, our temporal split reveals a 12-point drop on cross-venue biomedical
          citations…”
        </p>
      </div>
    </div>
  );
}

function LibraryPreview() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
      <div className="sm:col-span-5 ok-card rounded-2xl p-3.5 space-y-2.5">
        <div className="type-h6 text-mut">FOLDERS</div>
        <div className="space-y-1.5">
          {[
            { name: "All Saved Papers", count: "24", color: "#6e91b0", active: false },
            { name: "Citation Graphs", count: "9", color: "#757baf", active: true },
            { name: "Replication Audits", count: "6", color: "#a35f70", active: false },
          ].map((folder) => (
            <div
              key={folder.name}
              className={`rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] ${
                folder.active ? "ok-recessed font-semibold text-ink" : "text-sec"
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                <span className="truncate">{folder.name}</span>
              </span>
              <span className="font-mono-metric text-[10px] text-mut">{folder.count}</span>
            </div>
          ))}
        </div>
        <div className="pt-2 border-t ok-divider space-y-1.5">
          <div className="type-h6 text-mut">SAVED SEARCHES</div>
          <div className="ok-recessed-soft rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] text-sec">
            <Search className="w-3 h-3 text-mut shrink-0" />
            <span className="truncate">citation intent GNN · 2020–2026</span>
          </div>
        </div>
      </div>

      <div className="sm:col-span-7 space-y-2.5">
        <div className="ok-card rounded-2xl p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-ink leading-snug">
              Structural Scaffolds for Citation Intent Classification
            </div>
            <Bookmark className="w-3.5 h-3.5 text-[#6e91b0] shrink-0" />
          </div>
          <div className="text-[10px] text-mut">Cohan et al. · NAACL 2019 · Citation Graphs</div>
          <div className="ok-recessed-soft rounded-xl p-2.5 flex items-start gap-2">
            <MessageSquareText className="w-3.5 h-3.5 text-[#6e91b0] shrink-0 mt-0.5" />
            <p className="text-[11px] text-sec leading-snug">
              Baseline for Section 3 — compare macro-F1 on SciCite and ACL-ARC splits.
            </p>
          </div>
        </div>

        <div className="ok-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-ink truncate">
              OpenAlex: A Fully-Open Index of Scholarly Works
            </div>
            <div className="text-[10px] text-mut">Priem et al. · 2022 · 2 notes</div>
          </div>
          <span className="font-mono-metric text-[10px] px-2 py-0.5 rounded-full ok-recessed text-sec shrink-0">
            Saved
          </span>
        </div>
      </div>
    </div>
  );
}

function AlertsPreview() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="px-2.5 py-1 rounded-full text-[11px] font-mono-metric font-semibold inline-flex items-center gap-1.5"
          style={{ background: "rgba(163,95,112,0.18)", color: "#8f4c5d" }}
        >
          <ShieldAlert className="w-3.5 h-3.5" /> differences
        </span>
        <span className="px-2.5 py-1 rounded-full ok-card text-[11px] font-mono-metric font-semibold text-ink inline-flex items-center gap-1.5">
          <Check className="w-3 h-3 text-[#a35f70]" /> replication
        </span>
        <span className="px-2.5 py-1 rounded-full ok-card text-[11px] font-mono-metric text-sec inline-flex items-center gap-1">
          <Layers className="w-3 h-3 text-mut" /> 3 alerts surfaced
        </span>
      </div>

      <div className="ok-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="text-xs font-semibold text-ink leading-snug">
            Re-evaluating Citation Intent Benchmarks Under Temporal Shift
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
            style={{ background: "rgba(163,95,112,0.18)", color: "#8f4c5d" }}
          >
            Refutation
          </span>
        </div>
        <div
          className="rounded-xl p-2.5 text-[11px] leading-relaxed"
          style={{ background: "rgba(163,95,112,0.1)", color: "var(--text-secondary)" }}
        >
          <span className="font-semibold text-[#8f4c5d]">2 refuting citations:</span> Replication audit found leakage
          between citing context windows in earlier benchmarks.
        </div>
      </div>

      <div className="ok-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileText className="w-4 h-4 text-mut shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-ink truncate">
              Zero-Shot Citation Frame Detection with Open Models
            </div>
            <div className="text-[10px] text-mut">arXiv preprint · 2026 · 0 indexed citations</div>
          </div>
        </div>
        <span
          className="px-2 py-1 rounded-lg font-mono-metric text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
          style={{ background: "var(--accent-secondary-soft)", color: "var(--accent-secondary-text)" }}
        >
          <AlertTriangle className="w-3 h-3" /> ! Limited S2 data
        </span>
      </div>
    </div>
  );
}

const PREVIEW_META: Record<FeaturePreviewId, { label: string; render: () => ReactNode }> = {
  composer: { label: "QUERY COMPOSER", render: () => <ComposerPreview /> },
  ranking: { label: "RANKED LITERATURE", render: () => <RankingPreview /> },
  communities: { label: "COMMUNITIES & SYNTHESIS", render: () => <CommunitiesPreview /> },
  graph: { label: "CITATION GRAPH · TIMELINE", render: () => <GraphPreview /> },
  library: { label: "PERSONAL LIBRARY", render: () => <LibraryPreview /> },
  alerts: { label: "AUDIT & DATA ALERTS", render: () => <AlertsPreview /> },
};

export function FeaturePreview({ id, bar }: { id: FeaturePreviewId; bar: string }) {
  const { label, render } = PREVIEW_META[id];
  return (
    <PreviewFrame bar={bar} label={label}>
      {render()}
    </PreviewFrame>
  );
}
