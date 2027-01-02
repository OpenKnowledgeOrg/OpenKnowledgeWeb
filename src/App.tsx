import { FileUp, Moon, Search, Sun } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthorLinks } from "./author/AuthorNames";
import { AuthorPage } from "./author/AuthorPage";
import { BrandMark, Home, type HomeView } from "./Home";
import { Filters } from "./components/Filters";
import { Results } from "./components/Results";
import { Exploration } from "./components/Exploration";
import { COMMUNITIES_ENABLED, GRAPH_ENABLED } from "./features";
import { FeedbackButton } from "./feedback/Feedback";
import { EMPTY_STATE, MAX_QUERY_LENGTH, type SearchState } from "./search/params";
import { BibImport } from "./bibtex/BibImport";
import type { AuthorState } from "./author/url";
import { useSearch } from "./search/useSearch";
import { useUrlState } from "./search/useUrlState";
import { AccountButton, SessionProvider, useAccount } from "./user/Session";
import { LibraryPage } from "./user/LibraryPage";
import { LibraryProvider, useLibrary } from "./user/LibraryState";
import { returnedImport } from "./user/place";
import { useTheme } from "./theme";
import { useMedia } from "./useMedia";

// The libraries that draw a graph are large, so they load with the first one.
const GraphPage = lazy(() => import("./graph/GraphPage").catch(() => ({ default: GraphMissing })));

function GraphMissing() {
  return (
    <section id="view-graph" className="m-auto p-4 text-center text-xs text-sec">
      <h1 className="type-h5 text-ink">Graph</h1>
      <p role="alert">The graph view could not be loaded. Check your connection and reload the page.</p>
      <FeedbackButton place="raised" />
    </section>
  );
}

const TITLE = document.title;
const titles = {
  list: "Search results", clusters: "Communities", graph: "Graph", library: "Library", features: "Platform", contact: "Contact",
  author: "Author", // Its page adds the name.
};
const tabs = { list: "List", clusters: "Communities", graph: "Graph", library: "Library" } as const;

/** Every view has one h1, so keyboard and screen reader users go on from there. */
function focusHeading() {
  const heading = document.querySelector("h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function LibraryCount({ active }: { active: boolean }) {
  const { status, total } = useLibrary();
  if (status !== "ready" || total === null) return null;
  return (
    <>
      <span className={`ml-1.5 inline-block font-mono-metric text-[10px] px-1.5 rounded-full bg-black/10 ${active ? "" : "dark:bg-white/10"}`}>
        {total.toLocaleString()}
      </span>
      <span className="sr-only"> saved</span>
    </>
  );
}

function SearchForm({ state, onSearch, onNavigate, className }: {
  state: SearchState;
  onSearch: (next: SearchState) => void;
  onNavigate: (view: HomeView) => void;
  className: string;
}) {
  return (
    <form role="search" className={`${className} flex items-center gap-1.5 ok-recessed rounded-xl px-3 py-1.5`}
      onSubmit={event => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get("q")).trim();
        if (q) onSearch({ ...state, q, offset: 0 });
      }}>
      <Search className="w-4 h-4 text-mut shrink-0" />
      <input key={state.q} id="global-search-input" name="q" defaultValue={state.q} required maxLength={MAX_QUERY_LENGTH}
        aria-label="Search papers" placeholder="Search papers, questions, or DOIs..."
        className="w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-mut focus:outline-none" />
      <button type="button" onClick={() => onNavigate("bib")} title="Import .bib file"
        className="p-1 rounded-lg text-mut hover:text-ink transition-colors">
        <FileUp className="w-3.5 h-3.5" />
      </button>
    </form>
  );
}

function WorkspaceHeader({ view, dark, toggleTheme, search, onNavigate }: {
  view: keyof typeof tabs | "author";
  dark: boolean;
  toggleTheme: () => void;
  search: ReactNode;
  onNavigate: (view: HomeView) => void;
}) {
  const Theme = dark ? Sun : Moon;
  const { csrf } = useAccount();
  return (
    <header id="workspace-header" className="ok-nav sticky top-0 z-40 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button aria-label="OpenKnowledge, home" onClick={() => onNavigate("home")} className="flex items-center gap-2 shrink-0">
          <BrandMark />
          <span className="font-display font-bold text-base text-ink hidden sm:inline">OpenKnowledge</span>
        </button>
        <span id="header-breadcrumb" className="hidden lg:inline text-xs font-medium text-mut truncate" />
      </div>
      {search}
      <div className="flex items-center gap-1.5 shrink-0">
        <nav aria-label="Workspace" className="ok-recessed rounded-xl p-1 flex items-center gap-0.5">
          {Object.entries(tabs).filter(([id]) =>
            id === "graph" ? GRAPH_ENABLED : id === "clusters" ? COMMUNITIES_ENABLED : id !== "library" || csrf).map(([id, label]) => (
            <button key={id} id={`nav-${id}`} aria-current={view === id ? "page" : undefined}
              onClick={() => onNavigate(id as keyof typeof tabs)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${view === id ? "text-white bg-[#757baf]" : "text-sec hover:text-ink"}`}>
              {label}
              {id === "library" && <LibraryCount active={view === id} />}
            </button>
          ))}
        </nav>
        <button onClick={toggleTheme} title="Toggle light/dark mode" aria-pressed={dark} className="w-9 h-9 rounded-xl ok-recessed flex items-center justify-center text-sec hover:text-ink transition-colors">
          <Theme className="w-4 h-4" />
        </button>
        <AccountButton className="px-3 py-2 rounded-xl ok-recessed text-xs font-semibold text-ink hover:opacity-85 transition-opacity">
          Sign In
        </AccountButton>
      </div>
    </header>
  );
}

export function App() {
  const { state, navigate, library, openLibrary, author, openAuthor, page, openPage, graph, openGraph, backToSearch, paper, selectPaper } = useUrlState();
  const [panel, setPanel] = useState<"home" | "list" | "clusters" | null>(null);
  const [bib, setBib] = useState(() => !!returnedImport());
  const theme = useTheme();
  // The graph has filters of its own: they hide papers in it and leave the search as it is.
  const [graphFilters, setGraphFilters] = useState(EMPTY_STATE);
  const [collapsed, setCollapsed] = useState(false);
  const [message, setMessage] = useState("");
  const timer = useRef<number>(undefined);
  const filters = useRef<HTMLDialogElement>(null);
  const linked = useRef(false);
  const { result, retry } = useSearch(state);
  const view = author ? "author" : library ? "library" : page ?? (graph ? "graph" : panel) ?? (state.q ? "list" : "home");
  const canvas = view === "clusters" || view === "graph";

  useEffect(() => {
    const back = () => { setPanel(null); setBib(false); };
    window.addEventListener("popstate", back);
    return () => { window.removeEventListener("popstate", back); window.clearTimeout(timer.current); };
  }, []);
  useEffect(() => { document.title = view === "home" ? TITLE : `${titles[view]} — OpenKnowledge`; }, [view]);
  const shown = useRef({ view, q: state.q });
  useEffect(() => {
    const last = shown.current;
    shown.current = { view, q: state.q };
    // The control that led here can be gone or, in the footer, below the new page. The header's keep the focus.
    const from = document.activeElement;
    if ((last.view !== view || last.q !== state.q) && (from === document.body || from?.closest("footer"))) focusHeading();
  }, [view, state.q]);

  function notify(text: string) {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(""), 2700);
  }

  function open(next: HomeView, id?: string) {
    if (next === "bib") return setBib(true);
    if (next === "library") openLibrary();
    else if (next === "features" || next === "contact") openPage(next);
    else if (next === "graph") openGraph(id ?? "results");
    else {
      if (next === "home") navigate(EMPTY_STATE);
      else backToSearch();
      setPanel(next);
    }
    window.scrollTo(0, 0);
  }

  function showAuthor(next: AuthorState) {
    const other = next.id !== author?.id;
    linked.current = true;
    openAuthor(next);
    if (other) window.scrollTo(0, 0);
  }

  function submit(next: SearchState) {
    setPanel("list");
    navigate(next);
    window.scrollTo(0, 0);
  }

  const links = { open: (id: string) => showAuthor({ id, sort: "citations", offset: 0 }) };
  // As Tailwind's md. Below it the header has no room for the search.
  const wide = useMedia("(min-width: 48rem)");
  const search = <SearchForm state={state} onSearch={submit} onNavigate={open} className={wide ? "flex-1 max-w-md" : "mx-4 sm:mx-6 mt-4"} />;
  return (
    <SessionProvider notify={notify}>
      <LibraryProvider notify={notify}>
        <a href="#root" onClick={(event) => { event.preventDefault(); focusHeading(); window.scrollTo(0, 0); }}
          className="ok-float fixed left-4 top-3 z-50 rounded-xl px-3.5 py-2 text-xs font-semibold text-ink not-focus:sr-only">
          {view === "list" ? "Skip to results" : "Skip to content"}
        </a>
        {import.meta.env.MODE === "preview" && (
          <aside className="ok-recessed px-4 py-2 text-center text-xs text-sec">
            <strong>Preview with example data</strong> · Try a search for “learning”. Sign-in is simulated, and changes stay in this tab.
          </aside>
        )}
        {view === "home" || view === "features" || view === "contact" ? (
          <Home {...theme} page={view} notify={notify} onNavigate={open}
            onSearch={(q, flow) => submit({ ...EMPTY_STATE, q, flow })} />
        ) : (
          <AuthorLinks value={links}>
            <WorkspaceHeader {...theme} view={view} search={wide && search} onNavigate={open} />
            {!wide && search}
            {author ? (
              <main id="workspace-main" className="flex-1 w-full max-w-7xl mx-auto min-w-0 flex flex-col p-4 sm:p-6">
                <AuthorPage key={author.id} author={author} selected={paper} onSelect={selectPaper} focus={linked.current} onChange={showAuthor} onNavigate={open} notify={notify} notice={message} />
              </main>
            ) : view === "library" ? <main className="flex-1 flex flex-col"><LibraryPage onSearch={submit} /></main> : (
              <div id="workspace-shell" className={`flex-1 flex min-h-0 relative ${canvas ? "overflow-hidden" : ""}`}>
                {!graph && <Filters state={state} onNavigate={navigate} notify={notify} dialog={filters} notice={message}
                  collapsed={collapsed} onCollapsed={setCollapsed} />}
                <main id="workspace-main" className={`flex-1 min-w-0 flex flex-col ${canvas ? "p-0 overflow-hidden h-full" : "p-4 sm:p-6"}`}>
                  {graph ? (
                    <Suspense fallback={<p role="status" className="m-auto text-xs text-sec">Loading the citation graph…</p>}>
                      <GraphPage key={graph} scope={graph} onScope={openGraph} paper={paper} result={result} filters={graphFilters}
                        onFilters={setGraphFilters} collapsed={collapsed} onCollapsed={setCollapsed} notify={notify} notice={message} />
                    </Suspense>
                  ) : view === "clusters" ? <Exploration onNavigate={open} notify={notify} /> :
                    <Results state={state} result={result} selected={paper} onSelect={selectPaper} onRetry={retry} onSearch={submit} onNavigate={open} notify={notify} notice={message}
                      onFilters={() => filters.current?.showModal()} />}
                </main>
              </div>
            )}
          </AuthorLinks>
        )}
        {bib && <BibImport onClose={() => setBib(false)} notice={message} />}
        {view !== "graph" && <FeedbackButton place={canvas ? "raised" : "page"} />}
        <div role="status" id="toast-wrap" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center gap-2 max-w-[95vw] w-max">
          {message && <div className="ok-float rounded-full px-4 py-2 text-xs font-semibold text-ink flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#757baf] shrink-0" />{message}
          </div>}
        </div>
      </LibraryProvider>
    </SessionProvider>
  );
}
