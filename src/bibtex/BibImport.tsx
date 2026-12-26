import { CloudUpload, FileUp, X } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Busy, NotAvailable, RESOLVE_BATCH, resolveReferences, SearchError } from "../api/client";
import { paperUrl } from "../api/links";
import type { Paper, Resolution } from "../api/types";
import { ReportLink } from "../feedback/Feedback";
import { type BibProblem, decode, parseBibtex, TooLarge } from "./parse";
import { type BibReference, bibReference } from "./references";
import { useDismiss } from "../components/overlay";
import { LibraryNotice, useLibrary } from "../user/LibraryState";
import { returnedImport, setOpenImport } from "../user/place";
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
const READING = "Reading the file…";

interface Row extends BibReference {
  result?: Resolution | undefined;
  /** Why it was not checked. */
  skipped?: string;
}

export interface Import {
  name: string;
  rows: Row[];
  problems: BibProblem[];
  legacy: boolean;
  waiting?: number | undefined;
  /** The wait is for another try after a failed batch, not for a busy server. */
  retrying?: boolean | undefined;
  done: boolean;
  error?: string | undefined;
  reference?: string | undefined;
}

const button = "px-3.5 py-1.5 rounded-xl text-xs font-semibold";
const link = "py-1 hover:underline text-[var(--accent-primary-text)]";
const save = "shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg ok-recessed text-[11px] font-semibold text-sec disabled:opacity-60";

function PaperLink({ paper }: { paper: Paper }) {
  const first = paper.authors?.[0];
  return (
    <a href={paperUrl(paper.id)} target="_blank" rel="noopener" className={link}>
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

/** Saves every matched paper through the library's queue, one change per paper, and says they are saved only once the server confirmed each. */
function SaveMatched({ ids }: { ids: string[] }) {
  const { status, known, writes, save: keep } = useLibrary();
  const signedIn = status !== "signed-out" && status !== "unavailable";
  const waiting = (id: string) => writes.pending.has(`paper:${id}`);
  // A removal of one of them is pending too, but it is not a save.
  const saving = ids.filter((id) => known[id] && waiting(id)).length;
  const saved = signedIn ? ids.filter((id) => known[id] && !waiting(id)).length : 0;
  const missing = ids.filter((id) => !known[id]);
  const nothing = ids.some(waiting) || (signedIn && !missing.length);
  function saveAll() {
    if (nothing) return;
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
      <button onClick={saveAll} aria-disabled={nothing}
        className={`${button} ok-card text-ink aria-disabled:opacity-60`}>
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
  const [state, setState] = useState(returnedImport);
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
  useEffect(() => {
    setOpenImport(state);
    return () => setOpenImport(undefined);
  }, [state]);
  // A stray click must not lose a running import or its results.
  const dismiss = useDismiss(onClose, !state && message !== READING);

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
    setMessage(READING);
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
    let current: Import = { name: file.name, rows, problems, legacy, done: false };
    const update = (change: Partial<Import>) => {
      current = { ...current, ...change };
      if (!signal.aborted) setState(current);
    };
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
          const final = error instanceof SearchError && (error.kind === "access" || error instanceof Busy || error instanceof NotAvailable);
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
          return update({ waiting: undefined, retrying: undefined, done: true, error: reason, reference: !final && error instanceof SearchError ? error.reference : undefined, rows: [...rows] });
        }
      }
      start += batch.length;
      update({ rows: [...rows] });
    }
    update({ done: true });
  }

  function choose(files: FileList | null) {
    const file = files?.[0];
    if (file) void check(file);
  }

  const rows = state?.rows ?? [];
  const problems = state?.problems ?? [];
  const matched = rows.filter((row) => row.result?.status === "matched");
  const matchOf = (row: Row) => row.result!.papers[0]!.id;
  // A paper is saved once, so further entries that match it are duplicates.
  const firsts = new Map<string, Row>();
  for (const row of matched) if (!firsts.has(matchOf(row))) firsts.set(matchOf(row), row);
  const groups = {
    matched: [...firsts.values()],
    duplicates: matched.filter((row) => firsts.get(matchOf(row)) !== row),
    uncertain: rows.filter((row) => row.result?.status === "uncertain"),
    missing: rows.filter((row) => row.result?.status === "not_found"),
    unchecked: rows.filter((row) => !row.result),
  };
  const matchedIds = [...firsts.keys()];
  // Only references the server answered count as checked.
  const progress = `Checked ${(rows.length - groups.unchecked.length).toLocaleString()} of ${(rows.length + problems.length).toLocaleString()} references`;
  const status = !state
    ? message || "Choose a .bib file to match its references to papers in the index."
    : !state.done
      ? state.waiting
        ? state.retrying
          ? `Matching failed. Trying again in ${state.waiting} seconds…`
          : `The server is busy. Going on in ${state.waiting} seconds…`
        : `${progress}…`
      : (state.error ??
        (rows.length ? `${progress}.` : "No readable references were found in this file."));

  return (
    <dialog
      ref={dialog}
      id="bib-modal"
      aria-labelledby="bib-title"
      aria-describedby="bib-status"
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px] [overflow-wrap:anywhere]"
      {...dismiss}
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
          <dl className="grid grid-cols-3 gap-2 text-center">
            {([["Matched", groups.matched], ["Duplicates", groups.duplicates], ["Uncertain", groups.uncertain], ["Not found", groups.missing], ["Not checked", groups.unchecked], ["Unreadable", problems]] as const).map(([label, group]) => (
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
            <Group title="DUPLICATES" count={groups.duplicates.length}>
              {groups.duplicates.map((row, i) => {
                const first = firsts.get(matchOf(row))!.entry;
                return (
                  <Entry key={i} row={row}>
                    <div className="text-sec">Same paper as <span className="font-mono-metric">{first.key}</span> in line {first.line.toLocaleString()}</div>
                  </Entry>
                );
              })}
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
            <Group title="NOT CHECKED" count={groups.unchecked.length}>
              {groups.unchecked.slice(0, MAX_REFERENCES).map((row, i) => (
                <Entry key={i} row={row}><div className="text-sec">{row.skipped ?? "Waiting to be checked."}</div></Entry>
              ))}
              {groups.unchecked.length > MAX_REFERENCES && (
                <li className="py-1.5 border-t ok-divider text-mut">
                  And {(groups.unchecked.length - MAX_REFERENCES).toLocaleString()} more.
                </li>
              )}
            </Group>
            <Group title="UNREADABLE" count={problems.length} open>
              {problems.slice(0, MAX_PROBLEMS).map((problem, i) => (
                <li key={i} className="py-1.5 border-t ok-divider first:border-t-0 text-sec">
                  Line {problem.line.toLocaleString()}
                  {problem.key && <span className="font-mono-metric"> {problem.key}</span>}: {problem.message}
                </li>
              ))}
              {problems.length > MAX_PROBLEMS && (
                <li className="py-1.5 border-t ok-divider text-mut">
                  And {(problems.length - MAX_PROBLEMS).toLocaleString()} more.
                </li>
              )}
            </Group>
          </div>
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-2 border-t ok-divider">
        <p id="bib-status" role="status" className="mr-auto text-xs text-sec">{status}<ReportLink reference={state?.reference} /></p>
        <button onClick={onClose} className={`${button} ok-recessed text-sec`}>Close</button>
      </div>
    </dialog>
  );
}
