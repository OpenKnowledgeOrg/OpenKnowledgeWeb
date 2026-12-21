import { ArrowLeft, CheckCircle2, Code2, ExternalLink, Mail, MessageSquare, Send, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { HomeView } from "../Home";
import { FeaturesFooter } from "./FeaturesSections";

const TOPICS = [
  "General Feedback",
  "Data / Citation Issue",
  "Feature Request",
  "Collaboration",
] as const;

type Topic = (typeof TOPICS)[number];

export function ContactMain({
  onNavigate,
  notify,
}: {
  onNavigate: (view: HomeView) => void;
  notify: (msg: string) => void;
}) {
  const [topic, setTopic] = useState<Topic>("General Feedback");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !message.trim()) {
      notify("Please enter your email and message.");
      return;
    }
    setSubmitted(true);
    notify("Feedback drafted locally.");
  }

  function resetForm() {
    setName("");
    setEmail("");
    setMessage("");
    setTopic("General Feedback");
    setSubmitted(false);
  }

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

              {submitted ? (
                <div className="py-6 text-center space-y-4">
                  <div
                    className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                    style={{ background: "rgba(142,169,157,0.18)", color: "#567d6c" }}
                  >
                    <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h2 className="type-h3 text-ink">Thanks for reaching out</h2>
                  <p className="text-base text-sec leading-relaxed max-w-md mx-auto">
                    Direct form delivery is not connected to a backend in this build yet. For tracked bug reports or
                    feature requests, you can also open an issue directly on GitHub.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <a
                      href="https://github.com/OpenKnowledgeOrg/OpenKnowledgeWeb/issues/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-[#757baf] hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
                    >
                      <span>Open GitHub Issue</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-5 py-2.5 rounded-full ok-recessed text-sm font-semibold text-ink hover:opacity-85 transition-opacity"
                    >
                      Send another message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-2">
                    <span className="type-h6 text-mut block">TOPIC</span>
                    <div className="flex flex-wrap gap-2">
                      {TOPICS.map((item) => {
                        const active = topic === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTopic(item)}
                            className={`px-3.5 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                              active ? "" : "ok-recessed text-sec hover:text-ink"
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: "var(--accent-primary-soft)",
                                    color: "var(--accent-primary-text)",
                                  }
                                : undefined
                            }
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                      <span className="text-sm font-medium text-ink">Name</span>
                      <input
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Dr. Ada Lovelace"
                        className="w-full px-3.5 py-2.5 rounded-xl ok-recessed text-base text-ink placeholder:text-mut focus:outline-none focus-visible:ring-2 focus-visible:ring-[#757baf]"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-sm font-medium text-ink">
                        Email <span className="text-mut">*</span>
                      </span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@university.edu"
                        className="w-full px-3.5 py-2.5 rounded-xl ok-recessed text-base text-ink placeholder:text-mut focus:outline-none focus-visible:ring-2 focus-visible:ring-[#757baf]"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-ink">
                      Message <span className="text-mut">*</span>
                    </span>
                    <textarea
                      required
                      rows={5}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      placeholder="Tell us what you noticed, what you'd like to see improved, or share a DOI / paper ID if reporting metadata..."
                      className="w-full px-3.5 py-2.5 rounded-xl ok-recessed text-base text-ink placeholder:text-mut resize-y focus:outline-none focus-visible:ring-2 focus-visible:ring-[#757baf]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-mut">Selected topic: {topic}</p>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-[#757baf] hover:opacity-90 transition-opacity inline-flex items-center gap-2"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Send Feedback</span>
                    </button>
                  </div>
                </form>
              )}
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
                  OpenKnowledge is developed in Zurich with researchers across UZH and ETH Zurich. Reach out if you want
                  to evaluate new bibliometric signals or integrate OpenKnowledge in a course or lab.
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
