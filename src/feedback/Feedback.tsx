import { init, open } from "feedback-kit";
import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { stateFromUrl } from "../search/params";
import { sameOrigin } from "../user";

const KINDS = {
  general: "General",
  paper_data: "Wrong paper data",
  problem: "Something doesn’t work",
};

// The server tells whether it stores feedback. Asked once per page.
let available: Promise<boolean> | undefined;

function checkAvailable(): Promise<boolean> {
  if (import.meta.env.MODE === "preview") return Promise.resolve(false);
  available ??= fetch("/api/v1/session", { ...sameOrigin, signal: AbortSignal.timeout(10000) })
    .then((response) => (response.ok ? response.json() : {}))
    .then((session: { feedback?: unknown }) => {
      if (session.feedback !== true) return false;
      init({ endpoint: "/api/v1/feedback", app: "openknowledge", lang: "en", kinds: KINDS, button: false });
      return true;
    })
    .catch(() => false);
  return available;
}

export function useFeedback(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    void checkAvailable().then((ok) => current && setReady(ok));
    return () => {
      current = false;
    };
  }, []);
  return ready;
}

/** The form, about one paper if given. The search is offered, sent only if ticked. */
export function openFeedback(paperId?: string) {
  const search = stateFromUrl(location.hash).q;
  const details = search ? { Search: search } : {};
  open(paperId ? { kind: "paper_data", context: { "Paper ID": paperId }, details } : { details });
}

/** The button on every page. Nothing while the server stores no feedback. */
export function FeedbackButton({ raised = false }: { raised?: boolean }) {
  if (!useFeedback()) return null;
  return (
    <button
      type="button"
      onClick={() => openFeedback()}
      className={`fixed right-4 ${raised ? "bottom-20" : "bottom-5"} z-40 ok-float rounded-full px-3.5 py-2 text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:opacity-90`}
    >
      <MessageSquare className="w-3.5 h-3.5 text-[#757baf]" aria-hidden="true" />
      Feedback
    </button>
  );
}
