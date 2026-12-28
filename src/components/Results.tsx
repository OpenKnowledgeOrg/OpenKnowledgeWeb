import { BookmarkPlus, ChevronRight, ListFilter, SearchX, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { paperDetails, SearchError } from "../api/client";
import type { Paper, PaperDetail, SearchMeta } from "../api/types";
import { MAX_NAME } from "../api/library";
import { SEMANTIC_SORT } from "../features";
import { ReportLink } from "../feedback/Feedback";
import { EMPTY_STATE, searchRequest, type SearchState } from "../search/params";
import type { SearchResult } from "../search/useSearch";
import { useShownError } from "../search/useShownError";
import { useMedia } from "../useMedia";
import { LibraryNotice, useLibrary } from "../user/LibraryState";
import { activeFilters } from "./Filters";
import { useDismiss } from "./overlay";
import { PaperMetadata, ResultMetadata } from "./Zotero";
import { PaperInspector, ResultCard } from "./ResultCard";

interface Props {
  state: SearchState;
  result: SearchResult;
  /** The paper the address names. Without one, the first is shown beside the list. */
  selected: string | undefined;
  /** `covers`: the paper is shown over the list, so that Back closes it. */
  onSelect: (id: string | undefined, covers?: boolean) => void;
  onRetry: () => void;
  onSearch: (next: SearchState) => void;
  onNavigate: (view: "home" | "graph" | "clusters" | "library", paperId?: string) => void;
  onFilters: () => void;
  notify: (message: string) => void;
  /** The page's latest message, shown again in the inspector's dialog, which covers it. */
  notice: string;
}

const interpretations: Record<SearchMeta["interpretation"], string> = {
  paper: "a paper title",
  topic: "a topic",
  DOI: "a DOI",
  ArXiv: "an arXiv ID",
  PubMed: "a PubMed ID",
  PubMedCentral: "a PubMed Central ID",
  MAG: "a Microsoft Academic Graph ID",
  ACL: "an ACL Anthology ID",
  DBLP: "a DBLP key",
  corpusid: "a Semantic Scholar corpus ID",
};

export const primary = "px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#757baf]";
const pager = "px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-ink disabled:opacity-50";

function Skeleton({ inspector = false }: { inspector?: boolean }) {
  return (
    <div className="space-y-3 motion-safe:animate-pulse" aria-hidden="true">
      <div className="ok-recessed rounded-lg h-5 w-4/5" />
      <div className="ok-recessed rounded-lg h-4 w-3/5" />
      <div className="ok-recessed rounded-lg h-4 w-2/5" />
      {inspector && <div className="ok-recessed rounded-lg h-48" />}
    </div>
  );
}

function Inspector({ paper, snapshot, onRetry, ...actions }: Pick<Props, "notify" | "onNavigate" | "onRetry"> & {
  paper: Paper;
  snapshot: string | null;
}) {
  const [result, setResult] = useState<PaperDetail | SearchError>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // The app answers within 44 s: 6 for the session, 19 waiting for its turn, 2 for a token and 17 for search.
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(50000)]);
    paperDetails(paper, snapshot, signal).then(
      (detail) => { if (!controller.signal.aborted) setResult(detail); },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setResult(error instanceof SearchError ? error : new SearchError("unexpected", "Could not load paper details."));
      },
    );
    return () => controller.abort();
  }, [paper, snapshot, attempt]);

  const error = useShownError(result instanceof SearchError ? result : undefined);
  if (result && !(result instanceof SearchError)) return (
    <>
      <PaperMetadata paper={result} />
      <PaperInspector paper={result} {...actions} />
    </>
  );
  if (!error) return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading paper details…</span>
      <Skeleton inspector />
    </div>
  );
  return (
    <div role="alert" className="space-y-3 text-xs text-sec">
      <div className="type-h6 text-mut">PAPER INSPECTOR</div>
      <p>{error.message}</p>
      {error.kind === "stale" ? (
        <button className={primary} onClick={onRetry}>Refresh results</button>
      ) : (
        <button className={primary} onClick={() => { setResult(undefined); setAttempt(n => n + 1); }}>Try again</button>
      )}
      <ReportLink reference={error.reference} />
    </div>
  );
}

/** Messages live and die with one mobile inspector, so a reload or late copy cannot label the next paper. */
function MobileInspector({ notice, ...props }: Omit<Parameters<typeof Inspector>[0], "notify"> & Pick<Props, "notice">) {
  const [message, setMessage] = useState("");
  return (
    <>
      <Inspector {...props} notify={setMessage} />
      <div className="sticky bottom-0 mt-2 space-y-2 bg-[var(--bg-card)]">
        <LibraryNotice notice={notice} />
        <p className="ok-recessed text-xs text-sec rounded-lg p-2 empty:hidden [overflow-wrap:anywhere]" role="status">
          {message}
        </p>
      </div>
    </>
  );
}

export function Results({ state, result, selected, onSelect, onRetry, onSearch, onNavigate, onFilters, notify, notice }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { saveSearch } = useLibrary();

  const error = useShownError(result.status === "error" ? result.error : undefined);
  const loading = result.status === "loading" || (result.status === "error" && !error);
  const response = result.status === "success" ? result.response : null;
  const meta = response?.meta;
  const papers = response?.data ?? [];
  const end = meta ? meta.offset + papers.length : 0;
  // The server ends paging early on a full page although more papers match.
  const cut = meta?.next_offset === null && papers.length === meta.limit
    && (meta.total_relation === "gte" || meta.total > end);
  const count = meta && `${meta.total.toLocaleString()}${meta.total_relation === "gte" ? "+" : ""} matching`;
  const filters = activeFilters(state);

  function page(offset: number) {
    onSearch({ ...state, offset });
    heading.current?.focus({ preventScroll: true });
  }

  function resetFilters() {
    onSearch({ ...EMPTY_STATE, q: state.q, flow: state.flow });
    heading.current?.focus({ preventScroll: true });
  }

  function retry() {
    onRetry();
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <PaperBrowser
      id="view-list"
      labelledBy="results-heading"
      loading={loading}
      papers={papers}
      selected={selected}
      onSelect={onSelect}
      snapshot={meta?.snapshot ?? null}
      onRetry={onRetry}
      onNavigate={onNavigate}
      notify={notify}
      notice={notice}
      header={<>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 ref={heading} id="results-heading" tabIndex={-1} className="type-h2 text-ink">
              Ranked Literature
            </h1>
            <span
              id="list-count-pill"
              role="status"
              className="font-mono-metric text-xs font-semibold px-2.5 py-1 rounded-full ok-recessed text-sec"
            >
              {loading ? "Searching…" : (count ?? "—")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              aria-haspopup="dialog"
              onClick={onFilters}
              className="lg:hidden px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-ink hover:opacity-85 flex items-center gap-1.5 shrink-0"
            >
              <ListFilter className="w-3.5 h-3.5 text-[#757baf]" />
              <span>Filters</span>
              {filters > 0 && (
                <span className="font-mono-metric text-[10px] px-1.5 rounded-full bg-black/10 dark:bg-white/10">
                  {filters}<span className="sr-only"> active</span>
                </span>
              )}
            </button>
            <select
              id="list-sort-select"
              aria-label="Sort results"
              value={state.sort}
              onChange={(event) => {
                const sort = event.target.value;
                if (sort === "relevance" || sort === "year_desc" || sort === "citations_desc") {
                  onSearch({ ...state, sort, offset: 0 });
                }
              }}
              className="px-3 max-[350px]:px-1.5 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-ink min-w-0"
              disabled={!state.q}
            >
              <option value="relevance">Sort: Relevance Score</option>
              <option value="year_desc">Sort: Newest Year</option>
              <option value="citations_desc">Sort: Most Cited</option>
              {SEMANTIC_SORT && (
                <option value="semanticSim" disabled>
                  Sort: Semantic Similarity
                </option>
              )}
            </select>
            <button
              disabled={!state.q}
              onClick={() => saveSearch(state.q.slice(0, MAX_NAME), { ...searchRequest(state), offset: 0 })}
              className="px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-ink hover:opacity-85 flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#757baf]" />
              <span>Save Search</span>
            </button>
          </div>
        </div>

        {result.status === "idle" && (
          <div className="ok-card rounded-2xl p-10 text-center space-y-3">
            <h2 className="type-h4 text-ink">Find papers</h2>
            <p className="text-xs text-sec">Enter a title, identifier or topic in the search box above.</p>
          </div>
        )}
        {error && (
          <div role="alert" className="ok-card rounded-2xl p-10 text-center space-y-3">
            <h2 className="type-h4 text-ink">
              {error.kind === "access"
                ? "Access required"
                : error.kind === "invalid"
                  ? "Check your search"
                  : "Search unavailable"}
            </h2>
            <p className="text-xs text-sec">{error.message}</p>
            {error.kind !== "invalid" && (
              <button className={primary} onClick={retry}>
                Try again
              </button>
            )}
            <ReportLink reference={error.reference} />
            {error.kind === "invalid" && state.offset > 0 && (
              <button className={primary} onClick={() => page(0)}>
                Go to the first page
              </button>
            )}
          </div>
        )}
        {response && papers.length === 0 && (
          <div id="list-empty-state" className="ok-card rounded-2xl p-10 text-center space-y-3">
            <SearchX className="w-8 h-8 mx-auto text-mut" />
            <h2 className="type-h4 text-ink">
              {state.offset ? "No papers on this page"
                : filters ? "No papers match your active filters"
                : <span className="line-clamp-3 [overflow-wrap:anywhere]">Nothing found for “{state.q}”</span>}
            </h2>
            <p className="text-xs text-sec">
              {state.offset || filters
                ? "Try changing your search or expanding the publication year range."
                : "Check the spelling or try fewer words."}
            </p>
            {(state.offset > 0 || filters > 0) && (
              <button
                className={primary}
                onClick={() => (state.offset ? page(0) : resetFilters())}
              >
                {state.offset ? "Go to the first page" : "Reset Filters"}
              </button>
            )}
          </div>
        )}
      </>}
      footer={meta && (
          <div className="text-xs text-sec space-y-3 [overflow-wrap:anywhere]">
            <p>
              Read as {interpretations[meta.interpretation] ?? meta.interpretation}
              {meta.snapshot && (
                <>
                  {" "}
                  · Search index <span className="font-mono-metric">{meta.snapshot}</span>
                </>
              )}
            </p>
            <Pager meta={meta} onPage={page} />
            {cut && <p>Narrow your search to see results beyond the first {end.toLocaleString()}.</p>}
          </div>
        )}
    />
  );
}

export function Pager({ meta, onPage }: {
  meta: Pick<SearchMeta, "offset" | "limit" | "next_offset">;
  onPage: (offset: number) => void;
}) {
  if (!meta.offset && meta.next_offset === null) return null;
  return (
    <nav className="flex justify-between items-center gap-2" aria-label="Result pages">
      <button
        className={pager}
        disabled={!meta.offset}
        onClick={() => onPage(Math.max(0, meta.offset - meta.limit))}
      >
        ← Previous
      </button>
      <span className="font-mono-metric">Page {Math.floor(meta.offset / meta.limit) + 1}</span>
      <button
        className={pager}
        disabled={meta.next_offset === null}
        onClick={() => meta.next_offset !== null && onPage(meta.next_offset)}
      >
        Next →
      </button>
    </nav>
  );
}

/** Paper cards with the inspector of the selected one, beside them or in a dialog. */
export function PaperBrowser({
  id, labelledBy, loading, papers, selected, onSelect, snapshot, onRetry, onNavigate, notify, notice, header, footer,
}: Pick<Props, "selected" | "onSelect" | "onRetry" | "onNavigate" | "notify" | "notice"> & {
  id: string;
  labelledBy: string;
  loading: boolean;
  papers: Paper[];
  snapshot: string | null;
  header: ReactNode;
  footer: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => onSelect(undefined);
  const dismiss = useDismiss(close);
  const cards = useRef<HTMLDivElement>(null);
  const waited = useRef(false);
  const wide = useMedia("(min-width: 1280px)");
  // A link can name a paper that has left this list since. Then none is selected, rather than another one.
  const active = selected ? papers.find((paper) => paper.id === selected) : papers[0];
  const covering = !wide && !!selected && !!active;
  const actions = { onNavigate, notify };

  // The address decides whether the dialog is open. The browser can close it by itself, so this looks each time.
  useLayoutEffect(() => {
    if (!covering) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  });
  // While the list loads, the browser has nothing to scroll back to.
  useEffect(() => {
    if (waited.current && !loading && selected && active) {
      cards.current?.children[papers.indexOf(active)]?.scrollIntoView({ block: "center" });
    }
    waited.current = loading;
  }, [loading]);

  return (
    <section id={id} className="flex-1 flex gap-4 min-h-0" aria-labelledby={labelledBy} aria-busy={loading}>
      {papers.length > 0 && (wide ? collapsed : !covering) && <ResultMetadata papers={papers} />}
      <div className="flex-1 min-w-0 space-y-4">
        {header}
        <div ref={cards} id="list-cards-container" className="space-y-3.5">
          {loading &&
            Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="ok-card rounded-2xl" style={{ paddingBlock: 30 }}>
                <Skeleton />
              </div>
            ))}
          {papers.map((paper) => (
            <ResultCard
              key={paper.id}
              paper={paper}
              selected={paper === active}
              onSelect={() => onSelect(paper.id, !wide)}
              {...actions}
            />
          ))}
        </div>

        {footer}
      </div>
      <div className="hidden xl:block shrink-0 relative z-30">
        <button
          onClick={() => setCollapsed(!collapsed)}
          title="Toggle Paper Inspector"
          aria-expanded={!collapsed}
          aria-controls="right-inspector-aside"
          className="edge-handle flex items-center justify-center w-6 h-12 rounded-l-xl sticky top-[50vh] -translate-y-1/2 -mr-1"
        >
          <span
            id="right-edge-chevron"
            className={`inline-flex transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`}
          >
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      </div>
      <aside
        id="right-inspector-aside"
        aria-label="Paper Inspector"
        inert={collapsed}
        className={`hidden xl:block shrink-0 motion-safe:transition-[width,margin,opacity] duration-200 ${collapsed ? "w-0 -ml-4 opacity-0 overflow-hidden" : "w-[360px]"}`}
      >
        <div
          id="paper-inspector-card"
          key={active?.id}
          className="ok-panel rounded-2xl p-5 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto w-[360px]"
        >
          {loading ? (
            <Skeleton inspector />
          ) : active ? (
            wide && !collapsed && (
              <Inspector paper={active} snapshot={snapshot} onRetry={onRetry} {...actions} />
            )
          ) : (
            <div className="text-xs text-mut text-center py-8">
              Select a paper to see its details.
            </div>
          )}
        </div>
      </aside>
      {active && (
        <dialog
          ref={dialog}
          aria-label="Paper Inspector"
          onClose={() => { if (covering && !dialog.current?.open) close(); }}
          {...dismiss}
          className="ok-panel m-auto rounded-2xl p-5 w-[360px] max-h-[85dvh] backdrop:bg-black/30 motion-safe:open:animate-[reveal_180ms_ease-out]"
        >
          <button
            className="float-right sticky top-0 z-10 -ml-5 text-mut"
            onClick={close}
            aria-label="Close inspector"
          >
            <X size={20} />
          </button>
          {covering && (
            <MobileInspector
              key={active.id}
              paper={active}
              snapshot={snapshot}
              onRetry={onRetry}
              notice={notice}
              onNavigate={onNavigate}
            />
          )}
        </dialog>
      )}
    </section>
  );
}
