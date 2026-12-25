import { init, open } from "feedback-kit";
import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { stateFromUrl } from "../search/params";
import { sameOrigin } from "../user";
import { useSessionFeedback } from "../user/Session";

const KINDS = {
  general: "General",
  paper_data: "Wrong paper data",
  problem: "Something doesn’t work",
};

let started = false;

function start() {
  if (started) return;
  started = true;
  init({ endpoint: "/api/v1/feedback", app: "openknowledge", lang: "en", kinds: KINDS, button: false });
}

/** Undefined if the session could not be read. */
async function readFeedback(signal: AbortSignal): Promise<boolean | undefined> {
  try {
    const response = await fetch("/api/v1/session", { ...sameOrigin, signal });
    if (!response.ok) return response.status === 403 ? false : undefined;
    const { feedback }: { feedback?: unknown } = await response.json();
    return feedback === true;
  } catch {
    return undefined;
  }
}

/** Whether the server stores feedback, undefined until known. Asks the session only outside SessionProvider. */
export function useFeedback(): boolean | undefined {
  const shared = useSessionFeedback();
  const [own, setOwn] = useState<boolean>();
  const preview = import.meta.env.MODE === "preview";
  useEffect(() => {
    if (shared !== null || preview) return;
    const controller = new AbortController();
    // After a failed check, the next focus tries again.
    async function check() {
      const next = await readFeedback(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]));
      if (next === undefined || controller.signal.aborted) return;
      window.removeEventListener("focus", check);
      setOwn(next);
    }
    window.addEventListener("focus", check);
    void check();
    return () => {
      controller.abort();
      window.removeEventListener("focus", check);
    };
  }, [shared, preview]);
  const available = preview ? false : (shared ?? own);
  useEffect(() => {
    if (available) start();
  }, [available]);
  return available;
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
