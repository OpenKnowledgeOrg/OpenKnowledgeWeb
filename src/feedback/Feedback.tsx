import { CheckCircle2, MessageSquare, Send, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { stateFromUrl } from "../search/params";
import { MAX_MESSAGE, SENTRY_DSN, sendFeedback, type Feedback, type Kind } from "./sentry";

export const FEEDBACK_AVAILABLE = SENTRY_DSN !== "";

const KINDS: [Kind, string][] = [
  ["general", "General"],
  ["paper_data", "Wrong paper data"],
  ["problem", "Something doesn’t work"],
];
const OPEN_EVENT = "ok-feedback";
const field =
  "w-full px-3 py-2 rounded-xl ok-recessed text-sm text-ink placeholder:text-mut focus:outline-none focus-visible:ring-2 focus-visible:ring-[#757baf]";
const primary =
  "px-4 py-2 rounded-full text-sm font-semibold text-white bg-[#757baf] hover:opacity-90 transition-opacity inline-flex items-center gap-2 disabled:opacity-60";
const secondary = "px-4 py-2 rounded-full ok-recessed text-sm font-semibold text-ink hover:opacity-85";

/** Open the feedback dialog, about one paper if given. */
export function openFeedback(paperId = "") {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: paperId }));
}

export function FeedbackForm({ paperId = "", onClose }: { paperId?: string; onClose?: () => void }) {
  const id = useId();
  const [kind, setKind] = useState<Kind>(paperId ? "paper_data" : "general");
  const [message, setMessage] = useState("");
  const [paper, setPaper] = useState(paperId);
  const [email, setEmail] = useState("");
  const [withSearch, setWithSearch] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const done = useRef<HTMLHeadingElement>(null);
  const search = stateFromUrl(location.hash).q;
  const feedback: Feedback = {
    kind,
    message: message.trim(),
    paperId: paper.trim(),
    page: location.pathname,
    email: email.trim(),
    search: withSearch ? search : "",
  };

  useEffect(() => {
    if (status === "sent") done.current?.focus();
  }, [status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    setStatus("sending");
    const accepted = await sendFeedback(feedback).catch(() => false);
    if (accepted) {
      setMessage("");
      setEmail("");
      setWithSearch(false);
    }
    setStatus(accepted ? "sent" : "failed");
  }

  if (status === "sent") {
    return (
      <div className="py-4 text-center space-y-3">
        <CheckCircle2 className="w-7 h-7 mx-auto text-[#567d6c]" aria-hidden="true" />
        <h3 ref={done} tabIndex={-1} className="type-h4 text-ink focus:outline-none">
          Thanks, your feedback was sent.
        </h3>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => setStatus("idle")} className={secondary}>
            Send more
          </button>
          {onClose && (
            <button type="button" onClick={onClose} className={primary}>
              Close
            </button>
          )}
        </div>
      </div>
    );
  }

  const rows: [string, string][] = [
    ["Topic", KINDS.find(([value]) => value === kind)![1]],
    ["Message", feedback.message || "—"],
    ["Paper ID", feedback.paperId || "—"],
    ["Page", location.origin + feedback.page],
    ["Email", feedback.email || "—"],
    ["Search", feedback.search || "—"],
  ];
  return (
    <form onSubmit={submit} className="space-y-4 text-left">
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-ink mb-1.5">Topic</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {KINDS.map(([value, label]) => (
            <label key={value} className="inline-flex items-center gap-1.5 text-sm text-sec">
              <input
                type="radio"
                name={`${id}-kind`}
                value={value}
                checked={kind === value}
                onChange={() => setKind(value)}
                className="accent-[#757baf]"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-ink">Message</span>
        <textarea
          required
          rows={4}
          maxLength={MAX_MESSAGE}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={`${field} resize-y`}
        />
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-ink">
            Paper ID <span className="text-mut font-normal">(optional)</span>
          </span>
          <input
            inputMode="numeric"
            pattern="[0-9]{1,20}"
            title="The Corpus ID, digits only"
            value={paper}
            onChange={(event) => setPaper(event.target.value)}
            className={field}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-ink">
            Email <span className="text-mut font-normal">(only if you want an answer)</span>
          </span>
          <input
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={field}
          />
        </label>
      </div>
      {search && (
        <label className="flex items-start gap-2 text-sm text-sec">
          <input
            type="checkbox"
            checked={withSearch}
            onChange={(event) => setWithSearch(event.target.checked)}
            className="mt-1 accent-[#757baf]"
          />
          <span>Include my search “{search}”</span>
        </label>
      )}
      <section aria-labelledby={`${id}-sent`} className="rounded-xl ok-recessed-soft p-3 space-y-2">
        <h3 id={`${id}-sent`} className="type-h6 text-mut">
          WHAT WILL BE SENT TO SENTRY
        </h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs [overflow-wrap:anywhere]">
          {rows.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-mut">{name}</dt>
              <dd className="text-ink whitespace-pre-wrap max-h-24 overflow-y-auto">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-mut">Sentry also sees your IP address while it receives this.</p>
      </section>
      {status === "failed" && (
        <p role="alert" className="text-sm font-medium text-ink">
          Your feedback was not sent. A blocker or the connection may have stopped it. Your text is still here, so
          you can try again.
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onClose && (
          <button type="button" onClick={onClose} className={secondary}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={status === "sending"} className={primary}>
          <Send className="w-4 h-4" aria-hidden="true" />
          {status === "sending" ? "Sending…" : "Send feedback"}
        </button>
      </div>
    </form>
  );
}

/** The feedback button and its dialog. Renders nothing while there is no DSN. */
export function FeedbackDialog({ raised = false }: { raised?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [paper, setPaper] = useState<{ id: string } | null>(null);

  useEffect(() => {
    const show = (event: Event) => setPaper({ id: (event as CustomEvent<string>).detail });
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  useLayoutEffect(() => {
    if (paper && !dialog.current?.open) dialog.current?.showModal();
  }, [paper]);

  if (!FEEDBACK_AVAILABLE) return null;
  // Closing the dialog itself gives focus back to what opened it.
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        onClick={() => openFeedback()}
        className={`fixed right-4 ${raised ? "bottom-20" : "bottom-5"} z-40 ok-float rounded-full px-3.5 py-2 text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:opacity-90`}
      >
        <MessageSquare className="w-3.5 h-3.5 text-[#757baf]" aria-hidden="true" />
        Feedback
      </button>
      {paper && (
        <dialog
          ref={dialog}
          aria-labelledby="feedback-title"
          className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-lg max-h-[calc(100%-2rem)] p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px]"
          onClose={() => setPaper(null)}
        >
          <div className="flex items-center justify-between pb-3 border-b ok-divider">
            <h2 id="feedback-title" className="type-h4 text-ink">
              {paper.id ? "Something wrong with this paper?" : "Send feedback"}
            </h2>
            <button type="button" aria-label="Close feedback" onClick={close} className="text-mut hover:text-ink">
              <X className="w-4 h-4" />
            </button>
          </div>
          <FeedbackForm key={paper.id} paperId={paper.id} onClose={close} />
        </dialog>
      )}
    </>
  );
}
