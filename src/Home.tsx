import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  Compass,
  FolderKanban,
  GitFork,
  Globe,
  Layers,
  ListFilter,
  Menu,
  Moon,
  Network,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";

import { BrandMark } from "./components/BrandMark";
import { ContactMain } from "./components/ContactPage";
import { FeaturePreview, type FeaturePreviewId } from "./components/FeaturePreviews";
import {
  FaqSection,
  FeaturesFooter,
  SupportedByStrip,
  TrustBlock,
  WorkflowStrip,
} from "./components/FeaturesSections";
import { useDismiss } from "./components/overlay";
import { EMPTY_STATE, MAX_QUERY_LENGTH } from "./search/params";
import { useSearch } from "./search/useSearch";
import { COMMUNITIES_ENABLED, GRAPH_ENABLED, LIBRARY_URL } from "./features";
import { useShownError } from "./search/useShownError";
import { AccountButton, REQUEST_ACCOUNT_URL, useAccount } from "./user/Session";
import { useMedia } from "./useMedia";

export { BrandMark };

export type HomeView = "home" | "features" | "contact" | "library" | "clusters" | "graph" | "list" | "bib";
export type SearchFlow = "paper" | "topic";

export interface HomeProps {
  page: "home" | "features" | "contact";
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

const NAV_ACTIVE = "px-3.5 py-1.5 rounded-full text-sm font-semibold transition-colors";
const NAV_INACTIVE = "px-3.5 py-1.5 rounded-full text-sm font-medium text-sec hover:text-ink transition-colors";

const MODE_ACTIVE =
  "px-4 py-2 rounded-full text-sm font-semibold transition-colors";
const MODE_INACTIVE =
  "px-4 py-2 rounded-full text-sm font-semibold bg-[var(--bg-pill)] text-ink hover:bg-[var(--bg-pill-hover)] transition-colors";

export function Home({ page, dark, toggleTheme, onNavigate, onSearch, notify }: HomeProps) {
  return (
    <>
      <HomeHeader page={page} dark={dark} toggleTheme={toggleTheme} onNavigate={onNavigate} />
      {page === "features" ? (
        <FeaturesMain onNavigate={onNavigate} />
      ) : page === "contact" ? (
        <ContactMain onNavigate={onNavigate} />
      ) : (
        <HomeMain onNavigate={onNavigate} onSearch={onSearch} notify={notify} />
      )}
      <FeaturesFooter onNavigate={onNavigate} />
    </>
  );
}

function HomeHeader({
  page,
  dark,
  toggleTheme,
  onNavigate,
}: Pick<HomeProps, "page" | "dark" | "toggleTheme" | "onNavigate">) {
  const ThemeIcon = dark ? Sun : Moon;
  const { csrf } = useAccount();
  const isHome = page === "home";
  const isPlatform = page === "features";
  const isDesktop = useMedia("(min-width: 48rem)");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (isDesktop && menuOpen) setMenuOpen(false);
  }, [isDesktop, menuOpen]);

  useEffect(() => {
    const element = menuDialog.current;
    if (!element) return;
    if (menuOpen) {
      if (!element.open) element.showModal();
    } else if (element.open) {
      element.close();
    }
  }, [menuOpen]);

  const dismissMenu = useDismiss(() => setMenuOpen(false));

  const go = (view: HomeView) => {
    setMenuOpen(false);
    if (view === "home" && isHome) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    onNavigate(view);
  };

  return (
    <>
      <header id="home-header" className="home-frosted-nav sticky top-0 z-40 px-4 sm:px-8 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            className="md:hidden w-9 h-9 rounded-full ok-recessed flex items-center justify-center text-sec hover:text-ink transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => (isHome ? window.scrollTo({ top: 0, behavior: "auto" }) : onNavigate("home"))}
            className="flex items-center gap-2.5 focus:outline-none"
          >
            <BrandMark />
            <span className="max-sm:sr-only font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
          </button>
        </div>

        <nav className="max-md:hidden flex items-center justify-center gap-2" aria-label="Main">
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className={isHome ? NAV_ACTIVE : NAV_INACTIVE}
            style={isHome ? ACTIVE_PILL : undefined}
            aria-current={isHome ? "page" : undefined}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate("features")}
            className={isPlatform ? NAV_ACTIVE : NAV_INACTIVE}
            style={isPlatform ? ACTIVE_PILL : undefined}
            aria-current={isPlatform ? "page" : undefined}
          >
            Platform
          </button>
          {csrf && (
            <a
              href={LIBRARY_URL}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onNavigate("library");
              }}
              className={NAV_INACTIVE}
            >
              Library
            </a>
          )}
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

      <dialog
        id="mobile-nav-drawer"
        ref={menuDialog}
        aria-label="Mobile navigation"
        onClose={() => setMenuOpen(false)}
        {...dismissMenu}
        className="ok-float fixed inset-y-0 left-0 m-0 h-full max-h-none w-72 max-w-[82vw] rounded-r-3xl p-0 backdrop:bg-black/35 backdrop:backdrop-blur-[2px]"
      >
        <div className="h-full flex flex-col gap-6 p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b ok-divider">
            <button
              type="button"
              onClick={() => go("home")}
              className="flex items-center gap-2.5 focus:outline-none"
            >
              <BrandMark />
              <span className="font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="w-9 h-9 rounded-full ok-recessed flex items-center justify-center text-sec hover:text-ink transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex flex-col gap-1.5" aria-label="Mobile">
            <button
              type="button"
              onClick={() => go("home")}
              className={`w-full text-left px-4 py-3 rounded-2xl text-base transition-colors ${
                isHome ? "font-semibold" : "font-medium text-ink hover:bg-[var(--bg-hover)]"
              }`}
              style={isHome ? ACTIVE_PILL : undefined}
              aria-current={isHome ? "page" : undefined}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => go("features")}
              className={`w-full text-left px-4 py-3 rounded-2xl text-base transition-colors ${
                isPlatform ? "font-semibold" : "font-medium text-ink hover:bg-[var(--bg-hover)]"
              }`}
              style={isPlatform ? ACTIVE_PILL : undefined}
              aria-current={isPlatform ? "page" : undefined}
            >
              Platform
            </button>
            {csrf && (
              <a
                href={LIBRARY_URL}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  go("library");
                }}
                className="w-full text-left px-4 py-3 rounded-2xl text-base font-medium text-ink hover:bg-[var(--bg-hover)] transition-colors"
              >
                Library
              </a>
            )}
          </nav>
        </div>
      </dialog>
    </>
  );
}

interface SelectedSeed {
  id: string;
  title: string;
}

function HomeMain({ onNavigate, onSearch, notify }: Pick<HomeProps, "onNavigate" | "onSearch" | "notify">) {
  const [mode, setMode] = useState<ComposerMode>("question");
  const [value, setValue] = useState("");
  const [seed, setSeed] = useState<SelectedSeed | null>(null);
  const [focused, setFocused] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(2);
  const inputRef = useRef<HTMLInputElement>(null);
  const seedAreaRef = useRef<HTMLDivElement>(null);
  const suppressOpenOnFocusRef = useRef(false);

  // Close the seed paper dropdown on outside press or Escape from anywhere (including checkboxes).
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (seedAreaRef.current && !seedAreaRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onDocKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const active = document.activeElement;
      const insideSeedArea = Boolean(active && seedAreaRef.current?.contains(active));
      setDropdownOpen(false);
      if (insideSeedArea && active !== inputRef.current) {
        event.preventDefault();
        suppressOpenOnFocusRef.current = true;
        inputRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onDocKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onDocKeyDown);
    };
  }, [dropdownOpen]);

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
    setSeed(null);
    setDropdownOpen(next === "seed" && value.trim().length > 0);
    if (next === "question") setCycleIndex(0);
    inputRef.current?.focus();
  };

  const launch = () => {
    const q = seed ? `corpusid:${seed.id}` : value.trim().replace(/[\n\r\t]+/g, " ");
    if (!q) {
      notify(mode === "seed" ? "Enter a paper title or ID to search." : "Enter a research question to search.");
      return;
    }
    setDropdownOpen(false);
    onSearch(q, mode === "seed" ? "paper" : "topic");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setDropdownOpen(false);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      launch();
    }
  };

  const hasSeedQuery = mode === "seed" && value.trim().length > 0;
  const showSeedDropdown = hasSeedQuery && dropdownOpen;

  return (
    <main id="view-home" className="flex-1">
      {/* Fills the window below the 4rem header, so what follows only shows after scrolling. */}
      <div className="min-h-[calc(100svh-4rem)] flex flex-col justify-between home-hero-wash">
        <section className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-8 pt-16 pb-12">
          <h1 className="type-hero-display text-ink max-w-2xl">Discover research beyond the paper</h1>

          <p className="mt-3 text-base text-sec max-w-2xl">
            Start from a research question, select seed papers, or upload a .bib bibliography.
          </p>

          <div className="w-full max-w-3xl mt-7">
            <div
              ref={seedAreaRef}
              className="relative"
              onBlur={(event) => {
                const next = event.relatedTarget as Node | null;
                if (dropdownOpen && next && !event.currentTarget.contains(next)) {
                  setDropdownOpen(false);
                }
              }}
            >
              <div className="ok-composer rounded-full w-full px-2.5 py-2 flex items-center gap-2.5 text-left">
                <button
                  type="button"
                  onClick={() => onNavigate("bib")}
                  title="Upload .bib bibliography"
                  className="w-9 h-9 rounded-full ok-recessed flex items-center justify-center text-ink hover:opacity-80 transition-opacity shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>

                <input
                  ref={inputRef}
                  id="home-composer-input"
                  type="text"
                  maxLength={MAX_QUERY_LENGTH}
                  value={value}
                  onChange={(event) => {
                    const nextVal = event.target.value;
                    setValue(nextVal);
                    setSeed(null);
                    if (mode === "seed") setDropdownOpen(nextVal.trim().length > 0);
                  }}
                  onClick={() => {
                    if (mode === "seed" && value.trim().length > 0) setDropdownOpen(true);
                  }}
                  onFocus={() => {
                    setFocused(true);
                    if (suppressOpenOnFocusRef.current) {
                      suppressOpenOnFocusRef.current = false;
                      return;
                    }
                    if (mode === "seed" && value.trim().length > 0) setDropdownOpen(true);
                  }}
                  onBlur={() => setFocused(false)}
                  onKeyDown={onKeyDown}
                  placeholder={placeholder}
                  aria-label={mode === "seed" ? "Seed paper title or ID" : "Research question"}
                  className="w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-mut focus:outline-none focus-visible:!outline-none leading-relaxed"
                />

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

              {hasSeedQuery && (
                <SeedPicker
                  query={value.trim()}
                  selected={seed?.id ?? ""}
                  open={showSeedDropdown}
                  onSelect={setSeed}
                  onSubmit={launch}
                />
              )}
            </div>

            {mode === "seed" && seed && (
              <div className="mt-3 flex justify-center">
                <span
                  className="inline-flex items-center gap-2 max-w-full px-3 py-1 rounded-full text-xs font-medium"
                  style={ACTIVE_PILL}
                >
                  <span className="truncate">Seed: {seed.title}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSeed(null);
                      suppressOpenOnFocusRef.current = true;
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear selected seed paper"
                    className="rounded-full p-0.5 hover:opacity-75 transition-opacity shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => selectMode("question")}
                aria-pressed={mode === "question"}
                className={mode === "question" ? MODE_ACTIVE : MODE_INACTIVE}
                style={mode === "question" ? ACTIVE_PILL : undefined}
              >
                Research Question
              </button>
              <button
                type="button"
                onClick={() => selectMode("seed")}
                aria-pressed={mode === "seed"}
                className={mode === "seed" ? MODE_ACTIVE : MODE_INACTIVE}
                style={mode === "seed" ? ACTIVE_PILL : undefined}
              >
                Seed Paper
              </button>
            </div>
          </div>
        </section>

        <section id="home-features" className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 pb-14 space-y-8">
          <div className="flex flex-col items-center gap-3.5 text-center">
            <h2 className="type-h3 text-[22px] text-ink">Everything you need for a complete literature review</h2>
            <button
              type="button"
              onClick={() => onNavigate("features")}
              className="text-base font-semibold inline-flex items-center gap-1.5 hover:underline"
              style={{ color: "var(--accent-primary-text)" }}
            >
              <span>View features</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STRIP_CARDS.map((card) => (
              <div
                key={card.title}
                className="ok-card rounded-2xl p-4 text-left flex items-center gap-3 relative overflow-hidden"
              >
                <span className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: card.bar }} />
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={card.chip}>
                  <card.icon className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="type-h5 text-lg text-ink leading-snug">{card.title}</span>
              </div>
            ))}
          </div>
        </section>
        <p className="px-4 pb-6 text-center text-xs text-sec">Run by the OpenKnowledge Team</p>
      </div>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6">
        <SupportedByStrip />
      </div>
    </main>
  );
}

function SeedPicker({ query, selected, open, onSelect, onSubmit }: {
  query: string;
  selected: string;
  open: boolean;
  onSelect: (seed: SelectedSeed | null) => void;
  onSubmit: () => void;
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
    <div
      id="home-composer-seed-panel"
      hidden={!open}
      className="absolute left-0 right-0 top-full mt-2 z-30 ok-float rounded-2xl p-3 text-left space-y-2"
      aria-busy={pending}
    >
      <div className="flex items-center justify-between px-1 text-xs">
        <span className="type-h6 text-mut">SELECT A SEED PAPER</span>
        <span className="font-mono-metric text-sec">{selected ? 1 : 0} selected</span>
      </div>
      {pending ? (
        <div role="status" className="ok-recessed rounded-xl h-9 motion-safe:animate-pulse">
          <span className="sr-only">Searching…</span>
        </div>
      ) : papers.length ? (
        <div className="flex flex-col gap-1 max-h-60 overflow-y-auto pr-0.5">
          {papers.map((paper) => {
            const checked = selected === paper.id;
            const title = paper.title || "Untitled paper";
            return (
              <label
                key={paper.id}
                className={`flex items-start justify-between gap-3 px-2.5 py-2 rounded-xl cursor-pointer text-xs transition-colors ${
                  checked
                    ? "bg-[var(--accent-primary-soft)] font-semibold text-ink"
                    : "text-sec hover:bg-[var(--bg-hover)] hover:text-ink"
                }`}
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onSelect(e.target.checked ? { id: paper.id, title } : null)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        onSubmit();
                      }
                    }}
                    className="mt-0.5 accent-[#757baf] shrink-0"
                  />
                  <span className="line-clamp-2 leading-snug">{title}</span>
                </span>
                <span className="font-mono-metric text-[11px] text-mut shrink-0">
                  {paper.year ?? "—"}
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <p role="status" className="px-1 py-1 text-xs text-sec">
          {error ? error.message : "No matching papers."}
        </p>
      )}
    </div>
  );
}

const canOpen = (view: HomeView) => view === "graph" ? GRAPH_ENABLED : view !== "clusters" || COMMUNITIES_ENABLED;

interface StripCard {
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
  { bar: "#757baf", chip: PRIMARY_CHIP, icon: ListFilter, title: "Ranked Lists & Score" },
  { bar: "#8ea99d", chip: SAGE_CHIP, icon: Network, title: "Verified Communities" },
  { bar: "#aea96e", chip: OCHRE_CHIP, icon: GitFork, title: "Citation Graphs" },
  { bar: "#a17a9d", chip: MAUVE_CHIP, icon: Bookmark, title: "Saved Library" },
];

interface FeatureCard {
  preview: FeaturePreviewId;
  bar: string;
  chip: CSSProperties;
  icon: LucideIcon;
  title: string;
  body: ReactNode;
  checkClass: string;
  bullets: readonly ReactNode[];
  action: string;
  view: HomeView;
}

const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono-metric">{children}</span>;

const FEATURE_CARDS: readonly FeatureCard[] = [
  {
    preview: "composer",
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
    checkClass: "w-4 h-4 text-[#757baf] shrink-0",
    bullets: ["Research question & seed-paper switching", "One-click BibTeX (.bib) parsing & map launch"],
    action: "Try Composer",
    view: "home",
  },
  {
    preview: "ranking",
    bar: "#8ea99d",
    chip: SAGE_CHIP,
    icon: SlidersHorizontal,
    title: "Ranked Lists & Anti-Popularity Sliders",
    body: "Inspect 1.0–5.0 relevance scores, control citation weight vs. semantic similarity in real time, and filter by paper archetypes, publication year, peer review, and open access.",
    checkClass: "w-4 h-4 text-[#8ea99d] shrink-0",
    bullets: [
      "Dynamic Citation Weight & Semantic Sim sliders",
      "8 paper archetypes + expandable sub-types",
      "Side-by-side Paper Inspector with one-click DOI copy",
    ],
    action: "Open Ranked List",
    view: "list",
  },
  {
    preview: "communities",
    bar: "#a17a9d",
    chip: MAUVE_CHIP,
    icon: Network,
    title: "Verified Communities & Synthesis",
    body: "Explore thematic research clusters across Constellation, Grid, and Outline views with inter-community citation bridges and grounded synthesis claims.",
    checkClass: "w-4 h-4 text-[#a17a9d] shrink-0",
    bullets: [
      "Interactive zoom/pan constellation with bridge toggles",
      "Grounded key claims with inline paper citations",
      "Batch-save entire communities or open in Graph",
    ],
    action: "Explore Communities",
    view: "clusters",
  },
  {
    preview: "graph",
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
    checkClass: "w-4 h-4 text-[#aea96e] shrink-0",
    bullets: [
      "1–3 hop scoping, community hulls, and Timeline axis",
      "Edge inspector showing exact rhetorical citation context",
      "Inject external bridge or peripheral papers live",
    ],
    action: "Open Citation Graph",
    view: "graph",
  },
  {
    preview: "library",
    bar: "#6e91b0",
    chip: STEEL_CHIP,
    icon: FolderKanban,
    title: "Personal Library, Folders & Notes",
    body: "Organize saved papers into custom color-coded folders, attach inline reading notes, filter your collection, and re-run saved discovery queries anytime.",
    checkClass: "w-4 h-4 text-[#6e91b0] shrink-0",
    bullets: ["Custom folders & instant paper reassignment", "Searchable reading notes & saved query bookmarks"],
    action: "Open My Library",
    view: "library",
  },
  {
    preview: "alerts",
    bar: "#a35f70",
    chip: ROSE_CHIP,
    icon: ShieldAlert,
    title: "Refutation, Replication & Data Alerts",
    body: "Surface rare refuting citations, track cross-disciplinary replication audits, and spot unindexed preprints with limited Semantic Scholar metadata.",
    checkClass: "w-4 h-4 text-[#a35f70] shrink-0",
    bullets: [
      <>
        Dedicated <Mono>differences</Mono> intent &amp; <Mono>replication</Mono> filters
      </>,
      <>
        Transparent <Mono>! Limited S2 data</Mono> badges on preprints
      </>,
    ],
    action: "Inspect Refutations",
    view: "list",
  },
];

interface ScaleStat {
  chip: CSSProperties;
  icon: LucideIcon;
  value: string;
  title: string;
  subtitle: string;
}

const STAT_ROSE_CHIP: CSSProperties = { background: "rgba(163, 95, 112, 0.16)", color: "#a35f70" };

// Placeholder metrics grounded in OpenKnowledge's corpus and capabilities — replace with final figures later.
const SCALE_STATS: readonly ScaleStat[] = [
  {
    chip: PRIMARY_CHIP,
    icon: BookOpen,
    value: "200M+",
    title: "Indexed Papers",
    subtitle: "via Semantic Scholar & OpenAlex",
  },
  {
    chip: SAGE_CHIP,
    icon: GitFork,
    value: "2B+",
    title: "Citation links",
    subtitle: "mapped across research fields",
  },
  {
    chip: OCHRE_CHIP,
    icon: Layers,
    value: "7",
    title: "Citation intents",
    subtitle: "& 8 paper archetypes",
  },
  {
    chip: STAT_ROSE_CHIP,
    icon: Globe,
    value: "100%",
    title: "Open source",
    subtitle: "& free for researchers",
  },
];

function HeroCtaActions({
  onNavigate,
  className = "my-12 sm:my-14",
}: {
  onNavigate: (view: HomeView) => void;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-3.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="px-6 py-3 rounded-full text-sm font-semibold text-white inline-flex items-center gap-2 hover:opacity-90 transition-opacity shadow-sm"
          style={BRAND}
        >
          <span>Start your literature review</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("bib")}
          className="ok-card ok-card-interactive !px-6 !py-3 rounded-full text-sm font-semibold text-ink inline-flex items-center gap-2"
        >
          <Upload className="w-4 h-4 text-[#757baf]" aria-hidden="true" />
          <span>Import a .bib file</span>
        </button>
      </div>
      <p className="text-sm text-sec flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#8ea99d] shrink-0" aria-hidden="true" />
          <span>Free — no sign-up required to search</span>
        </span>
        <span aria-hidden="true" className="text-mut">·</span>
        <span>
          <a
            href={REQUEST_ACCOUNT_URL}
            className="font-semibold hover:underline transition-colors"
            style={{ color: "var(--accent-primary-text)" }}
          >
            Request an account
          </a>{" "}
          to save to library (by invitation)
        </span>
      </p>
    </div>
  );
}

function FeaturesMain({ onNavigate }: Pick<HomeProps, "onNavigate">) {
  const { csrf } = useAccount();
  return (
    <main id="view-features" className="flex-1 home-hero-wash">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-12">
        <div className="text-center max-w-5xl mx-auto space-y-3">
          <span className="type-badge px-3 py-1 rounded-full inline-flex items-center gap-1.5" style={PRIMARY_CHIP}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PLATFORM CAPABILITIES</span>
          </span>
          <h1 className="type-hero-display text-ink">Built for transparent literature discovery</h1>
          <p className="text-base text-sec leading-relaxed max-w-4xl mx-auto">
            Unbiased ranking, typed citation graphs, and verified communities—grounded in open science
          </p>
        </div>

        <HeroCtaActions onNavigate={onNavigate} />

        <section
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          aria-label="OpenKnowledge key metrics"
        >
          {SCALE_STATS.map((stat) => (
            <div
              key={stat.title}
              className="ok-card rounded-2xl p-5 flex flex-col justify-between gap-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono-metric text-3xl font-bold text-ink">{stat.value}</div>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={stat.chip}>
                  <stat.icon className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="font-display text-lg font-semibold text-ink leading-snug">{stat.title}</div>
                <p className="text-base text-sec leading-relaxed">{stat.subtitle}</p>
              </div>
            </div>
          ))}
        </section>

        <WorkflowStrip />

        <HeroCtaActions onNavigate={onNavigate} />

        <section aria-labelledby="core-features-heading" className="space-y-6">
          <div className="text-center space-y-3">
            <span
              className="px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 font-mono-metric text-[11px] font-semibold tracking-wider uppercase"
              style={PRIMARY_CHIP}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CORE FEATURES</span>
            </span>
            <h2
              id="core-features-heading"
              className="font-display font-bold text-2xl sm:text-[30px] text-ink tracking-[-0.02em]"
            >
              Explore every capability in detail
            </h2>
          </div>

          <div className="space-y-24 sm:space-y-28">
            {FEATURE_CARDS.map((card, index) => {
              const imageLeft = index % 2 === 0;
              return (
                <section
                  key={card.title}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center"
                >
                  <div className={`lg:col-span-7 ${imageLeft ? "lg:order-1" : "lg:order-2"}`}>
                    <FeaturePreview id={card.preview} bar={card.bar} />
                  </div>

                  <div className={`lg:col-span-5 space-y-4 ${imageLeft ? "lg:order-2" : "lg:order-1"}`}>
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={card.chip}>
                      <card.icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3 className="type-h2 text-ink">{card.title}</h3>
                    <p className="text-base text-sec leading-relaxed">{card.body}</p>
                    <ul className="space-y-2.5 text-base text-sec pt-1">
                      {card.bullets.map((bullet, bulletIndex) => (
                        <li key={bulletIndex} className="flex items-center gap-2.5">
                          <Check className={card.checkClass} aria-hidden="true" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-2">
                      <button
                        type="button"
                        hidden={!canOpen(card.view) || (card.view === "library" && !csrf)}
                        onClick={() => onNavigate(card.view)}
                        className="text-base font-semibold inline-flex items-center gap-1.5 hover:underline"
                        style={{ color: "var(--accent-primary-text)" }}
                      >
                        <span>{card.action}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </section>

        <TrustBlock />

        <FaqSection />

        <section aria-labelledby="cta-ready-heading" className="mt-24 sm:mt-28 mb-12 sm:mb-14 text-center space-y-6">
          <h2 id="cta-ready-heading" className="type-h2 text-ink">
            Ready to map your literature review?
          </h2>
          <HeroCtaActions onNavigate={onNavigate} className="" />
        </section>

        <SupportedByStrip />
      </div>
    </main>
  );
}
