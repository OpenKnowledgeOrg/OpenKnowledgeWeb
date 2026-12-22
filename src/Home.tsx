import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  Compass,
  FolderKanban,
  GitFork,
  ListFilter,
  Moon,
  Network,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  type LucideIcon,
} from "lucide-react";

import { EMPTY_STATE, MAX_QUERY_LENGTH } from "./search/params";
import { useSearch } from "./search/useSearch";
import { GRAPH_ENABLED } from "./features";
import { useShownError } from "./search/useShownError";
import { AccountButton } from "./user/Session";

export type HomeView = "home" | "features" | "library" | "clusters" | "graph" | "list" | "bib";
export type SearchFlow = "paper" | "topic";

export interface HomeProps {
  features: boolean;
  dark: boolean;
  toggleTheme: () => void;
  onNavigate: (view: HomeView) => void;
  onSearch: (q: string, flow: SearchFlow) => void;
  notify: (msg: string) => void;
}

type ComposerMode = "question" | "seed";

const HOME_COMPOSER_PLACEHOLDERS = [
  "Ask a research question — e.g., How can graph neural networks classify citation intent in scientific papers?",
  "Select a seed paper — e.g., Structural Scaffolds for Citation Intent Classification (SciCite)...",
  "Upload a .bib bibliography file to visualize citation lineage and uncover blind spots...",
  "Explore methodological refutations — e.g., Which papers challenge standard citation intent benchmarks?",
] as const;

const SEED_PLACEHOLDER = "Enter an exact paper title or paper ID...";
const PLACEHOLDER_INTERVAL_MS = 3600;

const ACTIVE_PILL: CSSProperties = {
  backgroundColor: "var(--accent-primary-soft)",
  color: "var(--accent-primary-text)",
};
const BRAND: CSSProperties = { backgroundColor: "#757baf" };

const NAV_ACTIVE = "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors";
const NAV_INACTIVE = "px-3.5 py-1.5 rounded-full text-xs font-medium text-sec hover:text-ink transition-colors";

const MODE_INACTIVE = "px-3.5 py-1.5 rounded-full ok-recessed text-xs font-semibold text-sec hover:text-ink transition-colors";

export function Home({ features, dark, toggleTheme, onNavigate, onSearch, notify }: HomeProps) {
  return (
    <>
      <HomeHeader features={features} dark={dark} toggleTheme={toggleTheme} onNavigate={onNavigate} />
      {features ? (
        <FeaturesMain onNavigate={onNavigate} />
      ) : (
        <HomeMain onNavigate={onNavigate} onSearch={onSearch} notify={notify} />
      )}
    </>
  );
}

export function BrandMark({ workspace = false }: { workspace?: boolean }) {
  return (
    <div className={`w-8 h-8 flex items-center justify-center shrink-0 ${workspace ? "rounded-xl" : "rounded-full"}`} style={BRAND}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <line x1="7" y1="8" x2="17" y2="7" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
        <line x1="7" y1="8" x2="12" y2="17" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
        <line x1="17" y1="7" x2="12" y2="17" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
        <circle cx="7" cy="8" r="3.4" fill="#ffffff" />
        <circle cx="17" cy="7" r="2.8" fill="#aea96e" />
        <circle cx="12" cy="17" r="3.1" fill="#8ea99d" />
      </svg>
    </div>
  );
}

function HomeHeader({
  features,
  dark,
  toggleTheme,
  onNavigate,
}: Pick<HomeProps, "features" | "dark" | "toggleTheme" | "onNavigate">) {
  const ThemeIcon = dark ? Sun : Moon;
  return (
    <header id="home-header" className="home-frosted-nav sticky top-0 z-40 px-4 sm:px-8 h-16 grid grid-cols-3 items-center">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "auto" })}
          className="flex items-center gap-2.5 focus:outline-none"
        >
          <BrandMark />
          <span className="font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
        </button>
      </div>

      <nav className="hidden md:flex items-center justify-center gap-2" aria-label="Main">
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className={features ? NAV_INACTIVE : NAV_ACTIVE}
          style={features ? undefined : ACTIVE_PILL}
          aria-current={features ? undefined : "page"}
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => onNavigate("features")}
          className={features ? NAV_ACTIVE : NAV_INACTIVE}
          style={features ? ACTIVE_PILL : undefined}
          aria-current={features ? "page" : undefined}
        >
          Features
        </button>
      </nav>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle light/dark mode"
          aria-pressed={dark}
          className="w-9 h-9 rounded-full ok-recessed flex items-center justify-center text-sec hover:text-ink transition-colors"
        >
          <ThemeIcon className="w-4 h-4" aria-hidden="true" />
        </button>
        <AccountButton
          className="px-3.5 py-2 rounded-full text-xs font-semibold text-white transition-opacity hover:opacity-90"
          style={BRAND}
        >
          Sign in
        </AccountButton>
      </div>
    </header>
  );
}

function HomeMain({ onNavigate, onSearch, notify }: Pick<HomeProps, "onNavigate" | "onSearch" | "notify">) {
  const [mode, setMode] = useState<ComposerMode>("question");
  const [value, setValue] = useState("");
  const [seed, setSeed] = useState("");
  const [focused, setFocused] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(2);

  // Placeholder rotation pauses while the user is typing, focused, or in seed mode.
  const cycling = mode === "question" && !focused && value.trim().length === 0;
  useEffect(() => {
    if (!cycling || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setCycleIndex((index) => (index + 1) % HOME_COMPOSER_PLACEHOLDERS.length);

    }, PLACEHOLDER_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [cycling]);

  const placeholder =
    mode === "seed" ? SEED_PLACEHOLDER : HOME_COMPOSER_PLACEHOLDERS[cycleIndex];

  const selectMode = (next: ComposerMode) => {
    setMode(next);
    setSeed("");
    if (next === "question") setCycleIndex(0);
  };

  const launch = () => {
    const q = seed ? `corpusid:${seed}` : value.trim().replace(/[\n\r\t]+/g, " ");
    if (!q) {
      notify(mode === "seed" ? "Enter a paper title or ID to search." : "Enter a research question to search.");
      return;
    }
    onSearch(q, mode === "seed" ? "paper" : "topic");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      launch();
    }
  };

  return (
    <main id="view-home" className="flex-1 flex flex-col justify-between home-hero-wash">
      <section className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-8 pt-16 pb-12">
        <h1 className="type-hero-display text-ink max-w-2xl">Discover research beyond the paper</h1>

        <p className="mt-3 text-sm text-sec max-w-xl">
          Start from a research question, select seed papers, or upload a .bib bibliography.
        </p>

        <div className="ok-composer rounded-3xl w-full max-w-3xl mt-7 px-4 py-3.5 text-left space-y-3">
          <textarea
            id="home-composer-input" maxLength={MAX_QUERY_LENGTH} rows={1}
            value={value}
            onChange={(event) => { setValue(event.target.value); setSeed(""); }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={mode === "seed" ? "Seed paper title or ID" : "Research question"}
            className="w-full bg-transparent text-sm text-ink placeholder:text-mut resize-none focus:outline-none leading-relaxed pt-0.5"
          />

          {mode === "seed" && <SeedPicker query={value.trim()} selected={seed} onSelect={setSeed} />}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("bib")}
                title="Upload .bib bibliography"
                className="w-8 h-8 rounded-full ok-recessed flex items-center justify-center text-ink hover:opacity-80 transition-opacity"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => selectMode("question")}
                aria-pressed={mode === "question"}
                className={mode === "question" ? NAV_ACTIVE : MODE_INACTIVE}
                style={mode === "question" ? ACTIVE_PILL : undefined}
              >
                Research Question
              </button>
              <button
                type="button"
                onClick={() => selectMode("seed")}
                aria-pressed={mode === "seed"}
                className={mode === "seed" ? NAV_ACTIVE : MODE_INACTIVE}
                style={mode === "seed" ? ACTIVE_PILL : undefined}
              >
                Seed Paper
              </button>
            </div>

            <button
              type="button"
              onClick={launch}
              title="Explore Literature"
              className="w-9 h-9 rounded-full text-white flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
              style={BRAND}
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <section id="home-features" className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 pb-14 space-y-5">
        <h2 className="type-h3 text-ink text-center">Everything you need for a complete literature review</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STRIP_CARDS.map((card) => (
            <button
              key={card.view}
              type="button"
              disabled={!canOpen(card.view)}
              onClick={() => onNavigate(card.view)}
              className={`ok-card ${canOpen(card.view) ? "ok-card-interactive" : ""} rounded-2xl p-4 text-left flex items-center justify-between gap-3 relative overflow-hidden`}
            >
              <span className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: card.bar }} />
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={card.chip}>
                  <card.icon className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="type-h5 text-lg text-ink leading-snug">{card.title}</span>
              </div>
              {canOpen(card.view) && <ArrowRight className="w-4 h-4 text-mut shrink-0" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </section>
      <p className="px-4 pb-6 text-center text-xs text-sec">Run by the OpenKnowledge Team</p>
    </main>
  );
}

function SeedPicker({ query, selected, onSelect }: {
  query: string;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [lookup, setLookup] = useState(EMPTY_STATE);
  useEffect(() => {
    const timer = window.setTimeout(() => setLookup({ ...EMPTY_STATE, q: query }), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const { result } = useSearch(lookup);
  const error = useShownError(result.status === "error" ? result.error : undefined);
  const pending = query !== lookup.q || result.status === "loading" || (result.status === "error" && !error);
  const papers = result.status === "success" ? result.response.data.slice(0, 8) : [];
  return (
    <div id="home-composer-seed-panel" className="pt-2 border-t ok-divider space-y-2" aria-busy={pending}>
      <div className="flex items-center justify-between text-xs">
        <span className="type-h6 text-mut">SELECT SEED PAPERS</span>
        <span className="font-mono-metric text-sec">{selected ? 1 : 0} selected</span>
      </div>
      {pending ? <div role="status" className="ok-recessed rounded-xl h-8 motion-safe:animate-pulse"><span className="sr-only">Searching…</span></div>
        : papers.length ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {papers.map(paper => (
            <label key={paper.id} className={`flex items-start gap-2 p-2 rounded-xl cursor-pointer text-[11px] ${selected === paper.id ? "ok-card font-semibold text-ink" : "text-sec hover:text-ink"}`}>
              <input type="checkbox" checked={selected === paper.id} onChange={e => onSelect(e.target.checked ? paper.id : "")} className="mt-0.5 accent-[#757baf]" />
              <span className="line-clamp-2">{paper.title || "Untitled paper"} ({paper.year ?? "Year unknown"})</span>
            </label>
          ))}
        </div> : <p role="status" className="text-xs text-sec">{error ? error.message :
          query ? "No matching papers." : "Enter a title or identifier to find a seed paper."}</p>}
    </div>
  );
}

const canOpen = (view: HomeView) => view !== "graph" || GRAPH_ENABLED;

interface StripCard {
  view: HomeView;
  bar: string;
  chip: CSSProperties;
  icon: LucideIcon;
  title: string;
}

const PRIMARY_CHIP: CSSProperties = { background: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" };
const SAGE_CHIP: CSSProperties = { background: "rgba(142,169,157,0.18)", color: "#567d6c" };
const OCHRE_CHIP: CSSProperties = { background: "var(--accent-secondary-soft)", color: "var(--accent-secondary-text)" };
const MAUVE_CHIP: CSSProperties = { background: "rgba(161,122,157,0.18)", color: "#835c7f" };
const STEEL_CHIP: CSSProperties = { background: "rgba(110,145,176,0.18)", color: "#4d7293" };
const ROSE_CHIP: CSSProperties = { background: "rgba(163,95,112,0.18)", color: "#8f4c5d" };

const STRIP_CARDS: readonly StripCard[] = [
  { view: "list", bar: "#757baf", chip: PRIMARY_CHIP, icon: ListFilter, title: "Ranked Lists & Match Score" },
  { view: "clusters", bar: "#8ea99d", chip: SAGE_CHIP, icon: Network, title: "Verified Communities" },
  { view: "graph", bar: "#aea96e", chip: OCHRE_CHIP, icon: GitFork, title: "Citation Graphs & Timeline" },
  { view: "library", bar: "#a17a9d", chip: MAUVE_CHIP, icon: Bookmark, title: "Library & Blind Spot Alerts" },
];

interface FeatureCard {
  bar: string;
  chip: CSSProperties;
  icon: LucideIcon;
  title: string;
  body: ReactNode;
  checkClass: string;
  bullets: readonly ReactNode[];
  action: string;
  actionColor: string;
  view: HomeView;
}

const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono-metric">{children}</span>;

const FEATURE_CARDS: readonly FeatureCard[] = [
  {
    bar: "#757baf",
    chip: PRIMARY_CHIP,
    icon: Compass,
    title: "Multi-Modal Query Composer",
    body: (
      <>
        Begin from a natural-language research question, select multiple seed papers, or import an existing{" "}
        <Mono>.bib</Mono> bibliography with automatic DOI matching and deduplication.
      </>
    ),
    checkClass: "w-3.5 h-3.5 text-[#757baf] shrink-0",
    bullets: ["Research question & seed-paper switching", "One-click BibTeX (.bib) parsing & map launch"],
    action: "Try Composer",
    actionColor: "var(--accent-primary-text)",
    view: "home",
  },
  {
    bar: "#8ea99d",
    chip: SAGE_CHIP,
    icon: SlidersHorizontal,
    title: "Ranked Lists & Anti-Popularity Sliders",
    body: "Inspect 4.0–5.0 relevance scores, control citation weight vs. semantic similarity in real time, and filter by paper archetypes, publication year, peer review, and open access.",
    checkClass: "w-3.5 h-3.5 text-[#8ea99d] shrink-0",
    bullets: [
      "Dynamic Citation Weight & Semantic Sim sliders",
      "8 paper archetypes + expandable sub-types",
      "Side-by-side Paper Inspector with one-click DOI copy",
    ],
    action: "Open Ranked List",
    actionColor: "#567d6c",
    view: "list",
  },
  {
    bar: "#a17a9d",
    chip: MAUVE_CHIP,
    icon: Network,
    title: "Verified Communities & Synthesis",
    body: "Explore thematic research clusters across Constellation, Grid, and Outline views with inter-community citation bridges and grounded synthesis claims.",
    checkClass: "w-3.5 h-3.5 text-[#a17a9d] shrink-0",
    bullets: [
      "Interactive zoom/pan constellation with bridge toggles",
      "Grounded key claims with inline paper citations",
      "Batch-save entire communities or open in Graph",
    ],
    action: "Explore Communities",
    actionColor: "#835c7f",
    view: "clusters",
  },
  {
    bar: "#aea96e",
    chip: OCHRE_CHIP,
    icon: GitFork,
    title: "Typed Citation Graphs & Timeline",
    body: (
      <>
        Inspect directed citation edges classified into 7 rhetorical intents (<Mono>uses</Mono>, <Mono>extends</Mono>,{" "}
        <Mono>differences</Mono>, <Mono>motivation</Mono>, and more) with exact citing sentence excerpts.
      </>
    ),
    checkClass: "w-3.5 h-3.5 text-[#aea96e] shrink-0",
    bullets: [
      "1–3 hop scoping, community hulls, and Timeline axis",
      "Edge inspector showing exact rhetorical citation context",
      "Inject external bridge or peripheral papers live",
    ],
    action: "Open Citation Graph",
    actionColor: "var(--accent-secondary-text)",
    view: "graph",
  },
  {
    bar: "#6e91b0",
    chip: STEEL_CHIP,
    icon: FolderKanban,
    title: "Personal Library, Folders & Notes",
    body: "Organize saved papers into custom color-coded folders, attach inline reading notes, filter your collection, and re-run saved discovery queries anytime.",
    checkClass: "w-3.5 h-3.5 text-[#6e91b0] shrink-0",
    bullets: ["Custom folders & instant paper reassignment", "Searchable reading notes & saved query bookmarks"],
    action: "Open My Library",
    actionColor: "#4d7293",
    view: "library",
  },
  {
    bar: "#a35f70",
    chip: ROSE_CHIP,
    icon: ShieldAlert,
    title: "Refutation, Replication & Data Alerts",
    body: "Surface rare refuting citations, track cross-disciplinary replication audits, and spot unindexed preprints with limited Semantic Scholar metadata.",
    checkClass: "w-3.5 h-3.5 text-[#a35f70] shrink-0",
    bullets: [
      <>
        Dedicated <Mono>differences</Mono> intent &amp; <Mono>replication</Mono> filters
      </>,
      <>
        Transparent <Mono>! Limited S2 data</Mono> badges on preprints
      </>,
    ],
    action: "Inspect Refutations",
    actionColor: "#8f4c5d",
    view: "list",
  },
];

function FeaturesMain({ onNavigate }: Pick<HomeProps, "onNavigate">) {
  return (
    <main id="view-features" className="flex-1 home-hero-wash">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-12 pb-16 space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="type-badge px-3 py-1 rounded-full inline-flex items-center gap-1.5" style={PRIMARY_CHIP}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PLATFORM CAPABILITIES</span>
          </span>
          <h1 className="type-hero-display text-ink">Every tool for transparent literature discovery</h1>
          <p className="text-sm text-sec leading-relaxed">
            From multi-modal starting points and anti-popularity ranking to rhetorical citation intent graphs, community
            synthesis, and personal research libraries.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURE_CARDS.map((card) => (
            <div
              key={card.title}
              className="ok-card ok-card-interactive rounded-2xl p-6 flex flex-col justify-between gap-5 relative overflow-hidden"
            >
              <span className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: card.bar }} />
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={card.chip}>
                  <card.icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="type-h4 text-ink">{card.title}</h3>
                <p className="text-xs text-sec leading-relaxed">{card.body}</p>
                <ul className="space-y-1.5 text-xs text-sec pt-1">
                  {card.bullets.map((bullet, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <Check className={card.checkClass} aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                hidden={!canOpen(card.view)}
                onClick={() => onNavigate(card.view)}
                className="text-xs font-semibold inline-flex items-center gap-1.5 hover:underline"
                style={{ color: card.actionColor }}
              >
                <span>{card.action}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="ok-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <h2 className="type-h3 text-ink">Ready to map your literature review?</h2>
            <p className="text-xs text-sec">
              Start with a research question, seed paper, or BibTeX file — 100% free for researchers.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("home")}
              className="px-5 py-2.5 rounded-full text-xs font-semibold text-white hover:opacity-90 transition-opacity"
              style={BRAND}
            >
              Start Exploring
            </button>
            <AccountButton
              screen="sign-up"
              className="px-5 py-2.5 rounded-full ok-recessed text-xs font-semibold text-ink hover:opacity-85 transition-opacity"
            >
              Create Free Account
            </AccountButton>
          </div>
        </div>
      </div>
    </main>
  );
}
