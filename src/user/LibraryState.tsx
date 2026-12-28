import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  library, LibraryError, PAGE, type Colour, type ExportFormat, type Folder, type SavedPaper, type SavedPapers,
  type SavedSearch,
} from "../api/library";
import type { SearchRequest } from "../api/types";
import { useDismiss } from "../components/overlay";
import { ReportLink } from "../feedback/Feedback";
import { sleep, WriteQueue, type QueueState } from "./queue";
import { sessionEnded, setSignOutGuard, useAccount } from "./Session";

export type LibraryStatus = "loading" | "ready" | "signed-out" | "unavailable" | "error";
type Page = { folder: string | null; offset: number; q: string; data: SavedPaper[]; total: number; loading: boolean };
type Ask = { id: string; text: string; confirm: string; note: string; answer: (yes: boolean) => void };

/** A note the server has not confirmed. `trouble`: why it was refused. `gone`: its paper is no longer saved. */
export type Draft = { saved: SavedPaper; text: string; trouble?: LibraryError; gone: boolean };

/**
 * What an edit of a note builds on. `base`: the server's text it started from, not one that was read since.
 * `lost`: texts whose answer got lost, so that they may be stored. `gone`: the refusal, once the paper is no
 * longer saved. `restore`: the person chose to save it again.
 */
type Edit = { base: string; lost: Set<string>; gone: LibraryError | null; restore: boolean };

/** What is known of a saved paper. One that was just saved has no more than this until the server answers. */
type Kept = Pick<SavedPaper, "note" | "folders"> & Partial<SavedPaper>;

/** Known saved state per paper: the saved paper, true if saved but not loaded, false if not saved. */
type Known = Record<string, Kept | boolean>;

const titleOf = (saved: SavedPaper) => saved.paper.title || "Untitled paper";
const FOLDER_EXISTS = "You already have a folder with that name.";
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function insert<T>(list: T[], index: number, item: T) {
  const next = [...list];
  next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
  return next;
}

function useLibraryState(csrf: string | null, notify: (message: string) => void) {
  const { sessionReady, accountsAvailable, signIn } = useAccount();
  const [status, setStatus] = useState<LibraryStatus>("loading");
  const [error, setError] = useState<Pick<LibraryError, "message" | "reference">>({ message: "" });
  const [folders, setFolders] = useState<Folder[]>([]);
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState<Page>({ folder: null, offset: 0, q: "", data: [], total: 0, loading: true });
  const [known, setKnown] = useState<Known>({});
  const [ask, setAsk] = useState<Ask | null>(null);
  const [writes, setWrites] = useState<QueueState>({ pending: new Set(), stopped: [], reason: null });
  // Ends every request and change of this account when it signs out or the page goes.
  const life = useRef(new AbortController());
  const pageRequest = useRef<AbortController>(undefined);
  const asked = useRef(new Set<string>());
  const lookups = useRef<string[]>([]);
  // True while lookups run, one request after another.
  const looking = useRef(false);
  // Reloads asked for while one runs become one more, not one each.
  const reloading = useRef<"idle" | "running" | "again">("idle");
  // Notes typed but not handed to the queue yet.
  const typing = useRef(new Set<string>());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // The same drafts for callbacks, which outlive a render.
  const draftsNow = useRef(drafts);
  const edits = useRef(new Map<string, Edit>());
  // Set once the person chose to sign out, so the browser does not ask again.
  const leaving = useRef(false);
  // True after the library was read once.
  const loaded = useRef(false);
  // Callbacks of the queue outlive a render: they reload through the newest one.
  const latest = useRef<typeof refresh>(async () => {});
  const latestTakeOut = useRef<typeof takeOut>(undefined);
  // The question on screen. The next one waits for its answer.
  const asking = useRef<Promise<unknown>>(Promise.resolve());
  // The library page is read again after changes that were stuck while it was read.
  const stale = useRef(false);
  const [foldersRead, setFoldersRead] = useState(false);
  const foldersNow = useRef(false);
  // The last refusal, shown in an open folder panel, which may cover the page's message.
  const [refusal, setRefusal] = useState("");
  // Cancels the account's work a moment after unmounting, so a remount (StrictMode) keeps it.
  const ending = useRef<number>(undefined);
  const queue = useRef<WriteQueue>(null);
  queue.current ??= new WriteQueue(life.current.signal, setWrites, (error) => {
    if (error.kind === "unavailable") setStatus("unavailable");
    if (error.kind === "missing") void latest.current();
    setRefusal(error.message);
    notify(error.message);
  });
  const writer = queue.current;
  const unsaved = () => writer.busy || typing.current.size > 0 || Object.keys(draftsNow.current).length > 0;

  const options = (signal = life.current.signal) => {
    // Another account may own the cookie now: nothing more is read or sent for this one.
    if (sessionEnded()) throw new LibraryError("signed-out", "Your session has ended. Sign in again to use your library.");
    return { signal, csrf: csrf! };
  };
  const count = (change: number) => setTotal((total) => total === null ? null : total + change);

  useEffect(() => {
    window.clearTimeout(ending.current);
    const leave = (event: BeforeUnloadEvent) => {
      if (!leaving.current && unsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    setSignOutGuard(async () => {
      if (unsaved()) await Promise.race([writer.settled(), new Promise((resolve) => setTimeout(resolve, 3000))]);
      leaving.current = !unsaved()
        || await confirm("Some library changes aren’t saved yet and will be lost. Sign out anyway?", "Sign out");
      return leaving.current;
    }, unsaved);
    return () => {
      ending.current = window.setTimeout(() => life.current.abort(), 0);
      window.removeEventListener("beforeunload", leave);
      setSignOutGuard(null);
    };
  }, []);

  function fail(reason: unknown) {
    if (life.current.signal.aborted) return;
    const error = reason instanceof LibraryError ? reason : null;
    if (error?.kind === "unavailable") setStatus("unavailable");
    // The folder was deleted elsewhere.
    if (error?.kind === "missing") void latest.current(null);
    notify(error?.message ?? "Something went wrong in the library. Try again.");
  }

  function keep(id: string, draft: Draft | null) {
    const { [id]: _, ...others } = draftsNow.current;
    draftsNow.current = draft ? { ...others, [id]: draft } : others;
    setDrafts(draftsNow.current);
  }

  function remember(papers: SavedPaper[]) {
    setKnown((known) => ({ ...known, ...Object.fromEntries(papers.map((saved) => [saved.paper.id, saved])) }));
  }

  /**
   * Reads wait for the changes before them, and an answer that overlapped a new change is
   * read again, so that a list never brings back what was just deleted.
   */
  async function read<T>(signal: AbortSignal, get: () => Promise<T>): Promise<T | null> {
    for (;;) {
      await writer.settled();
      if (signal.aborted) return null;
      // Over changes that did not go through, a list would show them undone.
      if (writer.halted && loaded.current) {
        notify("Some library changes aren’t saved yet. Select Try again first.");
        return null;
      }
      const before = writer.added;
      const answer = await get();
      if (signal.aborted) return null;
      if (writer.added === before) return answer;
    }
  }

  async function loadPage(folder: string | null, offset: number, q = page.q) {
    pageRequest.current?.abort();
    const request = new AbortController();
    pageRequest.current = request;
    setPage((page) => ({ ...page, loading: true }));
    const signal = AbortSignal.any([life.current.signal, request.signal]);
    let answer: SavedPapers | null;
    try {
      answer = await read(signal, () => library.papers(options(signal), folder, offset, q));
    } catch (reason) {
      if (signal.aborted) return;
      setPage((page) => ({ ...page, loading: false }));
      throw reason;
    }
    if (signal.aborted) return;
    if (!answer) return setPage((page) => ({ ...page, loading: false }));
    setPage({ folder, offset, q, data: answer.data, total: answer.meta.total, loading: false });
    if (folder === null && !q) setTotal(answer.meta.total);
    remember(answer.data);
  }

  async function refresh(shown = page.folder) {
    const signal = life.current.signal;
    try {
      const lists = await read(signal, () => Promise.all([library.folders(options()), library.searches(options())]));
      if (!lists) return;
      const [folderList, searchList] = lists;
      foldersNow.current = true;
      setFolders(folderList.data);
      setFoldersRead(true);
      setSearches(searchList.data);
      const folder = folderList.data.some((f) => f.id === shown) ? shown : null;
      await loadPage(folder, folder === page.folder ? page.offset : 0);
      if (signal.aborted) return;
      loaded.current = true;
      stale.current = writer.halted;
      setStatus("ready");
    } catch (reason) {
      if (signal.aborted) return;
      const error = reason instanceof LibraryError ? reason : null;
      setStatus(error?.kind === "unavailable" ? "unavailable" : "error");
      setError(error ?? { message: "The library is temporarily unavailable. Try again in a moment." });
    }
  }

  latest.current = refresh;

  /** Called when the library page opens. */
  function open() {
    if (csrf) void refresh();
  }

  /** Asks which papers are saved, once per paper. Buttons shown together share one request. */
  function check(id: string) {
    if (!csrf || asked.current.has(id)) return;
    asked.current.add(id);
    lookups.current.push(id);
    if (!looking.current) {
      looking.current = true;
      setTimeout(lookup, 0);
    }
  }

  /** After a refused change: what was shown of this paper may be wrong. */
  function recheck(id: string) {
    asked.current.delete(id);
    setKnown(({ [id]: _, ...others }) => others);
    check(id);
  }

  /** Reads what a folder panel needs and does not have yet. False if that failed. */
  async function readFolders(id: string) {
    setRefusal("");
    try {
      await Promise.all([loadFolders(), loadPaper(id)]);
      return true;
    } catch (reason) {
      if (reason instanceof LibraryError && reason.kind === "unavailable") setStatus("unavailable");
      return false;
    }
  }

  /** Does not wait for changes on their way: until the folders are read, none of them can be one of a folder. */
  async function loadFolders() {
    if (foldersNow.current) return;
    const { data } = await library.folders(options());
    // The library page may have read them meanwhile, and they may have changed since.
    if (life.current.signal.aborted || foldersNow.current) return;
    foldersNow.current = true;
    setFolders(data);
    setFoldersRead(true);
  }

  /**
   * Saving a saved paper again changes nothing and answers with its folders. It takes its turn in the queue,
   * so that it cannot bring back a paper that is being removed.
   */
  function loadPaper(id: string) {
    if (known[id] !== true || writes.pending.has(`paper:${id}`)) return;
    if (writer.halted) throw new Error("The queue waits for Try again.");
    return new Promise<void>((resolve, reject) => writer.add({
      key: `open:${id}`,
      label: "opening a saved paper",
      // Nothing is lost if this fails, so it does not stop the queue.
      run: async (signal) => {
        try {
          return await library.save(options(signal), id);
        } catch (reason) {
          return reason;
        }
      },
      done: (value) => {
        if (value instanceof Error) return reject(value);
        setKnown((known) => known[id] === true ? { ...known, [id]: value as SavedPaper } : known);
        resolve();
      },
    }));
  }

  /** One request at a time, since the server reads one body per client and refuses the rest. */
  async function lookup() {
    const signal = life.current.signal;
    let busy = 0;
    while (lookups.current.length && !signal.aborted) {
      const ids = lookups.current.splice(0, 100);
      try {
        const saved = new Set((await library.saved(options(), ids)).ids);
        setKnown((known) => ({ ...Object.fromEntries(ids.map((id) => [id, saved.has(id)])), ...known }));
        busy = 0;
      } catch (reason) {
        const error = reason instanceof LibraryError ? reason : null;
        if (error?.kind === "busy" && busy < 3 && !signal.aborted) {
          busy += 1;
          lookups.current.unshift(...ids);
          await new Promise((resolve) => setTimeout(resolve, Math.min(error.wait ?? 1000 * busy, 10_000)));
          continue;
        }
        // The button still saves; it only cannot show the saved state yet.
        for (const id of ids) asked.current.delete(id);
        if (error?.kind === "unavailable") setStatus("unavailable");
      }
    }
    looking.current = false;
  }

  /** Reads the library again once, however many saves ask for it while it is read. */
  async function reload() {
    if (reloading.current !== "idle") {
      reloading.current = "again";
      return;
    }
    // Read through a call: a save may ask again while the library is read.
    const askedAgain = () => reloading.current === "again";
    do {
      reloading.current = "running";
      await latest.current();
    } while (askedAgain() && !life.current.signal.aborted);
    reloading.current = "idle";
  }

  function confirm(text: string, confirm: string, note = "") {
    const answer = asking.current.then(() =>
      new Promise<boolean>((answer) => setAsk({ id: crypto.randomUUID(), text, confirm, note, answer })));
    asking.current = answer;
    return answer;
  }

  function countIn(folderIds: string[], change: number) {
    setFolders((folders) => folders.map((f) => folderIds.includes(f.id) ? { ...f, paper_count: f.paper_count + change } : f));
  }

  /** The note as the server has it. */
  function setStored(id: string, note: string) {
    setKnown((known) => typeof known[id] === "object" ? { ...known, [id]: { ...known[id], note } } : known);
    setPage((page) => ({ ...page, data: page.data.map((s) => s.paper.id === id ? { ...s, note } : s) }));
  }

  /**
   * Nothing is saved without an account, and the visitor is told so, in the sign-in window if it opens. `paper` is
   * selected after the sign-in.
   */
  function signedIn(what: string, paper?: string) {
    if (csrf) return true;
    if (!sessionReady || !accountsAvailable) {
      notify(`Saving ${what} isn’t available here. Nothing was saved.`);
    } else {
      signIn(`Sign in to save ${what}. Nothing was saved.`, paper);
    }
    return false;
  }

  /** False if nothing was saved because nobody is signed in. */
  function save(id: string) {
    const before = known[id];
    if (!signedIn("papers", id)) return false;
    if (before) return true;
    // A new paper is in no folder yet, so it can be filed before the server confirms it.
    setKnown((known) => ({ ...known, [id]: before === false ? { note: "", folders: [] } : true }));
    // Unknown after a failed lookup: it may be saved already, so the count is read again.
    if (before === false) count(1);
    writer.add({
      key: `paper:${id}`,
      label: "saving a paper",
      adds: `paper:${id}`,
      run: (signal) => library.save(options(signal), id),
      done: (value) => {
        const saved = value as SavedPaper;
        setKnown((known) => {
          const kept = known[id];
          // It may be removed again, or filed, while it was on its way.
          if (kept === false) return known;
          const folders = typeof kept === "object" ? [...new Set([...saved.folders, ...kept.folders])] : saved.folders;
          return { ...known, [id]: { ...saved, folders } };
        });
        setPage((page) => page.folder === null && page.offset === 0 && !page.q && !page.data.some((s) => s.paper.id === id)
          ? { ...page, data: [saved, ...page.data].slice(0, PAGE), total: page.total + 1 }
          : page);
        if (before === undefined && loaded.current) void reload();
      },
      undo: () => {
        setKnown((known) => ({ ...known, [id]: false }));
        if (before === false) count(-1);
      },
    });
    return true;
  }

  /** When the last paper of a later page goes, the page before it is shown. */
  function back(going: SavedPaper | undefined) {
    if (going && page.offset > 0 && page.data.length === 1) void loadPage(page.folder, Math.max(0, page.offset - PAGE)).catch(fail);
  }

  /** Gone at once; back with a message if the server refuses. False if the person kept it. */
  async function remove(id: string) {
    const saved = known[id];
    const note = typeof saved === "object" ? saved.note : null;
    const noted = note !== "" || !!draftsNow.current[id]?.text;
    if (noted && !(await confirm(
      note === null ? "Remove this paper and any note on it from your library?" : "Remove this paper and its note from your library?",
      "Remove",
    ))) return false;
    latestTakeOut.current!(id, noted);
    return true;
  }

  function takeOut(id: string, discardNote: boolean) {
    const saved = known[id];
    const index = page.data.findIndex((s) => s.paper.id === id);
    const shown = page.data[index];
    const inFolders = typeof saved === "object" ? saved.folders : [];
    setPage((page) => ({ ...page, data: page.data.filter((s) => s.paper.id !== id), total: page.total - (shown ? 1 : 0) }));
    back(shown);
    count(-1);
    countIn(inFolders, -1);
    setKnown((known) => ({ ...known, [id]: false }));
    writer.add({
      key: `paper:${id}`,
      label: shown ? `removing “${titleOf(shown)}”` : "removing a paper",
      run: async (signal) => {
        try {
          await library.remove(options(signal), id, discardNote);
        } catch (reason) {
          if (!(reason instanceof LibraryError) || reason.kind !== "has-note") throw reason;
          // Saving a saved paper again changes nothing and answers with its note.
          return library.save(options(signal), id);
        }
      },
      done: (value) => {
        if (value) return void askAgain(value as SavedPaper);
        keep(id, null);
        notify("Removed from your library.");
        // Its folders were not known, so their counts are read again.
        if (typeof saved !== "object" && loaded.current) void reload();
      },
      undo,
    });
    function undo() {
      if (shown) setPage((page) => page.data.some((s) => s.paper.id === id) ? page
        : { ...page, data: insert(page.data, index, shown), total: page.total + 1 });
      count(1);
      countIn(inFolders, 1);
      setKnown((known) => ({ ...known, [id]: saved ?? true }));
    }
    /** The note was added elsewhere, so the person has not seen it yet. */
    async function askAgain({ note }: SavedPaper) {
      undo();
      setStored(id, note);
      if (!note || await confirm("This paper got a note elsewhere. Remove the paper and this note from your library?", "Remove", note)) {
        latestTakeOut.current!(id, !!note);
      }
    }
  }

  latestTakeOut.current = takeOut;

  /** Called when a note is opened for editing. An unsaved one goes on from where it started. */
  function editNote({ paper, note }: SavedPaper) {
    if (!draftsNow.current[paper.id]) edits.current.set(paper.id, { base: note, lost: new Set(), gone: null, restore: false });
  }

  /** While the person has to choose what happens to a refused note, further typing only changes the draft. */
  function setNote(saved: SavedPaper, text: string) {
    const draft = draftsNow.current[saved.paper.id];
    if (draft?.trouble && (draft.gone || draft.trouble.kind === "note-changed")) keep(saved.paper.id, { ...draft, text });
    else sendNote(saved, text);
  }

  /** The draft stays until the server confirmed it. Only the newest waiting edit is sent. */
  function sendNote(saved: SavedPaper, text: string) {
    const id = saved.paper.id;
    const edit = edits.current.get(id)!;
    keep(id, { saved, text, gone: !!edit.gone });
    writer.add({
      key: `note:${id}`,
      merge: true,
      label: `the note on “${titleOf(saved)}”`,
      run: async (signal) => {
        if (edit.gone) {
          if (!edit.restore) throw edit.gone;
          remember([await library.save(options(signal), id)]);
          edit.gone = null;
          edit.restore = false;
          edit.base = "";
          if (loaded.current) void reload();
        }
        for (;;) {
          try {
            return await library.note(options(signal), id, text, edit.base);
          } catch (reason) {
            if (!(reason instanceof LibraryError)) throw reason;
            if (reason.kind === "network" || reason.kind === "outage") edit.lost.add(text);
            if (reason.stored === undefined) throw reason;
            const own = edit.lost.has(reason.stored);
            // The server said what is stored, so no answer is open any more.
            edit.lost.clear();
            if (!own) throw reason;
            edit.base = reason.stored;
          }
        }
      },
      done: (value) => {
        const { note } = value as SavedPaper;
        edit.base = note;
        edit.lost.clear();
        setStored(id, note);
        if (draftsNow.current[id]?.text === text) keep(id, null);
      },
      undo: (error) => {
        edit.restore = false;
        if (error.kind === "not-saved") {
          edit.gone = error;
          setKnown((known) => ({ ...known, [id]: false }));
        }
        if (error.stored !== undefined) setStored(id, error.stored);
        const draft = draftsNow.current[id];
        // If the text is another one, a newer edit is still to be sent.
        if (draft?.text !== text) return;
        // Of an erased note whose paper is gone, nothing is left to save.
        if (edit.gone && !text) discardNote(id);
        else keep(id, { ...draft, trouble: error, gone: !!edit.gone });
      },
    });
  }

  /** Sends a refused note again. If it was changed elsewhere, it now replaces the text that was shown. */
  function resendNote(id: string) {
    const draft = draftsNow.current[id];
    if (!draft?.trouble) return;
    const edit = edits.current.get(id)!;
    if (draft.trouble.stored !== undefined) edit.base = draft.trouble.stored;
    edit.restore = draft.gone;
    sendNote(draft.saved, draft.text);
  }

  function discardNote(id: string) {
    const gone = draftsNow.current[id]?.gone;
    keep(id, null);
    if (!gone) return;
    setPage((page) => ({ ...page, data: page.data.filter((s) => s.paper.id !== id) }));
    void reload();
  }

  /** A note being typed counts as unsaved until it is handed to the queue. */
  function drafting(key: string, open: boolean) {
    if (open) typing.current.add(key);
    else typing.current.delete(key);
  }

  function file(id: string, folder: string, inside: boolean) {
    const kept = known[id];
    if (typeof kept !== "object") return;
    setRefusal("");
    const change = <T extends Kept>(paper: T) =>
      ({ ...paper, folders: [...paper.folders.filter((f) => f !== folder), ...(inside ? [folder] : [])] });
    const shown = page.data.find((s) => s.paper.id === id);
    if (shown && page.folder === folder && !inside) {
      setPage((page) => ({ ...page, data: page.data.filter((s) => s.paper.id !== id), total: page.total - 1 }));
      back(shown);
    }
    setPage((page) => ({ ...page, data: page.data.map((s) => s.paper.id === id ? change(s) : s) }));
    setKnown((known) => typeof known[id] === "object" ? { ...known, [id]: change(known[id]) } : known);
    countIn([folder], inside ? 1 : -1);
    writer.add({
      key: `folders:${id}`,
      label: `the folders of ${kept.paper ? `“${kept.paper.title || "Untitled paper"}”` : "a paper"}`,
      needs: [`paper:${id}`, `folder:${folder}`],
      run: (signal) => library.file(options(signal), folder, id, inside),
      // A later change may have gone through, so the server's state is read again.
      undo: () => {
        recheck(id);
        if (loaded.current) void latest.current();
      },
    });
  }

  /** Puts `paper` into the new folder, if given. Answers with what is wrong, if anything. */
  function createFolder(name: string, colour: Colour, paper?: string) {
    if (folders.some((f) => sameName(f.name, name))) return FOLDER_EXISTS;
    setRefusal("");
    const id = crypto.randomUUID();
    setFolders((folders) => [...folders, { id, name, colour, paper_count: 0, created_at: new Date().toISOString() }]);
    writer.add({
      key: `folder:${id}`,
      label: `the folder “${name}”`,
      adds: `folder:${id}`,
      run: (signal) => library.createFolder(options(signal), id, name, colour),
      done: () => notify("Folder added."),
      undo: () => {
        setFolders((folders) => folders.filter((f) => f.id !== id));
        void latest.current();
      },
    });
    if (paper) file(paper, id, true);
    return null;
  }

  function changeFolder(folder: Folder, change: { name?: string; colour?: Colour }) {
    if (change.name !== undefined && folders.some((f) => f.id !== folder.id && sameName(f.name, change.name!))) return FOLDER_EXISTS;
    if (change.name === undefined && change.colour === undefined) return null;
    setFolders((folders) => folders.map((f) => f.id === folder.id ? { ...f, ...change } : f));
    writer.add({
      key: `folder:${folder.id}`,
      label: `the folder “${change.name ?? folder.name}”`,
      run: (signal) => library.changeFolder(options(signal), folder.id, change),
      undo: () => void latest.current(),
    });
    return null;
  }

  async function deleteFolder(folder: Folder) {
    const papers = folder.paper_count === 1 ? "The paper in it stays" : "Papers in it stay";
    if (!(await confirm(`Delete the folder “${folder.name}”? ${papers} saved in your library.`, "Delete folder"))) return false;
    setFolders((folders) => folders.filter((f) => f.id !== folder.id));
    const strip = (saved: SavedPaper) => ({ ...saved, folders: saved.folders.filter((f) => f !== folder.id) });
    setPage((page) => ({ ...page, data: page.data.map(strip) }));
    writer.add({
      key: `folder:${folder.id}`,
      label: `deleting the folder “${folder.name}”`,
      run: (signal) => library.deleteFolder(options(signal), folder.id),
      done: () => notify("Folder deleted. Its papers stay saved."),
      undo: () => void latest.current(),
    });
    if (page.folder === folder.id) void loadPage(null, 0).catch(fail);
    return true;
  }

  function saveSearch(name: string, request: SearchRequest) {
    if (!signedIn("searches")) return;
    const id = crypto.randomUUID();
    setSearches((searches) => [{ id, name, request, created_at: new Date().toISOString() }, ...searches]);
    writer.add({
      key: `search:${id}`,
      label: `the saved search “${name}”`,
      run: (signal) => library.saveSearch(options(signal), id, name, request),
      done: () => notify("Search saved to your library."),
      undo: () => setSearches((searches) => searches.filter((s) => s.id !== id)),
    });
  }

  function deleteSearch(search: SavedSearch) {
    const index = searches.findIndex((s) => s.id === search.id);
    setSearches((searches) => searches.filter((s) => s.id !== search.id));
    writer.add({
      key: `search:${search.id}`,
      label: `deleting the saved search “${search.name}”`,
      run: (signal) => library.deleteSearch(options(signal), search.id),
      done: () => notify("Search deleted."),
      undo: () => setSearches((searches) => insert(searches, index, search)),
    });
  }

  /** One export runs at a time on a server, so a busy answer is waited out a few times. */
  async function exported(format: ExportFormat, folder: string | null, notes: boolean, tries = 3) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await library.export(options(), format, folder, notes);
      } catch (reason) {
        if (!(reason instanceof LibraryError) || reason.kind !== "busy" || attempt >= tries || life.current.signal.aborted) throw reason;
        await sleep(Math.min(reason.wait ?? 5000, 10_000), life.current.signal);
        if (life.current.signal.aborted) throw reason;
      }
    }
  }

  async function download(format: ExportFormat, folder: string | null, notes: boolean) {
    try {
      await writer.settled();
      if (writer.halted) return notify("Some library changes aren’t saved yet. Select Try again before exporting.");
      const { blob, name } = await exported(format, folder, notes);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      // The browser may read the file after the click returns.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      fail(reason);
    }
  }

  /** Waits for changes on their way. False if some are not saved. */
  async function saved() {
    await writer.settled();
    return !unsaved();
  }

  let shown: LibraryStatus = status;
  if (!sessionReady) shown = "loading";
  else if (!accountsAvailable) shown = "unavailable";
  else if (!csrf) shown = "signed-out";

  return {
    status: shown, error, folders, searches, total, page, known, writes, ask, setAsk, drafts, drafting,
    refusal, foldersRead, readFolders,
    open, refresh: () => { setStatus("loading"); void refresh(); },
    loadPage: (folder: string | null, offset: number, q?: string) => void loadPage(folder, offset, q).catch(fail),
    resume: () => {
      writer.resume();
      if (stale.current) void latest.current();
    },
    check, save, remove, editNote, setNote, resendNote, discardNote, file, createFolder, changeFolder, deleteFolder, saveSearch, deleteSearch, download, saved, notify,
  };
}

type Library = ReturnType<typeof useLibraryState>;
const LibraryContext = createContext<Library | null>(null);

function Provider({ csrf, notify, children }: { csrf: string | null; notify: (message: string) => void; children: React.ReactNode }) {
  const value = useLibraryState(csrf, notify);
  const { stopped, reason } = value.writes;
  return (
    <LibraryContext.Provider value={value}>
      {children}
      {stopped.length > 0 && (
        <div role="alert" id="lib-unsaved" className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 ok-float rounded-2xl px-4 py-3 w-max max-w-[calc(100vw-2rem)] flex flex-wrap items-center gap-3 text-xs text-ink [overflow-wrap:anywhere]">
          <span className="min-w-48 flex-1">
            Not saved: {stopped.slice(0, 2).map((s) => s.label).join(", ")}
            {stopped.length > 2 && ` and ${stopped.length - 2} more`}. {reason?.message}
          </span>
          <ReportLink reference={reason?.reference} />
          {reason?.kind !== "signed-out" && (
            <TryAgain />
          )}
        </div>
      )}
      {value.ask && <Confirm key={value.ask.id} ask={value.ask} close={() => value.setAsk(null)} />}
    </LibraryContext.Provider>
  );
}

/**
 * One library per session: a new session starts empty, and answers for the old one are dropped.
 * Signing in where no one was signed in keeps the page as it is, since nothing private is in it.
 */
export function LibraryProvider({ notify, children }: { notify: (message: string) => void; children: React.ReactNode }) {
  const { csrf } = useAccount();
  const session = useRef({ csrf, count: 0 });
  if (session.current.csrf !== csrf) {
    session.current = { csrf, count: session.current.count + (session.current.csrf === null ? 0 : 1) };
  }
  return <Provider key={session.current.count} csrf={csrf} notify={notify}>{children}</Provider>;
}

export function useLibrary() {
  return useContext(LibraryContext)!;
}

/** The button goes away with its message, so the focus returns to where it came from. */
function TryAgain() {
  const { resume } = useLibrary();
  const from = useRef<Element>(null);
  return (
    <button onFocus={(event) => { from.current = event.relatedTarget; }}
      onClick={() => {
        resume();
        if (from.current instanceof HTMLElement) from.current.focus();
      }}
      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[var(--accent-fill)]">
      Try again
    </button>
  );
}

/**
 * The library's notices inside a dialog or panel, which covers the page's: what the last library action said, and
 * changes the server has not confirmed, with Try again. People always see whether a change was saved.
 */
export function LibraryNotice({ notice }: { notice: string }) {
  const { writes } = useLibrary();
  const stopped = writes.stopped.length;
  if (!stopped && !notice) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl ok-recessed-soft px-3 py-2 text-xs text-ink">
      <span>
        {stopped ? `${stopped === 1 ? "1 library change isn’t" : `${stopped.toLocaleString()} library changes aren’t`} saved yet. ${writes.reason?.message ?? ""}` : notice}
      </span>
      <ReportLink reference={writes.reason?.reference} />
      {stopped > 0 && writes.reason?.kind !== "signed-out" && <TryAgain />}
    </div>
  );
}

/** Scrolls if it is long, also with the keyboard. */
export function StoredNote({ note }: { note: string }) {
  return (
    <div className="space-y-1 text-xs">
      <p className="font-semibold text-sec">Stored note</p>
      <p tabIndex={0} role="group" aria-label="Stored note"
        className="max-h-40 overflow-y-auto rounded-xl ok-recessed-soft p-2.5 text-sec whitespace-pre-wrap [overflow-wrap:anywhere]">
        {note || "Empty"}
      </p>
    </div>
  );
}

function Confirm({ ask, close }: { ask: Ask; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // The browser would choose a note that is shown.
    cancel.current!.focus();
    return () => element.close();
  }, []);
  function answer(yes: boolean) {
    ask.answer(yes);
    close();
  }
  const dismiss = useDismiss(() => answer(false));
  return (
    <dialog ref={dialog} role="alertdialog" aria-labelledby="confirm-text" {...dismiss}
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-sm p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px] [overflow-wrap:anywhere]">
      <p id="confirm-text" className="text-sm text-ink">{ask.text}</p>
      {ask.note && <StoredNote note={ask.note} />}
      <div className="flex justify-end gap-2">
        <button ref={cancel} onClick={() => answer(false)} className="px-3.5 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec">Cancel</button>
        <button onClick={() => answer(true)} className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#a35f70]">{ask.confirm}</button>
      </div>
    </dialog>
  );
}
