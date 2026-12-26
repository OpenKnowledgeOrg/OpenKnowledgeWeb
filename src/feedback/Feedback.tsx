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

type Known = { feedback: boolean | undefined; signedIn: boolean };

let started = false;
// Asked each time the form opens: signed in, a tick to be contacted through the account replaces the address.
let signedIn = false;

function start() {
  if (started) return;
  started = true;
  init({
    endpoint: "/api/v1/feedback", app: "openknowledge", lang: "en", kinds: KINDS, button: false,
    account: () => signedIn,
  });
}

/** Undefined if the session could not be read. */
async function readFeedback(signal: AbortSignal): Promise<Known | undefined> {
  try {
    const response = await fetch("/api/v1/session", { ...sameOrigin, signal });
    if (!response.ok) return response.status === 403 ? { feedback: false, signedIn: false } : undefined;
    const { feedback, authenticated }: { feedback?: unknown; authenticated?: unknown } = await response.json();
    return { feedback: feedback === true, signedIn: authenticated === true };
  } catch {
    return undefined;
  }
}

/** Whether the server stores feedback, undefined until known. Asks the session only outside SessionProvider. */
export function useFeedback(): boolean | undefined {
  const shared = useSessionFeedback();
  const outside = shared === null;
  const [own, setOwn] = useState<Known>();
  const preview = import.meta.env.MODE === "preview";
  useEffect(() => {
    if (!outside || preview) return;
    const controller = new AbortController();
    // Again on each return, since signing in or out in another tab changes the form.
    async function check() {
      const next = await readFeedback(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]));
      if (next === undefined || controller.signal.aborted) return;
      setOwn(next);
    }
    function show(event: PageTransitionEvent) {
      if (event.persisted) void check();
    }
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", show);
    void check();
    return () => {
      controller.abort();
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", show);
    };
  }, [outside, preview]);
  const known = shared ?? own;
  const available = preview ? false : known?.feedback;
  const person = known?.signedIn === true;
  useEffect(() => {
    signedIn = person;
    if (available) start();
  }, [available, person]);
  return available;
}

/** The form about one author page. The ID starts ticked, since the report is about it, and can be removed. */
export function reportAuthor(id: string) {
  // The page's own title holds the name, which would stay without the ID.
  open({ kind: "paper_data", context: { title: "Author page" }, details: { "Author ID": id } });
  // The kit can only offer details unticked.
  const box = document.querySelector("[data-feedback-kit]")?.shadowRoot
    ?.querySelector<HTMLInputElement>("input[type=checkbox]:not([name])");
  if (box && !box.checked) box.click();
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
