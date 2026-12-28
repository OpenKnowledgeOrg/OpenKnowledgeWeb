import { useEffect, useRef, useState } from "react";
import type { AuthorPage as Page } from "../api/authors";
import { PaperBrowser, Pager, primary } from "../components/Results";
import { reportAuthor, ReportLink, useFeedback } from "../feedback/Feedback";
import type { HomeView } from "../Home";
import { useShownError } from "../search/useShownError";
import { AuthorLinks } from "./AuthorNames";
import { useAuthor } from "./useAuthor";
import type { AuthorState } from "./url";
import { YearBars } from "./YearBars";

const NAMES = 5;
const link = "font-semibold hover:underline text-[var(--accent-primary-text)]";
const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;

function OtherNames({ names }: { names: string[] }) {
  const [all, setAll] = useState(false);
  if (!names.length) return null;
  const more = names.length - NAMES;
  return (
    <p className="text-xs text-sec">
      Also written as {(all ? names : names.slice(0, NAMES)).join(" · ")}
      {more > 0 && (
        <>
          {" "}
          <button aria-expanded={all} onClick={() => setAll(!all)} className={link}>
            {all ? "Show fewer" : `Show ${more.toLocaleString()} more`}
          </button>
        </>
      )}
    </p>
  );
}

function Header({ author }: { author: Page }) {
  const { first_year: first, last_year: last } = author;
  const totals = [
    count(author.paper_count, "paper"),
    author.citation_count !== null && author.citation_count !== undefined && count(author.citation_count, "citation"),
    first && last && (first === last ? first : `${first}–${last}`),
  ].filter(Boolean);
  const lists = [["Top fields", author.fields], ["Top venues", author.venues]] as const;
  return (
    <>
      <OtherNames names={author.names.filter((name) => name !== author.name)} />
      <p className="text-sm text-ink">In OpenKnowledge: {totals.join(" · ")}</p>
      {author.years.length > 0 && <YearBars years={author.years} />}
      <dl className="space-y-1 text-xs empty:hidden">
        {lists.filter(([, values]) => values.length).map(([label, values]) => (
          <div key={label}>
            <dt className="inline font-semibold text-ink">{label}: </dt>
            <dd className="inline text-sec">{values.join(" · ")}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** The papers under one Semantic Scholar author ID. Mount it anew for another author. */
export function AuthorPage({ author, selected, onSelect, focus, onChange, onNavigate, notify, notice }: {
  author: AuthorState;
  selected: string | undefined;
  onSelect: (id: string | undefined, covers?: boolean) => void;
  /** Whether a link in the app led here, so that the keyboard goes on from the name. */
  focus: boolean;
  onChange: (next: AuthorState) => void;
  onNavigate: (view: HomeView, paperId?: string) => void;
  notify: (message: string) => void;
  notice: string;
}) {
  const { page, header, retry, ...answer } = useAuthor(author);
  const error = useShownError(answer.error);
  const loading = !page && !error;
  const feedback = useFeedback();
  const name = header && (header.name || "Unnamed author");
  const title = useRef<HTMLHeadingElement>(null);
  const works = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = `${name ?? "Author"} — OpenKnowledge`; }, [name]);
  useEffect(() => { if (focus) title.current?.focus({ preventScroll: true }); }, []);

  function show(change: Partial<AuthorState>) {
    onChange({ ...author, ...change });
    if (change.sort) return;
    works.current?.focus({ preventScroll: true });
    works.current?.scrollIntoView();
  }

  const papers = page?.papers ?? [];
  const end = page ? page.meta.offset + papers.length : 0;
  return (
    <AuthorLinks value={{ open: (id) => onChange({ id, sort: "citations", offset: 0 }), current: author.id }}>
      <PaperBrowser
        id="view-author"
        labelledBy="author-name"
        loading={loading}
        papers={papers}
        selected={selected}
        onSelect={onSelect}
        snapshot={page?.meta.snapshot ?? null}
        onRetry={retry}
        onNavigate={onNavigate}
        notify={notify}
        notice={notice}
        header={<>
          <div className="ok-panel rounded-2xl p-5 space-y-3 [overflow-wrap:anywhere]">
            <h1 ref={title} id="author-name" tabIndex={-1} className="type-h1 text-ink">
              {name ?? (error ? (error.kind === "missing" ? "Author not found" : "Author") : "Loading author…")}
            </h1>
            {header && <Header author={header} />}
            {header && (
              <div className="pt-3 border-t ok-divider text-xs text-sec space-y-1.5">
                <p>
                  Papers grouped by Semantic Scholar under one author ID. It may miss some of this person&rsquo;s papers
                  or include papers by someone with the same name.
                </p>
                {feedback && (
                  <button type="button" onClick={() => reportAuthor(author.id)} className={link}>
                    Report a problem with this profile
                  </button>
                )}
              </div>
            )}
            {!header && error?.kind === "missing" && <p className="text-sm text-sec">{error.message}</p>}
          </div>

          {error?.kind !== "missing" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 ref={works} id="author-works" tabIndex={-1} className="type-h3 text-ink">Papers</h2>
              <span role="status" className="sr-only">{loading ? "Loading papers…" : page ? `Papers ${papers.length ? author.offset + 1 : 0} to ${end}` : ""}</span>
              <select
                aria-label="Sort papers"
                value={author.sort}
                onChange={(event) => show({ sort: event.target.value === "year" ? "year" : "citations", offset: 0 })}
                className="px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-ink min-w-0"
              >
                <option value="citations">Sort: Most Cited</option>
                <option value="year">Sort: Newest Year</option>
              </select>
            </div>
          )}
          {error && (error.kind !== "missing" || header) && (
            <div role="alert" className="ok-card rounded-2xl p-10 text-center space-y-3">
              <h3 className="type-h4 text-ink">{error.kind === "access" ? "Access required" : "Papers unavailable"}</h3>
              <p className="text-xs text-sec">{error.message}</p>
              {error.kind === "invalid" ? author.offset > 0 && (
                <button className={primary} onClick={() => show({ offset: 0 })}>Go to the first page</button>
              ) : (
                <button className={primary} onClick={() => { retry(); works.current?.focus({ preventScroll: true }); }}>Try again</button>
              )}
              <ReportLink reference={error.reference} />
            </div>
          )}
          {page && papers.length === 0 && (
            <div className="ok-card rounded-2xl p-10 text-center space-y-3">
              <h3 className="type-h4 text-ink">No papers on this page</h3>
              <button className={primary} onClick={() => show({ offset: 0 })}>Go to the first page</button>
            </div>
          )}
        </>}
        footer={page && (
          <div className="text-xs text-sec space-y-3">
            <Pager meta={page.meta} onPage={(offset) => show({ offset })} />
            {page.meta.next_offset === null && papers.length > 0 && end < page.paper_count && (
              <p>Only the first {end.toLocaleString()} papers in this order can be shown.</p>
            )}
          </div>
        )}
      />
    </AuthorLinks>
  );
}
