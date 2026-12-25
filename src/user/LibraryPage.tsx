import { Download, Folder as FolderIcon, FolderPlus, Layers, Pencil, Search, Trash2, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  cleanNote, COLOURS, MAX_FILTER, MAX_NAME, MAX_NOTE, PAGE, type Colour, type ExportFormat, type Folder, type SavedPaper,
  type SavedSearch,
} from "../api/library";
import { stateFromRequest, type SearchState } from "../search/params";
import { useLibrary } from "./LibraryState";
import { AccountButton, useAccount } from "./Session";

const accent = { color: "var(--accent-primary-text)" };
const countClass = "font-mono-metric text-[11px] px-1.5 py-0.5 rounded-full ok-recessed text-sec";
const paperCountClass = "font-mono-metric text-xs font-semibold px-2 py-0.5 rounded-full ok-recessed text-sec";
const primary = "px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#757baf] disabled:opacity-50";
const quiet = "px-3 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec hover:text-ink";
const iconButton = "p-1.5 rounded-lg text-mut hover:text-ink hover:bg-black/5 dark:hover:bg-white/5 shrink-0";
const colourNames: Record<Colour, string> = {
  accent: "Lavender", grey: "Grey", red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", blue: "Blue", pink: "Pink",
};
const formats: [ExportFormat, string][] = [["bibtex", "BibTeX"], ["ris", "RIS"], ["csl-json", "CSL-JSON"]];
const colour = (name: Colour) => ({ color: `var(--folder-${name})` });

function count(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : n.toLocaleString();
}

function ColourPicker({ value, onChange }: { value: Colour; onChange: (colour: Colour) => void }) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap gap-1.5">
      <legend className="sr-only">Colour</legend>
      {COLOURS.map((c) => (
        <label key={c} title={colourNames[c]} className="cursor-pointer">
          <input type="radio" name={name} checked={value === c} onChange={() => onChange(c)} className="peer sr-only" />
          <span className="sr-only">{colourNames[c]}</span>
          <span aria-hidden="true" style={{ background: `var(--folder-${c})` }}
            className="block w-5 h-5 rounded-full ring-offset-2 ring-offset-[var(--bg-card)] peer-checked:ring-2 peer-checked:ring-[var(--text-primary)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--accent-primary)]" />
        </label>
      ))}
    </fieldset>
  );
}

function FolderForm({ initial, submit, cancel, label }: {
  initial?: Folder;
  submit: (name: string, colour: Colour) => boolean;
  cancel: () => void;
  label: string;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [chosen, setChosen] = useState<Colour>(initial?.colour ?? "accent");
  return (
    <form className="ok-card rounded-2xl p-2.5 space-y-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (submit(name.trim(), chosen)) cancel();
      }}
      onKeyDown={(event) => { if (event.key === "Escape") cancel(); }}>
      <div className="flex items-center gap-2">
        <input autoFocus required maxLength={MAX_NAME} value={name} onChange={(event) => setName(event.target.value)}
          aria-label="Folder name" placeholder="Folder name..."
          className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-mut px-2 py-1" />
        <button disabled={!name.trim()} className={primary}>{label}</button>
        <button type="button" onClick={cancel} aria-label="Cancel" className={iconButton}><X className="w-3.5 h-3.5" /></button>
      </div>
      <div className="px-2"><ColourPicker value={chosen} onChange={setChosen} /></div>
    </form>
  );
}

/** Says whether a change is still on its way. Nothing while the server has confirmed everything for it. */
function Saving({ keys }: { keys: string[] }) {
  const { writes } = useLibrary();
  if (writes.stopped.some((s) => keys.includes(s.key))) return <span className="text-[11px] text-[#a35f70] dark:text-[#d4919f]">Not saved</span>;
  if (keys.some((key) => writes.pending.has(key))) return <span className="text-[11px] text-mut">Saving…</span>;
  return null;
}

function FolderRow({ folder, selected, select }: { folder: Folder; selected: boolean; select: () => void }) {
  const { changeFolder, deleteFolder } = useLibrary();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <div className="space-y-1.5">
        <FolderForm initial={folder} label="Save" cancel={() => setEditing(false)}
          submit={(name, colour) => changeFolder(folder, {
            ...(name !== folder.name && { name }),
            ...(colour !== folder.colour && { colour }),
          })} />
        <button onClick={() => deleteFolder(folder)} className="text-xs font-semibold text-[#a35f70] dark:text-[#d4919f] hover:underline px-2">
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
      <button onClick={() => setEditing(true)} aria-label={`Edit folder ${folder.name}`} title="Rename, recolour or delete"
        className={`${iconButton} mr-2`}>
        <Pencil className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function Folders() {
  const { folders, total, page, loadPage, createFolder } = useLibrary();
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="type-h6 text-mut">FOLDERS</h2>
          <span id="lib-folder-count" className={countClass}>{folders.length}</span>
        </div>
        <button aria-expanded={adding} onClick={() => setAdding(!adding)}
          className="text-xs font-semibold hover:underline flex items-center gap-1" style={accent}>
          <FolderPlus className="w-3.5 h-3.5" />
          New Folder
        </button>
      </div>
      {adding && <FolderForm label="Add" submit={createFolder} cancel={() => setAdding(false)} />}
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
        <h2 className="type-h6 text-mut">SAVED SEARCHES</h2>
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
              <button onClick={() => deleteSearch(search)} aria-label={`Delete saved search ${search.name}`} className={`${iconButton} mr-2`}>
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
  const names = saved.paper.authors.filter(Boolean) as string[];
  if (!names.length) return "Authors unknown";
  const more = Math.max(saved.paper.author_count ?? 0, names.length) - Math.min(names.length, 3);
  return names.slice(0, 3).join(", ") + (more > 0 ? ` and ${more.toLocaleString()} more` : "");
}

const NOTE_PAUSE = 800;

/** A private note, saved after a short pause in typing and when the field is left. */
function Note({ saved }: { saved: SavedPaper }) {
  const { setNote, writes, refusedNotes, drafting } = useLibrary();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved.note);
  const sent = useRef(saved.note);
  // The newest text and paper, for sending when the field goes away.
  const typed = useRef(saved.note);
  const current = useRef(saved);
  current.current = saved;
  const timer = useRef<number>(undefined);
  // Where the caret goes once a cleaned paste is shown, instead of the end of the note.
  const caret = useRef<{ field: HTMLTextAreaElement; at: number } | null>(null);
  useLayoutEffect(() => {
    caret.current?.field.setSelectionRange(caret.current.at, caret.current.at);
    caret.current = null;
  }, [draft]);
  const id = useId();
  const key = `note:${saved.paper.id}`;
  const title = saved.paper.title || "Untitled paper";
  const confirmed = !writes.pending.has(key);
  const refused = refusedNotes[saved.paper.id];

  function send(text: string) {
    window.clearTimeout(timer.current);
    drafting(key, false);
    if (text === sent.current) return;
    sent.current = text;
    setNote(current.current, text);
  }
  function start(text: string) {
    setDraft(text);
    typed.current = text;
    sent.current = text;
    setEditing(true);
  }
  // A note typed just before the list changes is still sent.
  useEffect(() => () => send(typed.current), []);

  const notSaved = refused && (
    <span className="text-[#a35f70] dark:text-[#d4919f]">
      Not saved: {refused}{" "}
      <button onMouseDown={(event) => event.preventDefault()} onClick={() => setNote(current.current, current.current.note)} className="font-semibold underline">Try again</button>
    </span>
  );

  if (!editing) {
    return saved.note ? (
      <div className="ok-recessed-soft rounded-xl p-2.5 flex items-start gap-2">
        <p className="flex-1 min-w-0 text-xs text-sec whitespace-pre-wrap [overflow-wrap:anywhere]">{saved.note}</p>
        {refused ? <span className="text-[11px]">{notSaved}</span> : <Saving keys={[key]} />}
        <button onClick={() => start(saved.note)}
          aria-label={`Edit note on ${title}`} className={iconButton}>
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : (
      <button onClick={() => start("")} className="text-xs font-semibold hover:underline" style={accent}>
        Add note
      </button>
    );
  }
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="sr-only">Private note on {title}</label>
      <textarea id={id} autoFocus value={draft} maxLength={MAX_NOTE} rows={4}
        onChange={(event) => {
          // The field shows the text as it is stored: pasted control characters are left out.
          const field = event.currentTarget;
          const text = cleanNote(field.value);
          if (text !== field.value && text !== draft) caret.current = { field, at: cleanNote(field.value.slice(0, field.selectionStart)).length };
          setDraft(text);
          typed.current = text;
          drafting(key, text !== sent.current);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => send(text), NOTE_PAUSE);
        }}
        onBlur={() => { send(draft); setEditing(false); }}
        onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.blur(); }}
        placeholder="Only you can see this note. It saves as you type."
        className="w-full ok-recessed-soft rounded-xl p-2.5 text-xs text-ink placeholder:text-mut resize-y" />
      <div className="flex items-center justify-between gap-2 text-[11px] text-mut" aria-live="polite">
        <span>{draft !== sent.current ? "Not saved yet" : refused ? notSaved : confirmed ? "Saved" : <Saving keys={[key]} />}</span>
        <span className="font-mono-metric" aria-hidden="true">{draft.length.toLocaleString()} / {MAX_NOTE.toLocaleString()}</span>
      </div>
    </div>
  );
}

function PaperFolders({ saved }: { saved: SavedPaper }) {
  const { folders, file } = useLibrary();
  const [open, setOpen] = useState(false);
  const id = useId();
  const title = saved.paper.title || "Untitled paper";
  const inside = folders.filter((f) => saved.folders.includes(f.id));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {inside.map((f) => (
          <span key={f.id} className="type-badge px-2 py-0.5 rounded-full ok-recessed text-sec inline-flex items-center gap-1 max-w-full">
            <FolderIcon className="w-3 h-3 shrink-0" style={colour(f.colour)} aria-hidden="true" />
            <span className="truncate">{f.name}</span>
          </span>
        ))}
        {folders.length > 0 && (
          <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
            aria-label={`Folders for ${title}`} className="text-xs font-semibold hover:underline" style={accent}>
            {inside.length ? "Change folders" : "Add to folder"}
          </button>
        )}
      </div>
      {open && (
        <fieldset id={id} className="ok-recessed-soft rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <legend className="sr-only">Folders for {title}</legend>
          {folders.map((f) => (
            <label key={f.id} className="flex items-center gap-2 text-xs text-ink cursor-pointer min-w-0">
              <input type="checkbox" checked={saved.folders.includes(f.id)} onChange={(event) => file(saved, f.id, event.target.checked)}
                className="accent-[#757baf] shrink-0" />
              <FolderIcon className="w-3.5 h-3.5 shrink-0" style={colour(f.colour)} aria-hidden="true" />
              <span className="truncate">{f.name}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

function PaperItem({ saved }: { saved: SavedPaper }) {
  const { remove } = useLibrary();
  const paper = saved.paper;
  const title = paper.title || "Untitled paper";
  return (
    <li className="ok-card rounded-2xl space-y-2.5 [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="type-h5 text-ink">{saved.outdated ? `Paper ${paper.id}` : title}</h3>
          {saved.outdated ? (
            <p className="text-xs text-mut">Saved in an older form, so only its ID is shown. You can remove it and save it again.</p>
          ) : (
            <>
              <p className="text-xs text-sec">{authors(saved)}</p>
              <p className="text-xs text-mut">
                {paper.journal || paper.venue || "Venue unknown"} · {paper.year ?? "Year unknown"}
              </p>
            </>
          )}
        </div>
        <button onClick={() => remove(paper.id)} aria-label={`Remove ${title} from library`} title="Remove from library" className={iconButton}>
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <PaperFolders saved={saved} />
      <Note saved={saved} />
      <div className="empty:hidden"><Saving keys={[`paper:${paper.id}`, `folders:${paper.id}`]} /></div>
    </li>
  );
}

function Export() {
  const { page, folders, download } = useLibrary();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("bibtex");
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const folder = folders.find((f) => f.id === page.folder);
  return (
    <div className="relative">
      <button aria-expanded={open} onClick={() => setOpen(!open)} className={`${quiet} flex items-center gap-1.5`}>
        <Download className="w-3.5 h-3.5" /> Export
      </button>
      {open && (
        <form className="ok-float rounded-2xl p-3.5 space-y-3 absolute right-0 top-full mt-2 z-20 w-72 max-w-[calc(100vw-2rem)]"
          onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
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
          <button disabled={busy} className={`${primary} w-full`}>{busy ? "Preparing…" : "Download"}</button>
        </form>
      )}
    </div>
  );
}

function Papers() {
  const { page, folders, loadPage } = useLibrary();
  const folder = folders.find((f) => f.id === page.folder);
  const end = page.offset + page.data.length;
  return (
    <div className="lg:col-span-8 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 id="lib-papers-heading" className="type-h3 text-ink truncate">{folder ? folder.name : "Saved papers & notes"}</h2>
          <span id="lib-saved-count" role="status" className={paperCountClass}>
            {page.loading ? "…" : count(page.total)}<span className="sr-only">{page.q ? " matching" : " papers"}</span>
          </span>
        </div>
        <Export />
      </div>
      {page.data.length === 0 ? (
        <div id="lib-saved-papers" className="ok-card rounded-2xl p-6 text-center text-xs text-mut" aria-busy={page.loading}>
          {page.loading ? "Loading…" : page.q ? "No saved papers match this filter."
            : folder ? "No papers in this folder yet. Use Add to folder on a saved paper." : "No saved papers yet. Use Save on a search result."}
        </div>
      ) : (
        <ul id="lib-saved-papers" aria-labelledby="lib-papers-heading" aria-busy={page.loading} className="space-y-3">
          {page.data.map((saved) => <PaperItem key={saved.paper.id} saved={saved} />)}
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
    <div className="flex items-center gap-2 ok-card rounded-xl px-3 py-2 w-full sm:w-72">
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
          <p role="alert">{error}</p>
          <button className={primary} onClick={refresh}>Try again</button>
        </Message>
      )}
      {status === "ready" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-6">
            <Folders />
            <SavedSearches onSearch={onSearch} />
          </div>
          <Papers />
        </div>
      )}
    </section>
  );
}
