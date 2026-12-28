import { ExternalLink, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { library, type SavedPaper } from "../api/library";
import { zotero, ZoteroError, type Approval, type Collection, type Connection, type Disconnected } from "../api/zotero";
import { useDismiss } from "../components/overlay";
import { LIBRARY_URL } from "../features";
import { ReportLink } from "../feedback/Feedback";
import { accent, iconButton, primary } from "./Folders";
import { useLibrary } from "./LibraryState";
import { sessionEnded, useAccount } from "./Session";
import { inPlace, Pace, readCollections, ZoteroRun, type Row } from "./zoteroRun";

const raised = "px-3 py-1.5 rounded-xl bg-[var(--bg-card)] text-xs font-semibold text-sec hover:text-ink disabled:opacity-50";
const quiet = "px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec hover:text-ink disabled:opacity-50";
const link = "inline-flex items-center gap-1 font-semibold underline";
const KEYS_URL = "https://www.zotero.org/settings/keys";
const LIBRARY_AT_ZOTERO = "https://www.zotero.org/mylibrary";
/** Zotero's web library calls a user by this short form of the name. */
const slug = (username: string) => username.trim().toLowerCase().replace(/[^a-z0-9 ._-]/g, "").replaceAll(" ", "_");
const KEY_LEFT = "Zotero may still list a key named OpenKnowledge. Check your Zotero settings.";
/** After these a new connection may have left a key. */
const UNSURE = new Set(["network", "unreadable", "zotero_timeout", "zotero_key_may_remain"]);
const KEY_LISTED = "A key named OpenKnowledge may still be listed at Zotero until you remove it.";
const NOT_SAVED = "Some library changes aren’t saved yet. Close this window, save them and send again.";
/** Rows on screen for each kind of result. */
const SHOWN = 100;

/** What to send. */
type Choice = { folder: string | null; notes: boolean };
type Opening = Choice & { back: "finish" | "cancelled" | null };
/** Holds the choice and whose it is while the person is on Zotero's page. */
const CHOICE = "ok-zotero-send";
/** Tells sessions apart, but is too short to be used as the token. */
const owner = (csrf: string) => csrf.slice(0, 8);

/** Set while a key at Zotero depends on this page, so that a reload can still tell. Holds whose it is. */
const KEY = "ok-zotero-key";
function markKey(whose: string | null) {
  try {
    if (whose === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, whose);
  } catch {
    // Without it a reload says nothing about the key.
  }
}
function markedKey() {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** What Zotero's page came back with. Read before the app looks at its address. */
function takeReturn(): (Opening & { owner: unknown }) | null {
  let choice: Partial<Choice & { owner: string }> = {};
  try {
    // Any new page ends it, whether it came back from Zotero or not.
    choice = JSON.parse(sessionStorage.getItem(CHOICE) ?? "{}");
    sessionStorage.removeItem(CHOICE);
  } catch {
    // The window then offers the whole library, and nothing is sent before the person agrees.
  }
  if (location.pathname !== LIBRARY_URL) return null;
  const back = new URLSearchParams(location.search).get("zotero");
  if (back !== "finish" && back !== "cancelled") return null;
  history.replaceState(null, "", LIBRARY_URL);
  return { back, owner: choice.owner, folder: typeof choice.folder === "string" ? choice.folder : null, notes: choice.notes === true };
}

let returned = takeReturn();
/** Whose key the page before this one left open. */
let reloaded = markedKey();

/** The button for the export panel, and the window it opens. Both are null where Zotero is not set up. */
export function useZoteroSend(folder: string | null, closePanel: () => void): { button: ReactNode; window: ReactNode } {
  const { zotero: available, csrf } = useAccount();
  const [open, setOpen] = useState<Opening | null>(null);
  useEffect(() => {
    if (!available || !csrf) return;
    // Another person may have signed in since.
    const mine = reloaded === owner(csrf);
    if (reloaded && !mine) markKey(null);
    if (returned) {
      setOpen(returned.owner === owner(csrf) ? returned : { back: returned.back, folder: null, notes: false });
    } else if (mine) setOpen({ back: null, folder: null, notes: false });
    returned = reloaded = null;
  }, [available, csrf]);
  if (!available) return { button: null, window: null };
  return {
    button: (
      <button type="button" onClick={() => { closePanel(); setOpen({ folder, notes: false, back: null }); }}
        className={`${quiet} w-full mt-3`}>
        Send to Zotero
      </button>
    ),
    window: open && <ZoteroWindow opening={open} onClose={() => setOpen(null)} />,
  };
}

const MESSAGES: Record<string, string> = {
  network: "We couldn’t reach OpenKnowledge. Check your connection and try again.",
  folder_not_found: "This folder no longer exists. Nothing more is sent.",
  zotero_expired: "The connection wasn’t finished in time. Connect again.",
  zotero_disconnected: "The connection to Zotero has ended. Connect again.",
  zotero_reconnect: "This connection to Zotero no longer works. Connect again.",
  zotero_denied: "Zotero no longer accepts this connection. Connect again.",
  zotero_permissions: "Zotero didn’t give the access we need, or gave more than we asked for. Connect again and leave its choices as they are.",
  zotero_account_changed: "You’re now connected with another Zotero account. Check it before you send.",
  zotero_missing: "That collection no longer exists in Zotero. Choose another one.",
  zotero_invalid: "Zotero refused these papers.",
  zotero_too_large: "Zotero refused these papers as too large.",
  zotero_connection_changed: "This connection had already ended, run out or been replaced. We changed nothing.",
  zotero_connected: "Zotero is already connected. Disconnect it first.",
  zotero_locked: "Your Zotero library is locked by another change. Try again in a moment.",
};
const BUSY = "Zotero or our server needs more time. Try again in a moment.";
const RECONNECT = new Set(["zotero_disconnected", "zotero_reconnect", "zotero_denied", "zotero_permissions", "zotero_expired"]);

type Notice = { text: string; key?: boolean; reference?: string | undefined };
const say = (error: ZoteroError): Notice => ({
  text: MESSAGES[error.code] ?? BUSY,
  reference: error.reference,
});
const asError = (reason: unknown) => reason instanceof ZoteroError ? reason : new ZoteroError("unreadable");

const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function KeyLink() {
  return (
    <a href={KEYS_URL} target="_blank" rel="noreferrer" className={link}>
      Zotero key settings <ExternalLink className="w-3 h-3" aria-hidden="true" />
    </a>
  );
}

function Check({ checked, onChange, label, children }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)}
        aria-describedby={children ? `${id}-more` : undefined} className="mt-0.5 accent-[#757baf]" />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold text-ink cursor-pointer">{label}</label>
        {children && <p id={`${id}-more`} className="text-xs text-sec mt-0.5">{children}</p>}
      </div>
    </div>
  );
}

type Ending = "busy" | "failed" | Disconnected;

function ZoteroWindow({ opening, onClose }: { opening: Opening; onClose: () => void }) {
  const { folders, total, saved, notify } = useLibrary();
  const { csrf } = useAccount();
  const [step, setStep] = useState<"checking" | "connect" | "choose" | "send">("checking");
  const [account, setAccount] = useState<Connection | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collection, setCollection] = useState("");
  const [notes, setNotes] = useState(opening.notes);
  const [stay, setStay] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState<Ending | null>(null);
  // The connection that no longer works. It is removed before the next one.
  const broken = useRef<string | null>(null);
  // Whose library the results are in, also once the connection has ended.
  const [username, setUsername] = useState("");
  const [saves, setSaves] = useState<Record<string, SavedPaper>>({});
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const pace = useRef<Pace>(null);
  pace.current ??= new Pace(redraw);
  const run = useRef<ZoteroRun>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const selectId = useId();

  const folder = opening.folder === null ? null : folders.find((f) => f.id === opening.folder);
  const count = folder === null ? total : folder?.paper_count ?? 0;
  const scope = folder === null ? "All saved papers" : folder ? `Papers in “${folder.name}”` : "This folder no longer exists.";

  const options = () => {
    // Another account may own the cookie now: nothing more is sent for this one.
    if (sessionEnded()) throw new ZoteroError("signed_out");
    return { csrf: csrf! };
  };

  // The connection this window has. If it isn't to stay, the window ends it.
  const current = useRef<Connection | null>(null);
  const temporary = () => current.current?.stay_connected === false;
  // Settles once the answer to a finished connection is here.
  const finishing = useRef<Promise<unknown>>(null);
  const gone = useRef(false);
  function connected(next: Connection | null) {
    current.current = next;
    setAccount(next);
    broken.current = null;
    markKey(temporary() ? owner(csrf!) : null);
  }
  /** Adds that a key may be left, where nobody confirmed its end. */
  const withKey = (why: Notice): Notice => why.key || (!temporary() && markedKey() === null) ? why
    : { ...why, text: `${why.text} ${KEY_LISTED}`.trim(), key: true };

  /** The one connection this window may end. */
  const known = () => broken.current ?? current.current?.connection ?? null;
  const disconnecting = useRef<Promise<Disconnected | null>>(null);
  /** Ends the known connection at Zotero and here. Without one it only reads the state again. */
  async function disconnect() {
    const id = known();
    if (id !== null) return end(id);
    setEnding(null);
    await check();
    return null;
  }
  /** One at a time. Null ends whichever there is, so only the button that says so may pass it. */
  function end(id: string | null) {
    return disconnecting.current ??= request(id).finally(() => { disconnecting.current = null; });
  }
  async function request(id: string | null) {
    setEnding("busy");
    // Never while a batch may still be writing.
    await run.current?.settled();
    try {
      const result = await zotero.disconnect(options(), id);
      ended();
      setEnding(result);
      return result;
    } catch (reason) {
      if (asError(reason).code === "zotero_connection_changed") {
        const why = withKey(say(asError(reason)));
        ended();
        setEnding(null);
        setNotice(why);
      } else setEnding("failed");
      return null;
    }
  }

  function ended() {
    connected(null);
    setStep((step) => step === "choose" ? "connect" : step);
  }

  function stopFor(error: ZoteroError) {
    if (error.code !== "signed_out") return false;
    // The session check reloads the page if the account changed.
    current.current = null;
    notify("Sending to Zotero has stopped. We couldn’t confirm your session.");
    onClose();
    return true;
  }

  function reconnect(why: Notice) {
    setNotice(why);
    setStep("connect");
  }

  /** The server knows no connection any more. After 60 minutes it cannot end a temporary one at Zotero. */
  function lost(why: Notice) {
    const notice = withKey(why);
    connected(null);
    reconnect(notice);
  }

  /** Reads the connection and its collections. `why`: what to say beside them, or if there is no connection. */
  async function check(why: Notice | null = null) {
    setStep("checking");
    setNotice(null);
    pace.current!.go();
    try {
      const { page, list } = await readCollections(pace.current!, (start) => zotero.collections(options(), start));
      if (gone.current) return;
      connected(page);
      setCollections(list.sort((a, b) => a.name.localeCompare(b.name)));
      setCollection((key) => list.some((c) => c.key === key) ? key : "");
      setNotice(why);
      setStep("choose");
    } catch (reason) {
      if (gone.current) return;
      const error = asError(reason);
      if (stopFor(error)) return;
      if (error.code === "zotero_disconnected") {
        lost(why ?? (temporary() ? say(error) : { text: "" }));
      } else if (RECONNECT.has(error.code)) {
        reconnect(withKey(say(error)));
        broken.current = error.connection ?? null;
      } else setNotice(say(error));
    }
  }
  async function finish() {
    markKey(owner(csrf!));
    try {
      const answer = zotero.finish(options()).then((next) => {
        pace.current!.later(next.retry_after * 1000);
        // Also if the window is gone by now, so that it can still end it.
        connected(next);
      });
      finishing.current = answer.catch(() => {});
      await answer;
      if (!gone.current) await check();
    } catch (reason) {
      const error = asError(reason);
      if (gone.current) {
        if (UNSURE.has(error.code)) notify(KEY_LEFT);
        return markKey(null);
      }
      if (stopFor(error)) return;
      if (!UNSURE.has(error.code) || error.code === "zotero_key_may_remain") markKey(null);
      if (error.code === "zotero_key_may_remain") {
        return reconnect({ text: "Zotero wasn’t connected, but a key named OpenKnowledge may be left there. Remove it before you try again.", key: true });
      }
      if (error.code === "zotero_denied" || error.code === "zotero_permissions") return reconnect(say(error));
      // The answer may be lost while the connection is there.
      await check(error.code === "zotero_expired" ? say(error)
        : { text: "The connection to Zotero wasn’t confirmed. If you connect again, first remove any key named OpenKnowledge.", key: true });
    }
  }

  async function connect() {
    const id = known();
    setBusy(true);
    setNotice(null);
    pace.current!.go();
    try {
      if (!await saved()) return setNotice({ text: NOT_SAVED });
      if (gone.current) return;
      const job = disconnecting.current ?? (id !== null && known() === id ? end(id) : null);
      if (job) {
        // Otherwise the person sees what happened and goes on with a second press.
        if (!(await job)?.revoked) return;
        setEnding(null);
      } else if (known() !== id) return await check();
      const { url } = await pace.current!.ask(() => zotero.start(options(), stay, notes));
      if (gone.current) return;
      try {
        sessionStorage.setItem(CHOICE, JSON.stringify({ folder: opening.folder, notes, owner: owner(csrf!) }));
      } catch {
        // The window then offers the whole library.
      }
      location.assign(url);
      // Busy until the page goes. Back from the browser's cache it can be used again.
      await new Promise((resolve) => window.addEventListener("pageshow", resolve, { once: true }));
      sessionStorage.removeItem(CHOICE);
    } catch (reason) {
      const error = asError(reason);
      if (gone.current || stopFor(error)) return;
      if (error.code === "zotero_connected") await check();
      else setNotice(say(error));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setNotice(null);
    const ready = await saved();
    setBusy(false);
    if (gone.current) return;
    if (!ready) return setNotice({ text: NOT_SAVED });
    const chosen = { user: account!.user, folder: opening.folder, collection: collection || null, notes };
    run.current = new ZoteroRun(
      pace.current!,
      async (after, approve) => zotero.batch(options(), { ...chosen, after, approve }),
      redraw,
    );
    setUsername(account!.username);
    setSaves({});
    setStep("send");
    await work((run) => run.resume());
  }

  async function work(job: (run: ZoteroRun) => Promise<void>) {
    const sending = run.current!;
    await job(sending);
    if (gone.current) return;
    const { error } = sending;
    if (error) {
      if (stopFor(error)) return;
      if (RECONNECT.has(error.code)) {
        run.current = null;
        const why = { text: `${MESSAGES[error.code]} Then send again: nothing arrives twice.` };
        if (error.code === "zotero_disconnected") return lost(why);
        broken.current = error.connection ?? null;
        return reconnect(withKey(why));
      }
      if (error.code === "zotero_account_changed" || error.code === "zotero_missing") {
        run.current = null;
        return check(say(error));
      }
    }
    if (sending.done && temporary()) await disconnect();
    else void readSaves(sending);
  }

  /** The server sends oldest first and the library lists newest first, so each page of a send is one place in the list. */
  async function readSaves(sending: ZoteroRun) {
    const size = notes ? 25 : 50;
    const open = sending.results.filter((row) => !inPlace(row) && row.page >= 0).slice(0, SHOWN);
    for (const page of new Set(open.map((row) => row.page))) {
      const offset = Math.max(0, (count ?? 0) - (page + 1) * size - 25);
      const answer = await library.titles({ csrf: csrf!, signal: AbortSignal.timeout(30_000) }, opening.folder, offset).catch(() => null);
      if (gone.current || !answer) return;
      setSaves((saves) => ({ ...saves, ...Object.fromEntries(answer.data.map((save) => [save.paper.id, save])) }));
    }
  }

  async function close() {
    if (ending === "busy") return;
    if (run.current?.active) return pace.current!.halt();
    // What went wrong with ending it was shown once.
    if (temporary() && ending === null) {
      const result = await disconnect();
      if (!result?.revoked || result.remaining) return;
    }
    if (temporary()) connected(null);
    // Said once is enough.
    if (notice?.key) markKey(null);
    onClose();
  }

  const leaving = useRef<number>(undefined);
  const newest = useRef({ options, notify });
  newest.current = { options, notify };
  useEffect(() => {
    window.clearTimeout(leaving.current);
    // A second mount of the same window (StrictMode) goes on.
    if (leaving.current === undefined) {
      if (opening.back === "finish") void finish();
      else void check(opening.back === "cancelled" ? { text: "Zotero wasn’t connected. Nothing was sent." } : null);
    }
    const ask = (event: BeforeUnloadEvent) => {
      if (run.current?.active && !sessionEnded()) event.preventDefault();
    };
    // Without an answer to wait for. In the middle of a batch it would leave its papers unconfirmed.
    const leave = () => {
      if (!temporary() || sessionEnded() || (run.current?.active && pace.current!.waiting === null)) return;
      const { connection } = current.current!;
      current.current = null;
      zotero.disconnect({ ...newest.current.options(), keepalive: true }, connection).catch(() => {});
    };
    window.addEventListener("beforeunload", ask);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("beforeunload", ask);
      window.removeEventListener("pagehide", leave);
      leaving.current = window.setTimeout(async () => {
        gone.current = true;
        pace.current!.halt();
        // The Back button can take the window away while it sends.
        await run.current?.settled();
        // A connection that is just being made ends as soon as it is there.
        await finishing.current;
        await disconnecting.current;
        if (!temporary() || sessionEnded()) return;
        const { connection } = current.current!;
        current.current = null;
        try {
          if ((await zotero.disconnect(newest.current.options(), connection)).revoked) return markKey(null);
        } catch {
          // The key may be left, whatever the reason.
        }
        newest.current.notify(KEY_LEFT);
        markKey(null);
      });
    };
  }, []);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  // A button that goes away leaves the focus in the window.
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active === dialog.current) heading.current?.focus();
  });
  const dismiss = useDismiss(() => void close(), step === "connect" && !account && !busy);

  const waiting = pace.current.waiting;
  const wait = waiting === null ? null : `Waiting until ${clock(waiting)}, then we go on.`;

  return (
    <dialog ref={dialog} aria-labelledby={titleId} {...dismiss}
      onCancel={(event) => {
        // Closing may first have to pause or disconnect.
        if (event.target === event.currentTarget) event.preventDefault();
        dismiss.onCancel(event);
      }}
      onClose={(event) => {
        // The browser closes it by itself on a second Escape.
        if (event.target !== event.currentTarget || !dialog.current || dialog.current.open) return;
        dialog.current.showModal();
        void close();
      }}
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-md p-5 m-auto text-sm text-ink backdrop:bg-black/40 backdrop:backdrop-blur-[1px] [overflow-wrap:anywhere]">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 ref={heading} id={titleId} tabIndex={-1} style={{ outline: "none" }} className="type-h4 text-ink">Send to Zotero</h2>
            <p className="text-xs text-sec mt-0.5">{scope}{folder !== undefined && count !== null && ` · ${count.toLocaleString()}`}</p>
          </div>
          <button type="button" aria-label="Close" onClick={close} className={iconButton}><X className="w-4 h-4" /></button>
        </div>

        {notice?.text && (
          <div role="alert" className="rounded-xl ok-recessed-soft px-3 py-2 text-xs space-y-1">
            <p>{notice.text}</p>
            {notice.key && <KeyLink />}
            <ReportLink reference={notice.reference} />
          </div>
        )}
        {ending && <Ended ending={ending} again={disconnect} others={() => end(null)} />}

        {step === "checking" && (notice
          ? <button className={primary} onClick={() => check()}>Try again</button>
          : <p role="status" className="text-sec">{wait ?? "Checking your Zotero connection…"}</p>)}

        {step === "connect" && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void connect(); }}>
            <p className="text-sec">
              Zotero gives access to your whole personal library, including its files. We send only the papers you
              choose, and never ask for your group libraries.
            </p>
            <Check checked={notes} onChange={setNotes} label="Include my notes">Also asks Zotero for access to your notes.</Check>
            <Check checked={stay} onChange={setStay} label="Stay connected to Zotero">
              We store the access key encrypted until you disconnect. Otherwise we end it after this send. If that takes
              more than 60 minutes, the key stays valid until you remove it in your Zotero settings.
            </Check>
            {count === 0 ? <p>There are no papers to send.</p> : (
              <button disabled={busy} className={`${primary} w-full`}>{busy ? wait ?? "Connecting…" : "Continue to Zotero"}</button>
            )}
          </form>
        )}

        {step === "choose" && account && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sec">
                Connected as <strong className="text-ink">{account.username}</strong>
                {!account.stay_connected && <span className="block text-xs">This connection ends with this send.</span>}
              </p>
              <button type="button" disabled={busy || ending === "busy"} className={`${quiet} shrink-0`}
                onClick={async () => {
                  setNotice(null);
                  await disconnect();
                }}>
                Disconnect
              </button>
            </div>
            {count === 0 ? <p>There are no papers to send.</p> : (
              <>
                <div className="space-y-1">
                  <label htmlFor={selectId} className="block text-xs font-semibold text-ink">Send to</label>
                  <select id={selectId} value={collection} onChange={(event) => setCollection(event.target.value)}
                    className="w-full min-w-0 px-3 py-1.5 rounded-xl ok-recessed ok-field text-sm text-ink">
                    <option value="">My library, no collection</option>
                    {collections.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
                  </select>
                </div>
                <Check checked={notes} onChange={setNotes} label="Include my notes" />
                {notes && !account.notes ? (
                  <div role="status" className="rounded-xl ok-recessed-soft px-3 py-2 text-xs space-y-2">
                    <p>This connection doesn’t cover notes. To send them, connect again and allow notes on Zotero’s page.</p>
                    <button type="button" className={raised} onClick={() => { setStay(account.stay_connected); setNotice(null); setStep("connect"); }}>
                      Connect again
                    </button>
                  </div>
                ) : (
                  <button disabled={busy || ending === "busy" || folder === undefined} className={`${primary} w-full`}>
                    {busy ? "Saving your changes…" : count === null ? "Send" : `Send ${count.toLocaleString()} ${count === 1 ? "paper" : "papers"}`}
                  </button>
                )}
              </>
            )}
          </form>
        )}

        {step === "send" && run.current && (
          <Progress run={run.current} pace={pace.current} wait={wait} total={count} saves={saves} connected={account !== null} username={username}
            collection={collections.find((c) => c.key === collection)?.name ?? null}
            work={(job) => void work(job)} close={close} />
        )}
      </div>
    </dialog>
  );
}

function Ended({ ending, again, others }: { ending: Ending; again: () => Promise<unknown>; others: () => Promise<unknown> }) {
  if (ending === "busy") return <p role="status" className="text-xs text-sec">Disconnecting from Zotero…</p>;
  if (ending !== "failed" && ending.revoked && !ending.remaining) {
    return <p role="status" className="text-xs text-sec">Disconnected from Zotero. What was sent stays there.</p>;
  }
  return (
    <div role="alert" className="rounded-xl ok-recessed-soft px-3 py-2 text-xs space-y-2">
      {ending === "failed" ? (
        <p>We couldn’t confirm that Zotero is disconnected. Try again, or remove the key named OpenKnowledge there.</p>
      ) : !ending.revoked && (
        <p>We removed the connection here, but Zotero didn’t confirm it. The key named OpenKnowledge may still work until you remove it there.</p>
      )}
      {ending !== "failed" && ending.remaining && <p>Zotero is still connected from another browser.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {(ending === "failed" || ending.remaining) && (
          <button type="button" className={raised} onClick={ending === "failed" ? again : others}>{ending === "failed" ? "Try again" : "Disconnect that too"}</button>
        )}
        {(ending === "failed" || !ending.revoked) && <KeyLink />}
      </div>
    </div>
  );
}

type Kind = "sent" | "present" | "skipped" | "failed" | "check";
const KINDS: Record<Kind, string> = {
  sent: "Sent", present: "Already there", skipped: "Skipped", failed: "Failed", check: "To check",
};
const CHECK = new Set(["uncertain", "trashed", "missing", "collision", "ask_add"]);
function kindOf({ state }: Row): Kind {
  if (state === "confirmed") return "sent";
  if (state === "gone") return "skipped";
  if (state === "present" || state === "skipped") return state;
  return CHECK.has(state) ? "check" : "failed";
}

interface Question {
  title: string;
  text: string;
  action?: [Approval["action"], one: string, all: string];
  has: (row: Row) => boolean;
}
const questions = (collection: string | null): Question[] => [
  {
    title: "Is this the right one?",
    text: "We got no answer when we sent these. Zotero has them now. Look at them there, then confirm.",
    action: ["adopt", "Yes, it’s right", "All are right"],
    has: (row) => row.state === "uncertain" && row.version !== 0,
  },
  {
    title: "No answer",
    text: "We got no answer when we sent these, and Zotero doesn’t have them. If you don’t find them there either, send them again.",
    action: ["retry", "Send again", "Send all again"],
    has: (row) => row.state === "uncertain" && row.version === 0,
  },
  {
    title: `Not in “${collection ?? ""}”`,
    text: "These are in your Zotero library, but not in this collection.",
    action: ["add", "Add to it", "Add all to it"],
    has: (row) => row.state === "ask_add",
  },
  { title: "In Zotero’s trash", text: "Restore them in Zotero, then check again.", has: (row) => row.state === "trashed" },
  {
    title: "No longer in Zotero",
    text: "These were sent before and then deleted in Zotero. We don’t send them again.",
    has: (row) => row.state === "missing",
  },
  {
    title: "Something else is there",
    text: "Zotero has a different item in this place. We changed nothing.",
    has: (row) => row.state === "collision",
  },
];

const REASONS: Partial<Record<Row["state"], string>> = {
  denied: "Zotero refused access", conflict: "Changed in Zotero meanwhile", locked: "Zotero was locked",
  rate_limited: "Zotero was busy", unavailable: "Zotero was unavailable", recheck: "Zotero didn’t confirm it",
  gone: "No longer in your library or this folder, so we can’t check it",
};
function reasonOf(row: Row) {
  if (row.state === "skipped") return "Its paper isn’t in place yet";
  if (row.state === "invalid") return row.key ? "Zotero refused it" : "It has no title";
  return REASONS[row.state] ?? "Zotero couldn’t store it";
}

function Progress({ run, pace, wait, total, saves, connected, username, collection, work, close }: {
  run: ZoteroRun; pace: Pace; wait: string | null; total: number | null; saves: Record<string, SavedPaper>;
  /** False once the connection has ended: only a look at the result is left. */
  connected: boolean;
  username: string;
  collection: string | null;
  work: (job: (run: ZoteroRun) => Promise<void>) => void;
  close: () => void;
}) {
  const rows = run.results;
  const papers = rows.filter((row) => !row.note);
  const notes = rows.filter((row) => row.note);
  const open = rows.filter((row) => !inPlace(row));
  const failed = open.filter((row) => !CHECK.has(row.state));
  const { active, error, complete, done } = run;
  const idle = !active && connected;

  let status = "Sending… Keep this page open.";
  if (active) status = pace.stopped ? "Pausing after this batch…" : wait ?? status;
  else if (error) status = MESSAGES[error.code] ?? BUSY;
  else if (!complete) status = "Paused. If you close this, just send again later. Nothing arrives twice.";
  else if (!papers.length) status = "There were no papers to send.";
  else if (done) status = `Done. ${papers.length === 1 ? "The paper is" : `All ${papers.length.toLocaleString()} papers are`} in ${collection ? `“${collection}”` : "your Zotero library"}.`;
  else status = `Finished, but ${open.length === 1 ? "1 item needs" : `${open.length.toLocaleString()} items need`} your attention.`;

  const name = (row: Row) => {
    const title = saves[row.paper]?.paper.title || row.title || `Paper ${row.paper}`;
    return row.note ? `Note on “${title}”` : title;
  };
  /** Tells papers with the same title apart, and notes by how they begin. */
  const more = (row: Row) => {
    const save = saves[row.paper];
    if (!save) return null;
    const { authors, author_count, year, venue, journal } = save.paper;
    const first = authors[0] && authors[0] + ((author_count ?? authors.length) > 1 ? " et al." : "");
    const parts = [first, venue || journal, year, row.note && save.note && `“${save.note.slice(0, 80)}${save.note.length > 80 ? "…" : ""}”`];
    return <span className="block text-mut">{parts.filter(Boolean).join(" · ")}</span>;
  };
  /** The entry in Zotero's web library. Notes open beside their paper. */
  const entry = (row: Row) => {
    if (!row.key || row.version === 0 || row.state === "missing" || !slug(username)) return null;
    const paper = row.note && papers.find(({ paper }) => paper === row.paper)?.key;
    const path = `${row.state === "trashed" ? "trash/" : ""}items/${paper ? `${paper}/note/${row.key}` : row.key}`;
    return (
      <a href={`https://www.zotero.org/${slug(username)}/${path}`} target="_blank" rel="noreferrer"
        aria-label={`Open in Zotero: ${name(row)}`} className={link}>
        Open in Zotero <ExternalLink className="w-3 h-3" aria-hidden="true" />
      </a>
    );
  };
  const kinds = (Object.keys(KINDS) as Kind[]).filter((kind) => kind === "sent" || rows.some((row) => kindOf(row) === kind));
  const known = Math.max(total ?? 0, papers.length);

  return (
    <div className="space-y-4">
      <p role={error ? "alert" : "status"}>{status}</p>
      {!done && known > 0 && (
        <div className="space-y-1">
          <div role="progressbar" aria-label="Papers handled" aria-valuenow={papers.length} aria-valuemin={0} aria-valuemax={known}
            className="h-1.5 rounded-full ok-recessed overflow-hidden">
            <div className="h-full" style={{ width: `${(papers.length / known) * 100}%`, background: "var(--accent-fill)" }} />
          </div>
          <p className="text-xs text-sec">{papers.length.toLocaleString()} of {known.toLocaleString()} papers</p>
        </div>
      )}
      <table className="w-full text-xs">
        <thead className={notes.length ? "text-mut" : "sr-only"}>
          <tr><th scope="col" className="text-left font-normal">Result</th><th scope="col" className="text-right font-normal">Papers</th>
            {notes.length > 0 && <th scope="col" className="text-right font-normal">Notes</th>}</tr>
        </thead>
        <tbody>
          {kinds.map((kind) => (
            <tr key={kind}>
              <th scope="row" className="text-left font-normal text-sec py-0.5">{KINDS[kind]}</th>
              <td className="text-right font-mono-metric">{papers.filter((row) => kindOf(row) === kind).length.toLocaleString()}</td>
              {notes.length > 0 && <td className="text-right font-mono-metric">{notes.filter((row) => kindOf(row) === kind).length.toLocaleString()}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {!active && questions(collection).map(({ title, text, action, has }) => {
        const all = open.filter(has);
        const shown = all.slice(0, SHOWN);
        if (!shown.length) return null;
        return (
          <section key={title} aria-label={title} className="rounded-xl ok-recessed-soft px-3 py-2.5 text-xs space-y-2">
            <h3 className="font-semibold text-ink">{title}</h3>
            <p className="text-sec">{text}</p>
            <ul className="space-y-2">
              {shown.map((row) => (
                <li key={`${row.paper}:${row.note}`} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <span className="min-w-40 flex-1">
                    {name(row)}
                    {more(row)}
                    {row.title && !row.note && row.title !== (saves[row.paper]?.paper.title ?? row.title) && (
                      <span className="block text-sec">In Zotero: “{row.title}”</span>
                    )}
                    {entry(row)}
                  </span>
                  {action && idle && (
                    <button type="button" aria-label={`${action[1]}: ${name(row)}`} style={accent} className="font-semibold hover:underline"
                      onClick={() => work((run) => run.approve([row], action[0]))}>
                      {action[1]}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {all.length > shown.length && <p className="text-sec">And {(all.length - shown.length).toLocaleString()} more after these.</p>}
            {action && idle && shown.length > 1 && (
              <button type="button" className={raised} onClick={() => work((run) => run.approve(shown, action[0]))}>
                {action[2]}
              </button>
            )}
          </section>
        );
      })}
      {!active && failed.length > 0 && (
        <details className="text-xs">
          <summary className="font-semibold">Not sent ({failed.length.toLocaleString()})</summary>
          <ul className="mt-2 space-y-1.5">
            {failed.slice(0, SHOWN).map((row) => (
              <li key={`${row.paper}:${row.note}`}>{name(row)} <span className="text-sec">· {reasonOf(row)}</span>{more(row)}</li>
            ))}
            {failed.length > SHOWN && <li className="text-sec">And {(failed.length - SHOWN).toLocaleString()} more.</li>}
          </ul>
        </details>
      )}
      {!active && open.some((row) => CHECK.has(row.state)) && (
        <a href={LIBRARY_AT_ZOTERO} target="_blank" rel="noreferrer" className={`${link} text-xs`}>
          Open your Zotero library <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      )}

      <div className="flex flex-wrap gap-2">
        {active ? (
          <button type="button" disabled={pace.stopped} className={quiet} onClick={() => pace.halt()}>Pause</button>
        ) : (
          <>
            {connected && !complete && error?.code !== "folder_not_found" && (
              <button type="button" className={primary} onClick={() => work((run) => run.resume())}>Continue</button>
            )}
            {connected && complete && open.some((row) => row.state !== "gone") && (
              <button type="button" className={quiet} onClick={() => work((run) => run.recheck())}>Check again</button>
            )}
            <button type="button" className={complete ? primary : quiet} onClick={close}>{complete ? "Finish" : "Close"}</button>
          </>
        )}
      </div>
    </div>
  );
}
