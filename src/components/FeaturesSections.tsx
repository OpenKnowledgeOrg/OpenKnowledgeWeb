import {
  ChevronDown,
  Compass,
  FolderKanban,
  GitFork,
  Network,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface TimelineStep {
  label: string;
  descSide: "left" | "right";
  accent: string;
  accentSoft: string;
  accentText: string;
  icon: LucideIcon;
  title: string;
  body: ReactNode;
}

const TIMELINE_STEPS: readonly TimelineStep[] = [
  {
    label: "Step 01",
    descSide: "right",
    accent: "#757baf",
    accentSoft: "rgba(117, 123, 175, 0.18)",
    accentText: "var(--accent-primary-text)",
    icon: Compass,
    title: "Start anywhere",
    body: (
      <>
        Ask a question, pick seed papers, or drop in a <span className="font-mono-metric text-ink">.bib</span>.
      </>
    ),
  },
  {
    label: "Step 02",
    descSide: "left",
    accent: "#8ea99d",
    accentSoft: "rgba(142, 169, 157, 0.22)",
    accentText: "#567d6c",
    icon: SlidersHorizontal,
    title: "Cut through bias",
    body: "Adjust citation weight vs. semantic similarity and filter by archetype, year, or open access.",
  },
  {
    label: "Step 03",
    descSide: "right",
    accent: "#a17a9d",
    accentSoft: "rgba(161, 122, 157, 0.22)",
    accentText: "#835c7f",
    icon: Network,
    title: "Map communities",
    body: "Explore verified thematic clusters, inter-community bridges, and grounded synthesis claims.",
  },
  {
    label: "Step 04",
    descSide: "left",
    accent: "#aea96e",
    accentSoft: "rgba(174, 169, 110, 0.24)",
    accentText: "var(--accent-secondary-text)",
    icon: GitFork,
    title: "Trace citation intent",
    body: "Inspect directed citation graphs, read verbatim citing excerpts, and spot refutations or replications.",
  },
  {
    label: "Step 05",
    descSide: "right",
    accent: "#6e91b0",
    accentSoft: "rgba(110, 145, 176, 0.22)",
    accentText: "#527594",
    icon: FolderKanban,
    title: "Organize & revisit",
    body: "Save papers into color-coded folders, attach reading notes, and re-run saved queries anytime.",
  },
  {
    label: "Step 06",
    descSide: "left",
    accent: "#a35f70",
    accentSoft: "rgba(163, 95, 112, 0.22)",
    accentText: "#a35f70",
    icon: Sparkles,
    title: "Fill the gaps",
    body: "Inject missing bridge papers live into your graph and surface unindexed preprints early.",
  },
];

export function WorkflowStrip() {
  const timelineRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timeline = timelineRef.current;
    const track = trackRef.current;
    const progressBar = progressRef.current;
    if (!timeline || !track || !progressBar) return;

    const items = timeline.querySelectorAll<HTMLElement>(".ok-timeline-item");
    let observer: IntersectionObserver | null = null;

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
            }
          });
        },
        { threshold: 0.18, rootMargin: "0px 0px -60px 0px" },
      );
      items.forEach((item) => observer!.observe(item));
    } else {
      items.forEach((item) => item.classList.add("is-visible"));
    }

    let rafId = 0;

    function syncTrackBounds() {
      const markers = timeline!.querySelectorAll<HTMLElement>(".ok-timeline-marker-wrap");
      const first = markers[0];
      const last = markers[markers.length - 1];
      if (!first || !last || markers.length < 2) return;
      const tRect = timeline!.getBoundingClientRect();
      const firstRect = first.getBoundingClientRect();
      const lastRect = last.getBoundingClientRect();
      const startY = firstRect.top + firstRect.height / 2 - tRect.top;
      const endY = lastRect.top + lastRect.height / 2 - tRect.top;
      track!.style.top = `${startY}px`;
      track!.style.bottom = "auto";
      track!.style.height = `${Math.max(1, endY - startY)}px`;
    }

    function updateProgress() {
      rafId = 0;
      syncTrackBounds();

      const trackRect = track!.getBoundingClientRect();
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const remainingScroll = Math.max(0, maxScroll - window.scrollY);
      const baseTriggerY = window.innerHeight * 0.62;
      const endZone = window.innerHeight * 0.35;
      const endBoost =
        remainingScroll < endZone
          ? (1 - remainingScroll / Math.max(1, endZone)) * (window.innerHeight - baseTriggerY)
          : 0;
      const triggerY = baseTriggerY + endBoost;

      const trackHeight = Math.max(1, trackRect.height);
      const filledPx = Math.min(trackHeight, Math.max(0, triggerY - trackRect.top));
      const pct = (filledPx / trackHeight) * 100;

      progressBar!.style.height = `${pct.toFixed(2)}%`;

      items.forEach((item) => {
        const marker = item.querySelector<HTMLElement>(".ok-timeline-marker-wrap");
        if (!marker) return;
        const mRect = marker.getBoundingClientRect();
        const markerCenterY = mRect.top + mRect.height / 2;
        item.classList.toggle("is-active", markerCenterY <= triggerY);
      });
    }

    function scheduleUpdate() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    }

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    updateProgress();

    return () => {
      observer?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  return (
    <section aria-labelledby="workflow-timeline-heading" className="mt-20 sm:mt-24 max-w-5xl mx-auto space-y-12">
      <div className="text-center max-w-4xl mx-auto space-y-2.5">
        <span
          className="text-[11px] font-semibold tracking-wider uppercase px-3 py-1 rounded-full inline-block"
          style={{ background: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" }}
        >
          END-TO-END WORKFLOW
        </span>
        <h2
          id="workflow-timeline-heading"
          className="font-display font-bold text-2xl sm:text-[30px] text-ink tracking-[-0.02em]"
        >
          How OpenKnowledge works
        </h2>
        <p className="text-base text-sec">
          Scroll down to watch the progress spine draw and activate each stage of the literature review workflow.
        </p>
      </div>

      <div id="features-timeline" ref={timelineRef} className="relative py-8">
        <div id="features-timeline-track" ref={trackRef} className="ok-timeline-track" aria-hidden="true">
          <div id="features-timeline-progress" ref={progressRef} className="ok-timeline-progress" />
        </div>

        <div className="space-y-20 md:space-y-24">
          {TIMELINE_STEPS.map((step) => {
            const descRight = step.descSide === "right";
            const Icon = step.icon;
            const stepVars = {
              "--step-accent": step.accent,
              "--step-accent-soft": step.accentSoft,
              "--step-accent-text": step.accentText,
            } as CSSProperties;

            return (
              <div
                key={step.label}
                className="ok-timeline-item relative grid grid-cols-1 md:grid-cols-2 items-center gap-y-3 md:gap-x-20 pl-14 md:pl-0"
                data-desc-side={step.descSide}
                style={stepVars}
              >
                <div className="ok-timeline-marker-wrap">
                  <div className="ok-timeline-marker w-11 h-11 rounded-full flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>

                <div className={`${descRight ? "md:order-1 md:justify-end" : "md:order-2"} flex items-center justify-start`}>
                  <span className="ok-timeline-pill ok-recessed rounded-full px-4 py-1.5 font-mono-metric text-xs font-semibold text-sec inline-flex items-center gap-2">
                    <span>{step.label}</span>
                  </span>
                </div>

                <div
                  className={`${
                    descRight ? "md:order-2 text-left" : "md:order-1 text-left md:text-right flex flex-col md:items-end"
                  } ok-timeline-content space-y-1.5`}
                >
                  <h3 className="font-display font-semibold text-xl sm:text-2xl text-ink">{step.title}</h3>
                  <p className="text-base text-sec leading-relaxed max-w-md">{step.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function TrustBlock() {
  return (
    <section aria-labelledby="transparency-heading" className="mt-24 sm:mt-28 space-y-6">
      <div className="text-center space-y-3">
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-metric font-semibold uppercase tracking-wider"
          style={{ background: "var(--sage-soft)", color: "var(--sage-text)" }}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Data Transparency</span>
        </div>
        <h2
          id="transparency-heading"
          className="font-display font-bold text-2xl sm:text-[30px] text-ink tracking-[-0.02em]"
        >
          Grounded in open science, built for transparency
        </h2>
      </div>

      <div className="ok-card rounded-3xl p-6 sm:p-8 lg:p-9 relative overflow-hidden">
        <span
          className="absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full"
          style={{ backgroundColor: "#8ea99d" }}
          aria-hidden="true"
        />

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-center pl-2">
          <div className="md:col-span-7">
            <p className="text-lg text-sec leading-[1.72]">
              Every paper, score, and citation traces to open indexes—not black-box AI. We unify 241M DOI-anchored
              papers from OpenAlex and Semantic Scholar with 1.0–5.0 scores tuned live by your Citation Weight slider.
              You always read original abstracts and verbatim excerpts.
            </p>
          </div>

          <div className="md:col-span-5 flex items-center justify-center md:justify-end">
            <svg
              viewBox="0 0 440 165"
              className="w-full max-w-[320px] sm:max-w-[360px] md:max-w-none h-auto select-none"
              role="img"
              aria-hidden="true"
            >
              <line x1="44" y1="46" x2="210" y2="34" stroke="#757baf" strokeWidth="1.75" strokeOpacity="0.45" strokeDasharray="5 4" />
              <line x1="44" y1="46" x2="152" y2="128" stroke="#aea96e" strokeWidth="1.75" strokeOpacity="0.55" />
              <line x1="152" y1="128" x2="210" y2="34" stroke="#757baf" strokeWidth="1.5" strokeOpacity="0.28" />
              <line x1="210" y1="34" x2="342" y2="84" stroke="#8ea99d" strokeWidth="2" strokeOpacity="0.6" />
              <line x1="152" y1="128" x2="342" y2="84" stroke="#a35f70" strokeWidth="1.75" strokeOpacity="0.45" strokeDasharray="5 4" />
              <line x1="342" y1="84" x2="406" y2="144" stroke="#a35f70" strokeWidth="1.75" strokeOpacity="0.45" />

              <circle cx="44" cy="46" r="14" fill="#757baf" fillOpacity="0.25" />
              <circle cx="44" cy="46" r="5.5" fill="#757baf" />

              <circle cx="210" cy="34" r="19" fill="#8ea99d" fillOpacity="0.3" />
              <circle cx="210" cy="34" r="7" fill="#8ea99d" />

              <circle cx="152" cy="128" r="15" fill="#aea96e" fillOpacity="0.32" />
              <circle cx="152" cy="128" r="6" fill="#aea96e" />

              <circle cx="342" cy="84" r="23" fill="#757baf" fillOpacity="0.26" />
              <circle cx="342" cy="84" r="8.5" fill="#757baf" />

              <circle cx="274" cy="142" r="8.5" fill="#6e91b0" fillOpacity="0.32" />
              <circle cx="274" cy="142" r="3.5" fill="#6e91b0" />

              <circle cx="406" cy="144" r="12" fill="#a35f70" fillOpacity="0.28" />
              <circle cx="406" cy="144" r="4.5" fill="#a35f70" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: "Where does OpenKnowledge source its papers and citations?",
    a: "OpenKnowledge builds on open scholarly datasets including Semantic Scholar and OpenAlex—covering paper metadata, abstracts, citation graphs, and SPECTER2 embeddings—with transparent source and release attribution shown on every paper.",
  },
  {
    q: "Is OpenKnowledge free and open source?",
    a: "Yes. OpenKnowledge is 100% free for researchers with no credit card required, and the platform is open source under the GNU AGPL-3.0 license.",
  },
  {
    q: "Does OpenKnowledge generate or invent citations?",
    a: "No. Every paper record, abstract, citation link, and citing sentence excerpt is grounded directly in indexed scholarly data rather than fabricated references or synthetic summaries.",
  },
  {
    q: "How does anti-popularity ranking work?",
    a: "Instead of ranking purely by raw citation count, OpenKnowledge lets you tune citation weight alongside semantic similarity and filter by paper archetypes, publication year, and open access so relevant newer or niche studies stay visible.",
  },
  {
    q: "Can I start from papers I already collected?",
    a: "Yes. You can begin with a natural-language research question, select seed papers by title or identifier (DOI, arXiv ID, PubMed ID, or Semantic Scholar Corpus ID), or import a BibTeX (.bib) reference list.",
  },
] as const;

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby="faq-heading" className="mt-24 sm:mt-28 max-w-4xl mx-auto space-y-6">
      <div className="text-center">
        <h2
          id="faq-heading"
          className="font-display font-bold text-2xl sm:text-[30px] text-ink tracking-[-0.02em]"
        >
          Frequently asked questions
        </h2>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, index) => {
          const open = openIndex === index;
          return (
            <div key={item.q} className="ok-card rounded-2xl p-0 overflow-hidden">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIndex(open ? null : index)}
                className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
              >
                <span className="font-display font-semibold text-base text-ink">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-mut shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
              {open && (
                <div className="px-6 pb-5 pt-0 text-base text-sec leading-relaxed border-t ok-divider">
                  <p className="pt-3.5">{item.a}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function UzhLogo() {
  return (
    <svg viewBox="0 0 132 36" className="h-10 sm:h-11 w-auto" role="img" aria-label="University of Zurich (UZH)">
      <text x="0" y="25" fill="currentColor" fontFamily="DM Sans, Inter, sans-serif" fontWeight="700" fontSize="22" letterSpacing="-0.03em">
        UZH
      </text>
      <line x1="52" y1="7" x2="52" y2="29" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
      <text x="60" y="16" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="500" fontSize="9.5" opacity="0.85">
        University of
      </text>
      <text x="60" y="27" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="500" fontSize="9.5" opacity="0.85">
        Zurich
      </text>
    </svg>
  );
}

function EthZurichLogo() {
  return (
    <svg viewBox="0 0 128 36" className="h-10 sm:h-11 w-auto" role="img" aria-label="ETH Zurich">
      <text x="0" y="25" fill="currentColor" fontFamily="DM Sans, Inter, sans-serif" fontWeight="800" fontSize="21" letterSpacing="-0.02em">
        ETH
      </text>
      <text x="45" y="25" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="400" fontSize="19" letterSpacing="-0.01em" opacity="0.9">
        zürich
      </text>
    </svg>
  );
}

function SphLogo() {
  return (
    <svg viewBox="0 0 174 36" className="h-10 sm:h-11 w-auto" role="img" aria-label="Student Project House">
      <path d="M4 17 L15 7 L26 17 V28 H4 Z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <rect x="12" y="19" width="6" height="9" fill="currentColor" opacity="0.3" />
      <text x="34" y="22" fill="currentColor" fontFamily="DM Sans, Inter, sans-serif" fontWeight="700" fontSize="12" letterSpacing="-0.01em">
        Student Project House
      </text>
    </svg>
  );
}

function AslEthLogo() {
  return (
    <svg viewBox="0 0 144 36" className="h-10 sm:h-11 w-auto" role="img" aria-label="Autonomous Systems Lab, ETH Zurich">
      <circle cx="13" cy="18" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="13" cy="18" r="3" fill="currentColor" />
      <line x1="13" y1="5" x2="13" y2="9" stroke="currentColor" strokeWidth="1.6" />
      <line x1="13" y1="27" x2="13" y2="31" stroke="currentColor" strokeWidth="1.6" />
      <line x1="0.5" y1="18" x2="4.5" y2="18" stroke="currentColor" strokeWidth="1.6" />
      <line x1="21.5" y1="18" x2="25.5" y2="18" stroke="currentColor" strokeWidth="1.6" />
      <text x="32" y="19" fill="currentColor" fontFamily="DM Sans, Inter, sans-serif" fontWeight="700" fontSize="15" letterSpacing="0.02em">
        ASL
      </text>
      <text x="66" y="19" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="500" fontSize="11" opacity="0.75">
        ETH
      </text>
      <text x="32" y="29" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="400" fontSize="8.2" opacity="0.72">
        Autonomous Systems Lab
      </text>
    </svg>
  );
}

function UzhAiLogo() {
  return (
    <svg viewBox="0 0 176 92" className="h-14 w-auto" role="img" aria-label="UZH.ai">
      {/* Upper-left connected node pair + dot */}
      <g fill="currentColor" stroke="currentColor">
        <circle cx="16" cy="24" r="5.5" stroke="none" />
        <circle cx="27" cy="13" r="5.5" stroke="none" />
        <path d="M19.5 19.8 Q21.5 18.5 23.2 16.5 L23.5 17.2 Q21.8 19.2 20.2 20.8 Z" stroke="none" />
        <line x1="16" y1="24" x2="27" y2="13" strokeWidth="5.2" strokeLinecap="round" />
        <circle cx="38" cy="24" r="5.3" stroke="none" />

        {/* Upper-center connected node pair */}
        <circle cx="96" cy="25" r="5.4" stroke="none" />
        <circle cx="107" cy="14" r="5.4" stroke="none" />
        <line x1="96" y1="25" x2="107" y2="14" strokeWidth="5" strokeLinecap="round" />

        {/* Lower-left single node */}
        <circle cx="38" cy="74" r="5.2" stroke="none" />

        {/* Lower-center-left connected node pair */}
        <circle cx="67" cy="64" r="5.4" stroke="none" />
        <circle cx="78" cy="75" r="5.4" stroke="none" />
        <line x1="67" y1="64" x2="78" y2="75" strokeWidth="5" strokeLinecap="round" />

        {/* Lower-center single node */}
        <circle cx="108" cy="74" r="5.3" stroke="none" />

        {/* Lower-right 3-node V-branch */}
        <circle cx="146" cy="72" r="5.4" stroke="none" />
        <circle cx="157" cy="61" r="5.4" stroke="none" />
        <circle cx="157" cy="83" r="5.4" stroke="none" />
        <line x1="146" y1="72" x2="157" y2="61" strokeWidth="5" strokeLinecap="round" />
        <line x1="146" y1="72" x2="157" y2="83" strokeWidth="5" strokeLinecap="round" />
      </g>
      <text
        x="88"
        y="53"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="DM Sans, Inter, sans-serif"
        fontWeight="700"
        fontSize="24"
        letterSpacing="-0.02em"
      >
        UZH.ai
      </text>
    </svg>
  );
}

function BdltUzhLogo() {
  return (
    <svg viewBox="0 0 144 36" className="h-10 sm:h-11 w-auto" role="img" aria-label="BDLT Group UZH">
      <rect x="2" y="11" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="11" y="15" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" opacity="0.7" />
      <text x="29" y="18" fill="currentColor" fontFamily="DM Sans, Inter, sans-serif" fontWeight="700" fontSize="14.5" letterSpacing="0.02em">
        BDLT
      </text>
      <text x="72" y="18" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="500" fontSize="11" opacity="0.78">
        UZH
      </text>
      <text x="29" y="29" fill="currentColor" fontFamily="Inter, sans-serif" fontWeight="400" fontSize="8.2" opacity="0.72">
        Blockchain &amp; DLT Group
      </text>
    </svg>
  );
}

const SUPPORTERS = [
  { name: "UZH", Logo: UzhLogo },
  { name: "ETH Zurich", Logo: EthZurichLogo },
  { name: "Student Project House", Logo: SphLogo },
  { name: "ASL ETH", Logo: AslEthLogo },
  { name: "UZH.ai", Logo: UzhAiLogo },
  { name: "BDLT group UZH", Logo: BdltUzhLogo },
] as const;

export function SupportedByStrip() {
  return (
    <section aria-label="Supported by" className="pt-10 border-t ok-divider space-y-8">
      <h2 className="text-center type-h2 text-ink">Supported by:</h2>
      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-6">
        {SUPPORTERS.map(({ name, Logo }) => (
          <div key={name} title={name} className="text-ink/80">
            <Logo />
          </div>
        ))}
      </div>
    </section>
  );
}

type FooterTopic = "privacy" | "attribution";

const FOOTER_CONTENT: Record<FooterTopic, { title: string; body: string }> = {
  privacy: {
    title: "Privacy Policy",
    body: "OpenKnowledge is designed for transparent, researcher-first literature discovery. Search queries and optional account sessions are used solely to serve your workspace and are never sold or shared for advertising.",
  },
  attribution: {
    title: "Data Attribution",
    body: "Scholarly metadata, abstracts, citation graphs, and embeddings in OpenKnowledge are built on open academic datasets including Semantic Scholar (AI2) and OpenAlex. Individual paper records display source and release attribution.",
  },
};

export function FeaturesFooter({ onNavigate }: { onNavigate: (view: "home" | "contact") => void }) {
  const [topic, setTopic] = useState<FooterTopic | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (topic) {
      if (!element.open) element.showModal();
    } else if (element.open) {
      element.close();
    }
  }, [topic]);

  const active = topic ? FOOTER_CONTENT[topic] : null;

  return (
    <>
      <footer className="mt-14 pt-6 border-t ok-divider flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-sec">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-ink">
          <button
            type="button"
            onClick={() => onNavigate("home")}
            aria-label="OpenKnowledge Home"
            className="inline-flex items-center gap-2 hover:opacity-85 transition-opacity shrink-0"
          >
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: "#757baf" }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <line x1="7" y1="8" x2="17" y2="7" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
                <line x1="7" y1="8" x2="12" y2="17" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
                <line x1="17" y1="7" x2="12" y2="17" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
                <circle cx="7" cy="8" r="3.4" fill="#ffffff" />
                <circle cx="17" cy="7" r="2.8" fill="#aea96e" />
                <circle cx="12" cy="17" r="3.1" fill="#8ea99d" />
              </svg>
            </span>
            <span className="font-display font-bold text-sm text-ink tracking-tight">OpenKnowledge</span>
          </button>
          <span aria-hidden="true" className="text-mut">·</span>
          <span className="text-ink">Open-source scholarly discovery, mapped by citation intent</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-6">
          <button type="button" onClick={() => setTopic("privacy")} className="hover:text-ink hover:underline transition-colors">
            Privacy Policy
          </button>
          <button type="button" onClick={() => setTopic("attribution")} className="hover:text-ink hover:underline transition-colors">
            Data Attribution
          </button>
          <button type="button" onClick={() => onNavigate("contact")} className="hover:text-ink hover:underline transition-colors">
            Contact / Feedback
          </button>
        </nav>
      </footer>

      <dialog
        ref={dialog}
        aria-labelledby="footer-dialog-title"
        onClose={() => setTopic(null)}
        className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-md p-6 space-y-4 m-auto backdrop:bg-black/40"
      >
        {active && (
          <>
            <div className="flex items-center justify-between gap-3 pb-3 border-b ok-divider">
              <h3 id="footer-dialog-title" className="type-h4 text-ink">{active.title}</h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setTopic(null)}
                className="text-mut hover:text-ink transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-base text-sec leading-relaxed">{active.body}</p>
          </>
        )}
      </dialog>
    </>
  );
}
