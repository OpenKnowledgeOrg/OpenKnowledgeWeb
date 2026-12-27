import { Download, Folder as FolderIcon, FolderPlus, Layers, Pencil, Search, Trash2, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  cleanNote, MAX_FILTER, MAX_NOTE, PAGE, type ExportFormat, type Folder, type SavedPaper, type SavedSearch,
} from "../api/library";
import { withIds } from "../api/authors";
import { paperSearch, paperUrl } from "../api/links";
import { AuthorNames } from "../author/AuthorNames";
import { PANEL, usePopover } from "../components/overlay";
import { PaperLinks } from "../components/ResultCard";
import { ReportLink } from "../feedback/Feedback";
import { EMPTY_STATE, stateFromRequest, type SearchState } from "../search/params";
import { accent, colour, FolderForm, FolderPicker, iconButton, primary, rescueFocus, Saving, useFocusBack } from "./Folders";
import { LibraryNotice, StoredNote, useLibrary } from "./LibraryState";
import { AccountButton, useAccount } from "./Session";
import { useZoteroSend } from "./ZoteroSend";

const countClass = "font-mono-metric text-[11px] px-1.5 py-0.5 rounded-full ok-recessed text-sec";
const paperCountClass = "font-mono-metric text-xs font-semibold px-2 py-0.5 rounded-full ok-recessed text-sec";
const quiet = "px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec hover:text-ink";
const notSaved = "text-[var(--rose-text)]";
const formats: [ExportFormat, string][] = [["bibtex", "BibTeX"], ["ris", "RIS"], ["csl-json", "CSL-JSON"]];

function count(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : n.toLocaleString();
}

function FolderRow({ folder, selected, select }: { folder: Folder; selected: boolean; select: () => void }) {
  const { changeFolder, deleteFolder } = useLibrary();
  const [editing, setEditing] = useState(false);
  const { target, focusBack } = useFocusBack();
  if (editing) {
    return (
      <div className="space-y-1.5">
        <FolderForm initial={folder} label="Save" cancel={() => { focusBack(); setEditing(false); }}
          submit={(name, colour) => changeFolder(folder, {
            ...(name !== folder.name && { name }),
            ...(colour !== folder.colour && { colour }),
          })} />
        <button onClick={async () => { if (await deleteFolder(folder)) rescueFocus("lib-folders-heading"); }}
          className="text-xs font-semibold text-[var(--rose-text)] hover:underline px-2">
          Delete folder
        </button>
      </div>
    );
  }
  return (
    <div className={`ok-card rounded-2xl !p-0 flex items-center ${selected ? "ok-card-selected" : ""}`}>
      <button aria-pressed={selected} onClick={select}
        className="flex-1 min-w-0 p-3.5 pr-1 rounded-2xl flex items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-xl ok-recessed flex items-center justify-center shrink-0" style={colour(folder.colour)}>
            <FolderIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="type-h5 text-ink truncate">{folder.name}</span>
        </span>
        <Saving keys={[`folder:${folder.id}`]} />
        <span className={paperCountClass}>
          {count(folder.paper_count)}<span className="sr-only"> papers</span>
        </span>
      </button>
      <button ref={target} onClick={() => setEditing(true)} aria-label={`Edit folder ${folder.name}`} title="Rename, recolour or delete"
        className={`${iconButton} mr-2`}>
        <Pencil className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function Folders() {
  const { folders, total, page, loadPage, createFolder } = useLibrary();
  const [adding, setAdding] = useState(false);
  const { target, focusBack } = useFocusBack();
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 id="lib-folders-heading" tabIndex={-1} className="type-h6 text-mut">FOLDERS</h2>
          <span id="lib-folder-count" className={countClass}>{folders.length}</span>
        </div>
        <button ref={target} aria-expanded={adding} onClick={() => setAdding(!adding)}
          className="text-xs font-semibold hover:underline flex items-center gap-1" style={accent}>
          <FolderPlus className="w-3.5 h-3.5" />
          New Folder
        </button>
      </div>
      {adding && <FolderForm label="Add" submit={createFolder} cancel={() => { focusBack(); setAdding(false); }} />}
      <div id="lib-folders-list" className="space-y-2">
        <div className={`ok-card rounded-2xl !p-0 ${page.folder === null ? "ok-card-selected" : ""}`}>
          <button aria-pressed={page.folder === null} onClick={() => loadPage(null, 0)}
            className="w-full p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left">
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-xl ok-recessed flex items-center justify-center shrink-0 text-[#757baf]">
                <Layers className="w-3.5 h-3.5" />
              </span>
              <span className="type-h5 text-ink truncate">All Saved Papers</span>
            </span>
            <span className={paperCountClass}>{count(total)}<span className="sr-only"> papers</span></span>
          </button>
        </div>
        {folders.map((folder) => (
          <FolderRow key={folder.id} folder={folder} selected={page.folder === folder.id} select={() => loadPage(folder.id, 0)} />
        ))}
      </div>
    </div>
  );
}

function describe(search: SavedSearch) {
  const r = search.request;
  if (!r) return "No longer runs with the current search";
  const years = r.year_from || r.year_to ? `${r.year_from ?? "…"}–${r.year_to ?? "…"}` : null;
  return [r.flow === "topic" ? "Topic" : "Paper", years, r.open_access === true ? "Open Access" : null].filter(Boolean).join(" · ");
}

function SavedSearches({ onSearch }: { onSearch: (state: SearchState) => void }) {
  const { searches, deleteSearch } = useLibrary();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 id="lib-searches-heading" tabIndex={-1} className="type-h6 text-mut">SAVED SEARCHES</h2>
        <span id="lib-search-count" className={countClass}>{searches.length}</span>
      </div>
      {searches.length === 0 ? (
        <div id="lib-saved-searches" className="ok-card rounded-2xl p-4 text-xs text-mut">
          No saved searches. Use Save Search above a result list.
        </div>
      ) : (
        <ul id="lib-saved-searches" className="space-y-2">
          {searches.map((search) => (
            <li key={search.id} className="ok-card rounded-2xl !p-0 flex items-center">
              <button disabled={!search.request} onClick={() => onSearch(stateFromRequest(search.request!))} title="Run this search again"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl text-left flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-mut shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink truncate">{search.name}</span>
                  <span className="block text-[11px] text-mut truncate">{describe(search)} <Saving keys={[`search:${search.id}`]} /></span>
                </span>
              </button>
              <button onClick={() => { deleteSearch(search); rescueFocus("lib-searches-heading"); }} aria-label={`Delete saved search ${search.name}`} className={`${iconButton} mr-2`}>
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function authors(saved: SavedPaper) {
  const { paper } = saved;
  const names = withIds(paper.authors, paper.author_ids).filter((_, i) => paper.authors[i]);
  if (!names.length) return "Authors unknown";
  const more = Math.max(paper.author_count ?? 0, names.length) - Math.min(names.length, 3);
  return <AuthorNames authors={names.slice(0, 3)} more={more} />;
}

const NOTE_PAUSE = 800;

/** A private note, saved after a short pause in typing and when the field is left. */
function Note({ saved }: { saved: SavedPaper }) {
  const { editNote, setNote, resendNote, discardNote, drafts, drafting } = useLibrary();
  const draft = drafts[saved.paper.id];
  const shown = draft ? draft.text : saved.note;
  const trouble = draft?.trouble;
  const stored = trouble?.stored ?? saved.note;
  const [editing, setEditing] = useState(false);
  const { target, focusBack } = useFocusBack();
  const [text, setText] = useState(shown);
  const sent = useRef(shown);
  // The newest text and paper, for sending when the field goes away.
  const typed = useRef(shown);
  const current = useRef(saved);
  current.current = saved;
  const timer = useRef<number>(undefined);
  // Where the caret goes once a cleaned paste is shown, instead of the end of the note.
  const caret = useRef<{ field: HTMLTextAreaElement; at: number } | null>(null);
  useLayoutEffect(() => {
    caret.current?.field.setSelectionRange(caret.current.at, caret.current.at);
    caret.current = null;
  }, [text]);
  const id = useId();
  const key = `note:${saved.paper.id}`;
  const title = saved.paper.title || "Untitled paper";

  function send() {
    window.clearTimeout(timer.current);
    drafting(key, false);
    if (typed.current === sent.current) return;
    sent.current = typed.current;
    setNote(current.current, typed.current);
  }
  function start() {
    editNote(saved);
    setText(shown);
    typed.current = shown;
    sent.current = shown;
    setEditing(true);
  }
  function resend() {
    send();
    resendNote(saved.paper.id);
    if (!editing) focusBack();
    // On a paper outside the list, the note is shown only while it is refused.
    rescueFocus("lib-papers-heading");
  }
  function discard() {
    sent.current = typed.current;
    send();
    discardNote(saved.paper.id);
    setEditing(false);
    focusBack();
    // The paper may leave the list with its note.
    rescueFocus("lib-papers-heading");
  }
  // A note typed just before the list changes is still sent.
  useEffect(() => () => send(), []);

  return (
    <div className="space-y-2">
      {editing ? (
        <div className="space-y-1.5">
          <label htmlFor={id} className="sr-only">Private note on {title}</label>
          <textarea id={id} autoFocus value={text} maxLength={MAX_NOTE} rows={4}
            onChange={(event) => {
              // The field shows the text as it is stored: pasted control characters are left out.
              const field = event.currentTarget;
              const cleaned = cleanNote(field.value);
              if (cleaned !== field.value && cleaned !== text) caret.current = { field, at: cleanNote(field.value.slice(0, field.selectionStart)).length };
              setText(cleaned);
              typed.current = cleaned;
              drafting(key, cleaned !== sent.current);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(send, NOTE_PAUSE);
            }}
            onBlur={() => { send(); setEditing(false); }}
            onKeyDown={(event) => { if (event.key === "Escape") { focusBack(); event.currentTarget.blur(); } }}
            placeholder="Only you can see this note. It saves as you type."
            className="w-full ok-recessed-soft ok-field rounded-xl p-2.5 text-xs text-ink placeholder:text-mut resize-y" />
          <div className="flex items-center justify-between gap-2 text-[11px] text-mut" aria-live="polite">
            <span>{text !== sent.current ? "Not saved yet" : trouble ? "Not saved" : draft ? <Saving keys={[key]} /> : "Saved"}</span>
            <span className="font-mono-metric" aria-hidden="true">{text.length.toLocaleString()} / {MAX_NOTE.toLocaleString()}</span>
          </div>
        </div>
      ) : draft || saved.note ? (
        <div className="ok-recessed-soft rounded-xl p-2.5 flex items-start gap-2">
          <p className="flex-1 min-w-0 text-xs text-sec whitespace-pre-wrap [overflow-wrap:anywhere]">{shown || "Note erased"}</p>
          {trouble ? <span className={`text-[11px] ${notSaved}`}>Not saved</span> : <Saving keys={[key]} />}
          <button ref={target} onClick={start} aria-label={`Edit note on ${title}`} className={iconButton}>
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button ref={target} onClick={start} className="text-xs font-semibold hover:underline" style={accent}>
          Add note
        </button>
      )}
      {trouble && (
        // A click on a button leaves the field open, which would otherwise close and move the button away.
        <div role="group" aria-label={`Unsaved note on ${title}`} onMouseDown={(event) => { if (event.target instanceof HTMLButtonElement) event.preventDefault(); }}
          className="space-y-2">
          <p className={`text-xs ${notSaved}`}>Not saved: {trouble.message}</p>
          {!draft.gone && <StoredNote note={stored} />}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={resend} className={primary}>
              {draft.gone ? "Save paper with this note" : trouble.stored !== undefined ? "Replace with my note" : "Try again"}
            </button>
            <button onClick={discard} className={quiet}>{draft.gone || !stored ? "Discard note" : "Keep stored note"}</button>
            <ReportLink reference={trouble.reference} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Refused notes on papers that the list does not show, such as one that was removed elsewhere. */
function UnsavedNotes() {
  const { drafts, page, known } = useLibrary();
  const away = Object.entries(drafts).filter(([id, { trouble, gone }]) =>
    trouble && (gone || known[id] !== false) && !page.data.some((s) => s.paper.id === id));
  if (!away.length) return null;
  return (
    <ul aria-label="Unsaved notes" className="space-y-3">
      {away.map(([id, { saved }]) => (
        <li key={id} className="ok-card rounded-2xl space-y-2.5 [overflow-wrap:anywhere]">
          <h3 className="type-h5 text-ink">{saved.paper.title || "Untitled paper"}</h3>
          <Note saved={saved} />
        </li>
      ))}
    </ul>
  );
}

function PaperFolders({ saved }: { saved: SavedPaper }) {
  const { folders, refusal, readFolders } = useLibrary();
  const { button, panel } = usePopover();
  // Its content stays, so that a folder name typed in it survives a click outside.
  const [opened, setOpened] = useState(false);
  const title = saved.paper.title || "Untitled paper";
  const inside = folders.filter((f) => saved.folders.includes(f.id));
  const label = inside.length ? "Change folders" : "Add to folder";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {inside.map((f) => (
        <span key={f.id} className="type-badge px-2 py-0.5 rounded-full ok-recessed text-sec inline-flex items-center gap-1 max-w-full">
          <FolderIcon className="w-3 h-3 shrink-0" style={colour(f.colour)} aria-hidden="true" />
          <span className="truncate">{f.name}</span>
        </span>
      ))}
      <button {...button} onClick={() => { setOpened(true); void readFolders(saved.paper.id); }}
        aria-label={`${label}: ${title}`} className="text-xs font-semibold hover:underline" style={accent}>
        {label}
      </button>
      <div {...panel} role="group" aria-label={`Folders for ${title}`} className={PANEL}>
        {opened && (
          <div className="space-y-3">
            <LibraryNotice notice={refusal} />
            <FolderPicker paper={saved.paper.id} inside={saved.folders} />
          </div>
        )}
      </div>
    </div>
  );
}

function PaperItem({ saved, onSearch }: { saved: SavedPaper; onSearch: (state: SearchState) => void }) {
  const { remove, drafts } = useLibrary();
  const paper = saved.paper;
  // Removed elsewhere, so only its unsaved note is left.
  const gone = drafts[paper.id]?.gone;
  const title = paper.title || "Untitled paper";
  return (
    <li className="ok-card rounded-2xl space-y-2.5 [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="type-h5 text-ink">
            <a href={paperUrl(paper.id)} className="hover:underline"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onSearch({ ...EMPTY_STATE, q: paperSearch(paper.id) });
              }}>
              {saved.outdated ? `Paper ${paper.id}` : title}
            </a>
          </h3>
          {saved.outdated ? (
            <p className="text-xs text-mut">Saved in an older form, so only its ID is shown. You can remove it and save it again.</p>
          ) : (
            <>
              <p className="text-xs text-sec">{authors(saved)}</p>
              <p className="text-xs text-mut">
                {paper.journal || paper.venue || "Venue unknown"} · {paper.year ?? "Year unknown"}
              </p>
              <PaperLinks paper={paper} />
            </>
          )}
        </div>
        {!gone && (
          <button onClick={async () => { if (await remove(paper.id)) rescueFocus("lib-papers-heading"); }} aria-label={`Remove ${title} from library`} title="Remove from library" className={iconButton}>
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {!gone && <PaperFolders saved={saved} />}
      <Note saved={saved} />
      <div className="empty:hidden"><Saving keys={[`paper:${paper.id}`, `folders:${paper.id}`]} /></div>
    </li>
  );
}

function Export() {
  const { page, folders, drafts, download } = useLibrary();
  const { button, panel, close } = usePopover();
  const zotero = useZoteroSend(page.folder, close);
  const [format, setFormat] = useState<ExportFormat>("bibtex");
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const folder = folders.find((f) => f.id === page.folder);
  return (
    <>
      <button {...button} className={`${quiet} flex items-center gap-1.5`}>
        <Download className="w-3.5 h-3.5" /> Export
      </button>
      <div {...panel} role="group" aria-label="Export" className={PANEL}>
        <form className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            await download(format, page.folder, notes);
            setBusy(false);
          }}>
          <p className="text-xs text-sec [overflow-wrap:anywhere]">
            {folder ? <>Papers in “{folder.name}”</> : "All saved papers"}, oldest first.
          </p>
          <fieldset className="flex gap-3">
            <legend className="sr-only">Format</legend>
            {formats.map(([value, label]) => (
              <label key={value} className="flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                <input type="radio" name="format" checked={format === value} onChange={() => setFormat(value)} className="accent-[#757baf]" />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input type="checkbox" checked={notes} onChange={(event) => setNotes(event.target.checked)} className="accent-[#757baf]" />
            Include my notes
          </label>
          {notes && Object.values(drafts).some((draft) => draft.trouble) && (
            <p className="text-xs text-sec">Notes that aren’t saved are left out. The file has the stored ones.</p>
          )}
          <button disabled={busy} className={`${primary} w-full`}>{busy ? "Preparing…" : "Download"}</button>
        </form>
        {zotero.button}
      </div>
      {zotero.window}
    </>
  );
}

function Papers({ onSearch }: { onSearch: (state: SearchState) => void }) {
  const { page, folders, loadPage } = useLibrary();
  const folder = folders.find((f) => f.id === page.folder);
  const end = page.offset + page.data.length;
  return (
    <div className="lg:col-span-8 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 id="lib-papers-heading" tabIndex={-1} className="type-h3 text-ink truncate">{folder ? folder.name : "Saved papers & notes"}</h2>
          <span id="lib-saved-count" role="status" className={paperCountClass}>
            {page.loading ? "…" : count(page.total)}<span className="sr-only">{page.q ? " matching" : " papers"}</span>
          </span>
        </div>
        <Export />
      </div>
      <UnsavedNotes />
      {page.data.length === 0 ? (
        <div id="lib-saved-papers" className="ok-card rounded-2xl p-6 text-center text-xs text-mut" aria-busy={page.loading}>
          {page.loading ? "Loading…" : page.q ? "No saved papers match this filter."
            : folder ? "No papers in this folder yet. Use Add to folder on a saved paper." : "No saved papers yet. Use Save on a search result."}
        </div>
      ) : (
        <ul id="lib-saved-papers" aria-labelledby="lib-papers-heading" aria-busy={page.loading} className="space-y-3">
          {page.data.map((saved) => <PaperItem key={saved.paper.id} saved={saved} onSearch={onSearch} />)}
        </ul>
      )}
      {page.total > PAGE && (
        <nav aria-label="Saved papers pages" className="flex items-center justify-between gap-2 text-xs text-sec">
          <button disabled={page.offset === 0 || page.loading} onClick={() => loadPage(page.folder, Math.max(0, page.offset - PAGE))}
            className={`${quiet} disabled:opacity-50`}>Previous</button>
          <span className="font-mono-metric">{page.offset + 1}–{end} of {page.total.toLocaleString()}</span>
          <button disabled={end >= page.total || page.loading} onClick={() => loadPage(page.folder, page.offset + PAGE)}
            className={`${quiet} disabled:opacity-50`}>Next</button>
        </nav>
      )}
    </div>
  );
}

function Filter() {
  const { status, page, loadPage } = useLibrary();
  // Coming back to the page shows the filter that is still applied.
  const [q, setQ] = useState(page.q);
  useEffect(() => {
    const filter = q.trim();
    if (filter === page.q) return;
    const timer = window.setTimeout(() => loadPage(page.folder, 0, filter), 300);
    return () => window.clearTimeout(timer);
  }, [q, page.q, page.folder]);
  const ready = status === "ready";
  return (
    <div className="flex items-center gap-2 ok-card ok-field rounded-xl px-3 py-2 w-full sm:w-72">
      <Search className="w-4 h-4 text-mut shrink-0" />
      <input id="lib-note-search" type="search" disabled={!ready} value={q} maxLength={MAX_FILTER}
        onChange={(event) => setQ(event.target.value)} autoComplete="off"
        aria-label="Filter saved papers by title, author or note" placeholder="Filter saved papers & notes..."
        className="w-full bg-transparent text-xs text-ink placeholder:text-mut disabled:cursor-not-allowed" />
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <div id="lib-message" className="ok-card rounded-2xl p-6 text-center text-xs text-sec space-y-3">{children}</div>;
}

export function LibraryPage({ onSearch }: { onSearch: (state: SearchState) => void }) {
  const library = useLibrary();
  const { status, error, open, refresh } = library;
  const { csrf } = useAccount();
  // Each visit shows what the account holds now, also right after signing in.
  useEffect(() => open(), [csrf]);
  return (
    <section id="view-library" aria-labelledby="lib-title" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 id="lib-title" className="type-h1 text-ink">My Library</h1>
          <p className="text-xs text-sec mt-1">Organize saved papers into folders, capture reading notes, and revisit saved discovery queries.</p>
          {status === "ready" && (
            <p className="text-xs text-mut mt-1">Your saved papers, notes and searches belong to your account and are deleted with it.</p>
          )}
        </div>
        <Filter />
      </div>
      {status === "loading" && <Message><p role="status">Loading your library…</p></Message>}
      {status === "signed-out" && (
        <Message>
          <p>Sign in to save papers, notes and searches.</p>
          <AccountButton className={primary}>Sign in</AccountButton>
        </Message>
      )}
      {status === "unavailable" && <Message><p>The library isn’t available here.</p></Message>}
      {status === "error" && (
        <Message>
          <div role="alert" className="space-y-3">
            <p>{error.message}</p>
            <button className={primary} onClick={refresh}>Try again</button>
            <ReportLink reference={error.reference} />
          </div>
        </Message>
      )}
      {status === "ready" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-6">
            <Folders />
            <SavedSearches onSearch={onSearch} />
          </div>
          <Papers onSearch={onSearch} />
        </div>
      )}
    </section>
  );
}
