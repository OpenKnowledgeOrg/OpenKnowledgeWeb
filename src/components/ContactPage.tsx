import { ArrowLeft, Code2, ExternalLink, Mail, MessageSquare, ShieldAlert } from "lucide-react";
import type { HomeView } from "../Home";
import { openFeedback, useFeedback } from "../feedback/Feedback";
import { FeaturesFooter } from "./FeaturesSections";

export function ContactMain({ onNavigate }: { onNavigate: (view: HomeView) => void }) {
  const feedback = useFeedback();
  return (
    <main id="view-contact" className="flex-1 home-hero-wash">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-10 pb-12">
        <div className="max-w-5xl mx-auto">
          <button
            type="button"
            onClick={() => onNavigate("features")}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sec hover:text-ink transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Platform</span>
          </button>

          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span
              className="type-badge px-3 py-1 rounded-full inline-flex items-center gap-1.5"
              style={{ background: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" }}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CONTACT &amp; FEEDBACK</span>
            </span>
            <h1 className="type-hero-display text-ink">Get in touch with OpenKnowledge</h1>
            <p className="text-base text-sec leading-relaxed">
              Share product feedback, report a data or citation issue, or reach out about open research collaborations.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 ok-card rounded-3xl p-6 sm:p-8 relative overflow-hidden">
              <span className="absolute top-0 left-0 right-0 h-1 bg-[#757baf]" />

              <div className="space-y-4">
                <h2 className="type-h3 text-ink">Send us feedback</h2>
                {feedback === undefined ? null : feedback ? (
                  <>
                    <p className="text-base text-sec leading-relaxed">
                      Tell us about a problem, wrong paper data or an idea. The form shows everything it sends. We
                      only use your email address if you enter it or tick that we may contact you.
                    </p>
                    <button
                      type="button"
                      onClick={() => openFeedback()}
                      className="px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-[#757baf] hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Write feedback</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-base text-sec leading-relaxed">
                      There is no feedback form yet. To report a problem, wrong paper data or an idea, open an issue
                      on GitHub. Issues are public, so leave out anything private.
                    </p>
                    <a
                      href="https://github.com/OpenKnowledgeOrg/OpenKnowledgeWeb/issues/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-[#757baf] hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
                    >
                      <span>Open a GitHub issue</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="ok-card rounded-2xl p-5 space-y-2.5 relative overflow-hidden">
                <span className="absolute top-0 left-0 right-0 h-1 bg-[#757baf]" />
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: "var(--accent-primary-soft)", color: "var(--accent-primary-text)" }}
                >
                  <Code2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="type-h4 text-ink">Open Source &amp; Issue Tracker</h2>
                <p className="text-base text-sec leading-relaxed">
                  Track open issues, propose improvements, or contribute directly to the OpenKnowledge codebase.
                </p>
                <a
                  href="https://github.com/OpenKnowledgeOrg/OpenKnowledgeWeb/issues"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
                  style={{ color: "var(--accent-primary-text)" }}
                >
                  <span>github.com/OpenKnowledgeOrg</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="ok-card rounded-2xl p-5 space-y-2.5 relative overflow-hidden">
                <span className="absolute top-0 left-0 right-0 h-1 bg-[#8ea99d]" />
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: "rgba(142,169,157,0.18)", color: "#567d6c" }}
                >
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="type-h4 text-ink">Data &amp; Metadata Reports</h2>
                <p className="text-base text-sec leading-relaxed">
                  Spotted a missing preprint, outdated retraction status, or citation mismatch? Include the paper DOI or
                  Corpus ID so we can trace it to the upstream Semantic Scholar or OpenAlex release.
                </p>
              </div>

              <div className="ok-card rounded-2xl p-5 space-y-2.5 relative overflow-hidden">
                <span className="absolute top-0 left-0 right-0 h-1 bg-[#a17a9d]" />
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: "rgba(161,122,157,0.18)", color: "#835c7f" }}
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="type-h4 text-ink">Academic Collaborations</h2>
                <p className="text-base text-sec leading-relaxed">
                  OpenKnowledge is developed in Zurich with researchers across UZH and ETH Zurich. Open an issue if you
                  want to evaluate new bibliometric signals or integrate OpenKnowledge in a course or lab.
                </p>
              </div>
            </div>
          </div>
        </div>

        <FeaturesFooter onNavigate={onNavigate} />
      </div>
    </main>
  );
}
