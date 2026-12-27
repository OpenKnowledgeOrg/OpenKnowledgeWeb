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
import { useDismiss } from "./overlay";
import { PRIVACY_URL } from "../features";
import aslLogo from "../assets/supporters/agentic-systems-lab.svg?inline";
import bdltLogo from "../assets/supporters/bdlt.svg?inline";
import ethLogo from "../assets/supporters/eth.svg?inline";
import sphLogo from "../assets/supporters/sph.svg?inline";
import uzhAiLogo from "../assets/supporters/uzh-ai.png";
import uzhLogo from "../assets/supporters/uzh.png";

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

const SUPPORTERS = [
  { name: "University of Zurich", href: "https://www.uzh.ch/en.html", logo: uzhLogo, look: "h-9 sm:h-10 md:h-9 lg:h-13 xl:h-14 dark:invert" },
  { name: "UZH.ai", href: "https://www.ai.uzh.ch/en.html", logo: uzhAiLogo, look: "h-9 sm:h-10 md:h-9 lg:h-13 xl:h-14 mix-blend-multiply dark:invert dark:mix-blend-screen" },
  { name: "ETH Zurich", href: "https://ethz.ch/en.html", logo: ethLogo, look: "h-4 sm:h-5 md:h-4 lg:h-5 xl:h-[22px] dark:invert" },
  { name: "Student Project House, ETH Zurich", href: "https://sph.ethz.ch/", logo: sphLogo, look: "h-7 sm:h-8 md:h-7 lg:h-9 xl:h-[38px] dark:invert" },
  { name: "Agentic Systems Lab, ETH Zurich", href: "https://agenticsystemslab.org/", logo: aslLogo, look: "h-10 sm:h-11 md:h-10 lg:h-15 xl:h-16 invert dark:invert-0" },
  { name: "Blockchain & DLT Group, UZH", href: "https://www.ifi.uzh.ch/en/bdlt.html", logo: bdltLogo, look: "h-9 sm:h-10 md:h-9 lg:h-13 xl:h-14 invert dark:invert-0" },
];

export function SupportedByStrip() {
  return (
    <section aria-label="Supported by" className="pt-10 border-t ok-divider space-y-6">
      <h2 className="text-center type-h2 text-ink">Supported by:</h2>
      {/* Official logo assets stay unaltered; CSS invert/blend keeps them black in light mode and white in dark mode on transparent backgrounds. */}
      <div className="grid grid-cols-2 md:flex md:flex-nowrap items-center justify-items-center md:justify-between gap-x-6 gap-y-6 md:gap-x-4 lg:gap-x-6 w-full py-2">
        {SUPPORTERS.map(({ name, href, logo, look }) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center shrink-0 rounded-sm hover:opacity-70 transition-opacity"
          >
            <img src={logo} alt={name} className={`${look} w-auto max-w-full object-contain`} />
          </a>
        ))}
      </div>
    </section>
  );
}

type FooterTopic = "attribution";

const FOOTER_CONTENT: Record<FooterTopic, { title: string; body: string }> = {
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

  const dismiss = useDismiss(() => setTopic(null));
  const active = topic ? FOOTER_CONTENT[topic] : null;

  return (
    <>
      <footer className="mt-10 border-t ok-divider">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 text-xs sm:text-sm text-sec">
          <div className="flex items-center justify-center sm:justify-start gap-2 text-ink whitespace-nowrap">
            <button
              type="button"
              onClick={() => onNavigate("home")}
              aria-label="OpenKnowledge Home"
              className="inline-flex items-center gap-2 hover:opacity-85 transition-opacity shrink-0"
            >
              <svg className="w-6 h-6 shrink-0" viewBox="2 2 28 28" fill="none" aria-hidden="true">
                <path d="M22.8 8.8A10 10 0 1 0 22.8 23.2" stroke="#757baf" strokeWidth="3.2" strokeLinecap="round" />
                <circle cx="19.5" cy="16" r="4.2" fill="#aea96e" />
              </svg>
              <span className="font-display font-bold text-xs sm:text-sm text-ink tracking-tight">OpenKnowledge</span>
            </button>
            <span aria-hidden="true" className="text-mut">·</span>
            <span className="text-ink">Open science, mapped</span>
          </div>
          <nav aria-label="Footer" className="flex items-center justify-center gap-5 sm:gap-6 whitespace-nowrap">
            <a href={PRIVACY_URL} className="hover:text-ink hover:underline transition-colors">
              Privacy
            </a>
            <button type="button" onClick={() => setTopic("attribution")} className="hover:text-ink hover:underline transition-colors">
              Data Attribution
            </button>
            <button type="button" onClick={() => onNavigate("contact")} className="hover:text-ink hover:underline transition-colors">
              Contact / Feedback
            </button>
          </nav>
        </div>
      </footer>

      <dialog
        ref={dialog}
        aria-labelledby="footer-dialog-title"
        onClose={() => setTopic(null)}
        {...dismiss}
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
