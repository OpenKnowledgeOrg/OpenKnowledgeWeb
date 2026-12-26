import { CloudUpload, FileUp, X } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Busy, NotAvailable, RESOLVE_BATCH, resolveReferences, SearchError } from "../api/client";
import type { Paper, Resolution } from "../api/types";
import { type BibProblem, decode, parseBibtex, TooLarge } from "./parse";
import { type BibReference, bibReference } from "./references";
import { useLibrary } from "../user/LibraryState";
import { SaveButton } from "../user/SaveButton";

// Larger lists take long to check: the server takes 12 batches in a row, then 20 a minute.
const MAX_REFERENCES = 500;
const MAX_BYTES = 10 * 1024 * 1024;
// One list at a time is matched for everyone, so a busy answer can come a few times in a row.
const BUSY_RETRIES = 10;
// Problems listed, the rest only counted.
const MAX_PROBLEMS = 100;
// After a failed batch, one more try after a pause; a second failure ends the import.
const FAILURE_PAUSE = 5;
// Characters of a title shown.
const MAX_TITLE = 300;

interface Row extends BibReference {
  result?: Resolution | undefined;
  /** Why it was not checked. */
  skipped?: string;
}

interface Import {
  name: string;
  rows: Row[];
  problems: BibProblem[];
  legacy: boolean;
  /** References sent for matching, and how many of them have been. */
  queued: number;
  checked: number;
  waiting?: number | undefined;
  /** The wait is for another try after a failed batch, not for a busy server. */
  retrying?: boolean | undefined;
  done: boolean;
  error?: string | undefined;
}

const button = "px-3.5 py-1.5 rounded-xl text-xs font-semibold";
const link = "hover:underline text-[var(--accent-primary-text)]";
const save = "shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg ok-recessed text-[11px] font-semibold text-sec disabled:opacity-60";

function paperUrl(paper: Paper) {
  return `${import.meta.env.BASE_URL}#q=${encodeURIComponent(`corpusid:${paper.id}`)}`;
}

function PaperLink({ paper }: { paper: Paper }) {
  const first = paper.authors?.[0];
  return (
    <a href={paperUrl(paper)} target="_blank" rel="noopener" className={link}>
      {paper.title || "Untitled paper"}
      <span className="text-mut"> · {[paper.year ?? "year unknown", first].filter(Boolean).join(" · ")}</span>
    </a>
  );
}

function Entry({ row, children }: { row: Row; children?: ReactNode }) {
  return (
    <li className="py-2 space-y-1 border-t ok-divider first:border-t-0">
      <div className="text-ink">{row.title.length > MAX_TITLE ? `${row.title.slice(0, MAX_TITLE)}…` : row.title || "No title"}</div>
      <div className="text-mut">
        <span className="font-mono-metric">{row.entry.key}</span>
        {row.authors && ` · ${row.authors}`}
        {row.year && ` · ${row.year}`}
      </div>
      {children}
    </li>
  );
}

const BY = { doi: "by DOI", arxiv: "by arXiv ID", title: "by title, year and first author" };

function Group({ title, count, open, children }: { title: string; count: number; open?: boolean; children: ReactNode }) {
  if (!count) return null;
  return (
    <details open={open} className="rounded-xl ok-recessed-soft px-3 py-2">
      <summary className="cursor-pointer type-h6 text-sec">
        {title} <span className="font-mono-metric">{count.toLocaleString()}</span>
      </summary>
      <ul className="text-xs pt-1">{children}</ul>
    </details>
  );
}

function wait(seconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, seconds * 1000);
    signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}

/**
 * The library's notices, here since the dialog covers the page's: what the last library action said, and
 * changes the server has not confirmed, with Try again. People always see whether a change was saved.
 */
function LibraryNotice({ notice }: { notice: string }) {
  const { writes, resume } = useLibrary();
  const stopped = writes.stopped.length;
  if (!stopped && !notice) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl ok-recessed-soft px-3 py-2 text-xs text-ink">
      <span>
        {stopped ? `${stopped === 1 ? "1 library change isn’t" : `${stopped.toLocaleString()} library changes aren’t`} saved yet. ${writes.reason?.message ?? ""}` : notice}
      </span>
      {stopped > 0 && writes.reason?.kind !== "signed-out" && (
        <button onClick={resume} className={`${button} text-white bg-[#757baf]`}>Try again</button>
      )}
    </div>
  );
}

/** Saves every matched paper through the library's queue, one change per paper, and says they are saved only once the server confirmed each. */
function SaveMatched({ ids }: { ids: string[] }) {
  const { status, known, writes, save: keep } = useLibrary();
  const signedIn = status !== "signed-out" && status !== "unavailable";
  const waiting = (id: string) => writes.pending.has(`paper:${id}`);
  // A removal of one of them is pending too, but it is not a save.
  const saving = ids.filter((id) => known[id] && waiting(id)).length;
  const saved = signedIn ? ids.filter((id) => known[id] && !waiting(id)).length : 0;
  const missing = ids.filter((id) => !known[id]);
  function saveAll() {
    // Without an account the first save says why nothing was saved, once.
    if (!signedIn) keep(ids[0]!);
    else for (const id of missing) keep(id);
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sec">
      <span aria-live="polite">
        {saving ? `Saving ${saving.toLocaleString()} ${saving === 1 ? "paper" : "papers"}…`
          : saved === ids.length ? "All matched papers are in your library."
          : saved ? `${saved.toLocaleString()} of ${ids.length.toLocaleString()} matched papers are in your library.` : ""}
      </span>
      <button onClick={saveAll} disabled={ids.some(waiting) || (signedIn && !missing.length)}
        className={`${button} ok-card text-ink disabled:opacity-60`}>
        Save {ids.length === 1 ? "the matched paper" : `all ${ids.length.toLocaleString()} matched papers`}
      </button>
    </div>
  );
}

/** ``notice``: the page's latest message, shown here since the dialog covers it. */
export function BibImport({ onClose, notice }: { onClose: () => void; notice: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController>(null);
  const [state, setState] = useState<Import>();
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    const element = dialog.current!;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      // The dialog leaves the page with its opener's focus, so give it back.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  useEffect(() => () => running.current?.abort(), []);

  async function check(file: File) {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    // A new file replaces the last one's results, also when it cannot be read.
    setState(undefined);
    try {
      await run(file, signal);
    } catch (error) {
      if (signal.aborted) return;
      setState(undefined);
      setMessage(error instanceof TooLarge ? `This file can’t be imported. ${error.message}` : "This file could not be read.");
    }
  }

  async function run(file: File, signal: AbortSignal) {
    if (file.size > MAX_BYTES) {
      setMessage("This file is larger than 10 MB. Split it and import the parts.");
      return;
    }
    setMessage("Reading the file…");
    const { text, legacy } = decode(await file.arrayBuffer());
    if (signal.aborted) return;
    const { entries, problems } = parseBibtex(text);
    const rows: Row[] = entries.map(bibReference);
    const queue: Row[] = [];
    for (const row of rows) {
      if (!row.reference) row.skipped = "No DOI, arXiv ID or title to match.";
      else if (queue.length >= MAX_REFERENCES) row.skipped = `Not checked: only the first ${MAX_REFERENCES} references of a file are checked.`;
      else queue.push(row);
    }
    let current: Import = { name: file.name, rows, problems, legacy, queued: queue.length, checked: 0, done: false };
    const update = (change: Partial<Import>) => {
      current = { ...current, ...change };
      if (!signal.aborted) setState(current);
    };
    // Only references the server answered count as checked.
    const checked = () => queue.filter((row) => row.result).length;
    update({});
    setMessage("");
    const pending: Row[][] = [];
    batches: for (let start = 0; start < queue.length;) {
      const batch = pending.pop() ?? queue.slice(start, start + RESOLVE_BATCH);
      let failed = false;
      for (let attempt = 0; ; attempt++) {
        try {
          const result = await resolveReferences(batch.map((row) => row.reference!), signal);
          batch.forEach((row, i) => {
            const answer = result.data[i]!;
            if (answer.status === "not_checked") row.skipped = "Not checked: its search took too long. Try again later.";
            else row.result = answer;
          });
          break;
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof Busy && attempt < BUSY_RETRIES) {
            update({ waiting: error.seconds });
            await wait(error.seconds, signal).catch(() => undefined);
            if (signal.aborted) return;
            update({ waiting: undefined });
            continue;
          }
          const reason = error instanceof SearchError ? error.message : "Matching failed.";
          const final = error instanceof SearchError && (error.kind === "access" || error.kind === "preview" || error instanceof Busy || error instanceof NotAvailable);
          // Process both halves in order, skipping only a rejected singleton.
          if (!final && error instanceof SearchError && error.kind === "invalid") {
            if (batch.length > 1) {
              const middle = Math.floor(batch.length / 2);
              pending.push(batch.slice(middle), batch.slice(0, middle));
              continue batches;
            }
            batch[0]!.skipped = `Not checked: ${reason}`;
            break;
          }
          if (!final && !failed) {
            failed = true;
            update({ waiting: FAILURE_PAUSE, retrying: true });
            await wait(FAILURE_PAUSE, signal).catch(() => undefined);
            if (signal.aborted) return;
            update({ waiting: undefined, retrying: undefined });
            continue;
          }
          for (const row of queue.slice(start)) row.skipped = `Not checked: ${reason}`;
          return update({ waiting: undefined, retrying: undefined, checked: checked(), done: true, error: reason, rows: [...rows] });
        }
      }
      start += batch.length;
      update({ checked: checked(), rows: [...rows] });
    }
    update({ done: true });
  }

  function choose(files: FileList | null) {
    const file = files?.[0];
    if (file) void check(file);
  }

  const rows = state?.rows ?? [];
  const groups = {
    matched: rows.filter((row) => row.result?.status === "matched"),
    uncertain: rows.filter((row) => row.result?.status === "uncertain"),
    missing: rows.filter((row) => row.result?.status === "not_found"),
    skipped: rows.filter((row) => row.skipped),
  };
  // A paper can match several entries, such as a duplicate; it is saved once.
  const matchedIds = [...new Set(groups.matched.map((row) => row.result!.papers[0]!.id))];
  const answered = rows.filter((row) => row.result).length;
  const status = !state
    ? message || "Choose a .bib file to match its references to papers in the index."
    : !state.done
      ? state.waiting
        ? state.retrying
          ? `Matching failed. Trying again in ${state.waiting} seconds…`
          : `The server is busy. Going on in ${state.waiting} seconds…`
        : `Checked ${state.checked.toLocaleString()} of ${state.queued.toLocaleString()} references…`
      : (state.error ??
        (rows.length
          ? `Checked ${answered.toLocaleString()} of ${rows.length.toLocaleString()} references.`
          : "No readable references were found in this file."));

  return (
    <dialog
      ref={dialog}
      id="bib-modal"
      aria-labelledby="bib-title"
      aria-describedby="bib-status"
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px] [overflow-wrap:anywhere]"
      onCancel={onClose}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        choose(event.dataTransfer.files);
      }}
    >
      <div className="flex items-center justify-between pb-3 border-b ok-divider">
        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-[#757baf]" />
          <h3 id="bib-title" className="type-h4 text-ink">Import BibTeX (.bib) Reference List</h3>
        </div>
        <button aria-label="Close import dialog" onClick={onClose} className="text-mut hover:text-ink"><X className="w-4 h-4" /></button>
      </div>
      <p className="text-xs text-sec">
        Match the references in a <span className="font-mono-metric">.bib</span> file to papers in the index. The file
        stays in your browser. Only each reference’s DOI, arXiv ID, title, first author and year are sent.
      </p>
      <LibraryNotice notice={notice} />
      <div className="rounded-2xl ok-recessed-soft p-4 text-center space-y-2">
        {!state && <CloudUpload className="w-7 h-7 mx-auto text-[#757baf]" />}
        <input ref={input} type="file" accept=".bib,.bibtex,text/x-bibtex,text/plain" className="sr-only" tabIndex={-1}
          aria-hidden="true" onChange={(event) => { choose(event.target.files); event.target.value = ""; }} />
        <button onClick={() => input.current?.click()} className={`${button} ok-card text-ink`}>
          {state ? "Choose another .bib file" : "Choose local .bib file"}
        </button>
        {state && <p className="text-xs text-mut font-mono-metric">{state.name}</p>}
      </div>
      {state && (
        <div className="space-y-3">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {([["Matched", groups.matched], ["Uncertain", groups.uncertain], ["Not found", groups.missing], ["Not checked", [...groups.skipped, ...state.problems]]] as const).map(([label, group]) => (
              <div key={label} className="rounded-xl ok-recessed-soft py-2">
                <dt className="type-h6 text-mut">{label}</dt>
                <dd className="type-h4 text-ink font-mono-metric">{group.length.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          {state.legacy && <p className="text-xs text-sec">This file is not UTF-8, so it was read as Windows-1252. Check accented names.</p>}
          {state.done && matchedIds.length > 0 && <SaveMatched ids={matchedIds} />}
          <div className="space-y-2 max-h-[45dvh] overflow-y-auto">
            <Group title="MATCHED" count={groups.matched.length}>
              {groups.matched.map((row, i) => (
                <Entry key={i} row={row}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <PaperLink paper={row.result!.papers[0]!} />
                      <span className="text-mut"> · {BY[row.result!.by!]}</span>
                    </div>
                    <SaveButton id={row.result!.papers[0]!.id} label="Save" className={save} />
                  </div>
                </Entry>
              ))}
            </Group>
            <Group title="UNCERTAIN" count={groups.uncertain.length} open>
              {groups.uncertain.map((row, i) => (
                <Entry key={i} row={row}>
                  <div className="text-sec">May be:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {row.result!.papers.map((paper) => (
                      <li key={paper.id}>
                        <div className="flex items-start justify-between gap-2">
                          <PaperLink paper={paper} />
                          <SaveButton id={paper.id} label="Save" className={save} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </Entry>
              ))}
            </Group>
            <Group title="NOT FOUND" count={groups.missing.length}>
              {groups.missing.map((row, i) => <Entry key={i} row={row} />)}
            </Group>
            <Group title="NOT CHECKED" count={groups.skipped.length}>
              {groups.skipped.slice(0, MAX_REFERENCES).map((row, i) => (
                <Entry key={i} row={row}><div className="text-sec">{row.skipped}</div></Entry>
              ))}
              {groups.skipped.length > MAX_REFERENCES && (
                <li className="py-1.5 border-t ok-divider text-mut">
                  And {(groups.skipped.length - MAX_REFERENCES).toLocaleString()} more.
                </li>
              )}
            </Group>
            <Group title="COULD NOT BE READ" count={state.problems.length} open>
              {state.problems.slice(0, MAX_PROBLEMS).map((problem, i) => (
                <li key={i} className="py-1.5 border-t ok-divider first:border-t-0 text-sec">
                  Line {problem.line.toLocaleString()}
                  {problem.key && <span className="font-mono-metric"> {problem.key}</span>}: {problem.message}
                </li>
              ))}
              {state.problems.length > MAX_PROBLEMS && (
                <li className="py-1.5 border-t ok-divider text-mut">
                  And {(state.problems.length - MAX_PROBLEMS).toLocaleString()} more.
                </li>
              )}
            </Group>
          </div>
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-2 border-t ok-divider">
        <p id="bib-status" role="status" className="mr-auto text-xs text-sec">{status}</p>
        <button onClick={onClose} className={`${button} ok-recessed text-sec`}>Close</button>
      </div>
    </dialog>
  );
}
