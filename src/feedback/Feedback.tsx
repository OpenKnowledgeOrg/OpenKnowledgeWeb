import { init, open } from "feedback-kit";
import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { recentReference } from "../api/failures";
import { stateFromUrl } from "../search/params";
import { sameOrigin } from "../user";
import { useSessionFeedback } from "../user/Session";

const KINDS = {
  general: "General",
  paper_data: "Wrong paper data",
  problem: "Something doesn’t work",
};

type Known = { feedback: boolean | undefined; csrf: string | null };

let started = false;
// Asked each time the form opens: signed in, a tick to be contacted through the account replaces the address. The
// session's token goes with a ticked entry, so that it is never linked to an account chosen since in another tab.
let token: string | null = null;

function start() {
  if (started) return;
  started = true;
  init({
    endpoint: "/api/v1/feedback", app: "openknowledge", lang: "en", kinds: KINDS, button: false,
    account: () => token !== null && { "X-CSRF-Token": token },
    texts: {
      // Also shown when the server refuses the token of an earlier session.
      failed: "Not sent. Your text is still here. If you changed accounts, remove the contact tick and send it again, or copy your text and reload the page.",
    },
  });
}

/** Undefined if the session could not be read. */
async function readFeedback(signal: AbortSignal): Promise<Known | undefined> {
  try {
    const response = await fetch("/api/v1/session", { ...sameOrigin, signal });
    if (!response.ok) return response.status === 403 ? { feedback: false, csrf: null } : undefined;
    const { feedback, csrf_token: csrf }: { feedback?: unknown; csrf_token?: unknown } = await response.json();
    return { feedback: feedback === true, csrf: typeof csrf === "string" ? csrf : null };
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
  const csrf = known?.csrf ?? null;
  useEffect(() => {
    token = csrf;
    if (available) start();
  }, [available, csrf]);
  return available;
}

/** The form about one author page. The ID starts ticked, since the report is about it, and can be removed. */
export function reportAuthor(id: string) {
  // The page's own title holds the name, which would stay without the ID.
  open({ kind: "paper_data", context: { title: "Author page" }, details: { "Author ID": id }, ticked: ["Author ID"] });
}

const REFERENCE = "Error reference";

/** What the form offers and sends only if ticked. */
function offered(reference: string | undefined) {
  const search = stateFromUrl(location.hash).q;
  return { ...(reference && { [REFERENCE]: reference }), ...(search && { Search: search }) };
}

/** The form, about one paper if given. */
export function openFeedback(paperId?: string) {
  const details = offered(recentReference());
  open(paperId ? { kind: "paper_data", context: { "Paper ID": paperId }, details } : { details });
}

/** The form about one error, with its reference ticked. */
function reportProblem(reference: string) {
  open({ kind: "problem", details: offered(reference), ticked: [REFERENCE] });
}

/** For a message about an unexpected error. Nothing without a reference or while the server stores no feedback. */
export function ReportLink({ reference }: { reference: string | undefined }) {
  const available = useFeedback();
  if (!reference || !available) return null;
  return (
    <button type="button" onClick={() => reportProblem(reference)} className="px-2 py-1 text-xs font-semibold underline hover:text-ink">
      Report this problem
    </button>
  );
}

const places = {
  // Has its own room at the end of the page and sticks to the window before that, so it never covers the last controls.
  page: "sticky bottom-5 self-end shrink-0 mt-2 mr-4 mb-5 z-40 ok-float rounded-full px-3.5 py-2",
  raised: "fixed right-4 bottom-20 z-40 ok-float rounded-full px-3.5 py-2",
  /** The last one in the graph's zoom bar. */
  bar: "h-8 px-2.5 ml-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5",
};

/** The button on every page, after its content. Nothing while the server stores no feedback. */
export function FeedbackButton({ place = "page" }: { place?: keyof typeof places }) {
  if (!useFeedback()) return null;
  return (
    <button
      type="button"
      onClick={() => openFeedback()}
      className={`${places[place]} text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:opacity-90`}
    >
      <MessageSquare className="w-3.5 h-3.5 text-[#757baf]" aria-hidden="true" />
      Feedback
    </button>
  );
}
