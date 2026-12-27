import { ArrowRight, Copy, ExternalLink, GitFork } from "lucide-react";
import { withIds } from "../api/authors";
import { paperLinks, type PaperLink } from "../api/links";
import type { Paper, PaperDetail } from "../api/types";
import { AuthorNames } from "../author/AuthorNames";
import { GRAPH_ENABLED } from "../features";
import { SaveButton } from "../user/SaveButton";
import { openFeedback, useFeedback } from "../feedback/Feedback";

interface PaperProps {
  paper: Paper;
  notify: (message: string) => void;
  onNavigate: (view: "graph", paperId?: string) => void;
}

const accent = { background: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" };
const unavailable = "Relevance scores are unavailable for this search.";

function citations(paper: Paper) {
  return paper.citation_count === null
    ? "Citation count unavailable"
    : `${paper.citation_count.toLocaleString()} citations`;
}

function PaperActions({ paper, onNavigate, expanded }: PaperProps & { expanded?: boolean }) {
  const layout = expanded ? "flex-1 py-2 px-3 justify-center gap-1.5" : "px-2.5 py-1.5 gap-1";
  const button = `${layout} rounded-xl ok-recessed text-xs font-semibold text-ink hover:opacity-85 transition-all flex items-center`;
  return (
    <>
      <SaveButton id={paper.id} label={expanded ? "Save to Library" : "Save"} className={button} />
      {GRAPH_ENABLED && (
        <button className={button} onClick={() => onNavigate("graph", paper.id)}>
          <GitFork className="w-3.5 h-3.5 text-[#757baf]" />
          <span>{expanded ? "Open in Graph" : "In Graph"}</span>
          <ArrowRight className="w-3 h-3 text-mut" />
        </button>
      )}
    </>
  );
}

export function ResultCard({
  paper,
  selected,
  onSelect,
  ...actions
}: PaperProps & { selected: boolean; onSelect: () => void }) {
  return (
    <article
      onClick={onSelect}
      style={{ paddingTop: 30, paddingBottom: 30 }}
      className={`ok-card ok-card-interactive rounded-2xl px-5 cursor-pointer flex items-start justify-between gap-4 motion-safe:animate-[reveal_180ms_ease-out] ${selected ? "ok-card-selected" : ""}`}
    >
      <div className="space-y-3 min-w-0 flex-1 [overflow-wrap:anywhere]">
        <h2 className="type-paper-title text-ink">
          <button className="sm:line-clamp-6 text-left" aria-pressed={selected}>
            {paper.title || "Untitled paper"}
          </button>
        </h2>
        <p className="type-author text-sec">{authors(paper)}</p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="type-badge px-2 py-0.5 rounded-full inline-flex items-center gap-1.5" style={accent}>
            <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#757baf]" />
            Semantic Scholar · {paper.release || "release not stated"}
          </span>
          {paper.open_access && (
            <span className="type-badge px-2 py-0.5 rounded-full bg-[rgba(142,169,157,0.18)] text-[#567d6c] dark:text-[#a9cbbb]">
              Open Access
            </span>
          )}
          {paper.retracted && (
            <span className="type-badge px-2 py-0.5 rounded-full bg-red-100 text-red-800">Retracted</span>
          )}
          <span className="font-mono-metric text-xs text-mut">{paper.year ?? "Year unknown"}</span>
          <span className="text-xs text-mut">·</span>
          <span className="font-mono-metric text-xs text-mut">{citations(paper)}</span>
        </div>
        <PaperLinks paper={paper} />
      </div>

      <div className="flex flex-col items-end justify-between gap-3 shrink-0">
        <div className="text-right" title={unavailable}>
          <div className="text-[10px] font-mono-metric text-mut uppercase">Score</div>
          <div className="type-score text-[var(--accent-primary-text)]">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Unavailable</span>
          </div>
        </div>
        <div
          className="flex items-center gap-1.5 max-[365px]:flex-col max-[365px]:items-end cursor-default"
          onClick={(event) => event.stopPropagation()}
        >
          <PaperActions paper={paper} {...actions} />
        </div>
      </div>
    </article>
  );
}

/** Plain links out; the card's own click selects the paper, so a link click stops there. */
export function PaperLinks({ paper }: { paper: Pick<Paper, "id" | "ids" | "title"> }) {
  const links = paperLinks(paper).filter((item) => item.href);
  if (!links.length) return null;
  return (
    <ul aria-label="Read elsewhere" className="flex flex-wrap gap-x-3 gap-y-1 text-xs cursor-default" onClick={(event) => event.stopPropagation()}>
      {links.map((item) => (
        <li key={item.label}>
          <a
            href={item.href!}
            target="_blank"
            rel="noopener noreferrer"
            title={item.href!}
            className="inline-flex items-center gap-1 font-semibold hover:underline text-[var(--accent-primary-text)]"
          >
            {item.label}<span className="sr-only"> of {paper.title || "untitled paper"}</span>
            <ExternalLink aria-hidden="true" className="w-3 h-3" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Shown while abstracts are withheld. */
export function AbstractLink({ paper }: { paper: Paper }) {
  const source = paperLinks(paper).find((item) => item.href);
  if (!source) return "Abstracts are hidden for now.";
  return (
    <a
      href={source.href!}
      target="_blank"
      rel="noopener noreferrer"
      title={source.href!}
      className="font-semibold hover:underline text-[var(--accent-primary-text)]"
    >
      Look for the abstract at the source ({source.label}) <ExternalLink aria-hidden="true" className="inline w-3.5 h-3.5" />
    </a>
  );
}

function authors(paper: Paper) {
  if (!paper.authors?.length) return "Authors unavailable";
  return (
    <AuthorNames authors={withIds(paper.authors, paper.author_ids)} matched={paper.matched_author_name}
      more={(paper.author_count ?? 0) - paper.authors.length} />
  );
}

export function IdentifierRow({
  label,
  value,
  href,
  notify,
}: Omit<PaperLink, "value"> & { value: string | null; notify: PaperProps["notify"] }) {
  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      notify(`Copied ${label}`);
    } catch {
      notify(`Could not copy ${label}`);
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl ok-recessed-soft text-xs">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="type-h6 text-mut shrink-0">{label}</span>
        {value && href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={href}
            className="font-mono-metric text-[11px] truncate hover:underline text-[var(--accent-primary-text)]"
          >
            {value}
          </a>
        ) : value ? (
          <span className="font-mono-metric text-[11px] truncate text-sec" title="Not a valid identifier, so not linked">{value}</span>
        ) : (
          <span className="text-mut">Unavailable</span>
        )}
      </div>
      <button
        onClick={copy}
        title={`Copy ${label}`}
        disabled={!value}
        className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-mut hover:text-ink shrink-0 transition-colors disabled:opacity-50"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function PaperInspector({ paper, ...actions }: PaperProps & { paper: PaperDetail }) {
  const links = paperLinks(paper);
  const feedback = useFeedback();
  return (
    <div className="space-y-3 [overflow-wrap:anywhere] motion-safe:animate-[reveal_180ms_ease-out]">
      <div className="flex items-center justify-between gap-2 max-xl:sticky max-xl:top-0 max-xl:pr-7 max-xl:bg-[var(--bg-card)] max-xl:shadow-[0_-1.25rem_var(--bg-card)]">
        <span className="type-h6 text-mut">PAPER INSPECTOR</span>
        <span
          className="font-mono-metric text-xs font-semibold px-2 py-0.5 rounded-full"
          style={accent}
          title={unavailable}
        >
          Score —
        </span>
      </div>
      <h2 className="type-h4 text-ink">{paper.title || "Untitled paper"}</h2>
      <div className="text-xs text-sec">{authors(paper)}</div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-mut pt-1 border-t ok-divider">
        <span className="font-semibold text-ink">
          {paper.venue || "Venue unknown"} ({paper.year ?? "Year unknown"})
        </span>
        <span>·</span>
        <span className="font-mono-metric">{citations(paper)}</span>
      </div>
      {!paper.ids.doi && <IdentifierRow label="DOI" value={null} href={null} notify={actions.notify} />}
      {links.map((item) => (
        <IdentifierRow key={item.label} {...item} notify={actions.notify} />
      ))}

      <div className="pt-2 border-t ok-divider space-y-1.5">
        <div className="type-h6 text-mut">ORIGINAL AUTHOR ABSTRACT{paper.abstract_truncated && " · EXCERPT"}</div>
        <p className="type-abstract text-sec">{paper.abstract || (paper.text_hidden ? <AbstractLink paper={paper} /> : "Abstract unavailable · source unknown")}</p>
        {paper.abstract && (
          <div className="text-xs text-mut">
            {paper.abstract_source === "openalex"
              ? "OpenAlex (OurResearch)"
              : paper.abstract_source === "s2"
                ? "Semantic Scholar"
                : "Abstract source unknown"}
          </div>
        )}
      </div>
      {paper.tldr && (
        <div className="pt-2 border-t ok-divider space-y-1.5">
          <div className="type-h6 text-mut">TLDR{paper.tldr_truncated && " · EXCERPT"}</div>
          <p className="type-abstract text-sec">{paper.tldr}</p>
        </div>
      )}
      <div className="pt-3 border-t ok-divider flex flex-wrap gap-2">
        <PaperActions paper={paper} {...actions} expanded />
      </div>
      <div className="text-xs text-mut space-y-1">
        <p>
          Semantic Scholar · Corpus {paper.id} · {paper.release || "release not stated"} ·{" "}
          {paper.licence || "licence not stated"}
        </p>
        <p>Search index <span className="font-mono-metric">{paper.snapshot}</span></p>
        <p>
          {paper.reference_count === null
            ? "Reference count unavailable"
            : `${paper.reference_count.toLocaleString()} references`}{" "}
          ·{" "}
          {paper.open_access === null ? "Access status unknown" : paper.open_access ? "Open Access" : "Not open access"}
        </p>
        <p>
          {paper.retracted === null
            ? "Retraction status not checked"
            : paper.retracted
              ? "Retracted"
              : "Not marked as retracted"}
        </p>
        {feedback && (
          <button type="button" onClick={() => openFeedback(paper.id)} className="font-semibold hover:underline"
            style={{ color: "var(--accent-primary-text)" }}>
            Something wrong with this paper?
          </button>
        )}
      </div>
    </div>
  );
}
