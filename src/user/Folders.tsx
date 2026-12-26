import { Folder as FolderIcon, FolderPlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { COLOURS, MAX_NAME, type Colour, type Folder } from "../api/library";
import { useLibrary } from "./LibraryState";

export const accent = { color: "var(--accent-primary-text)" };
export const primary = "px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[var(--accent-fill)] disabled:opacity-50";
export const iconButton = "p-1.5 rounded-lg text-mut hover:text-ink hover:bg-black/5 dark:hover:bg-white/5 shrink-0";
const colourNames: Record<Colour, string> = {
  accent: "Lavender", grey: "Grey", red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", blue: "Blue", pink: "Pink",
};
export const colour = (name: Colour) => ({ color: `var(--folder-${name})` });

/** After `focusBack()`, the next element shown with `target` gets the focus, such as the button that opened a form. */
export function useFocusBack() {
  const target = useRef<HTMLButtonElement>(null);
  const wanted = useRef(false);
  useEffect(() => {
    if (!wanted.current || !target.current) return;
    wanted.current = false;
    target.current.focus();
  });
  return { target, focusBack: () => { wanted.current = true; } };
}

/** Moves the focus to a heading if the element that had it is gone. Waits for the page and a closing question. */
export function rescueFocus(heading: string) {
  setTimeout(() => {
    if (!document.activeElement || document.activeElement === document.body) document.getElementById(heading)?.focus();
  });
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

export function FolderForm({ initial, submit, cancel, label }: {
  initial?: Folder;
  /** Answers with what is wrong, if anything. */
  submit: (name: string, colour: Colour) => string | null;
  cancel: () => void;
  label: string;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [chosen, setChosen] = useState<Colour>(initial?.colour ?? "accent");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  return (
    <form className="ok-card rounded-2xl p-2.5 space-y-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        const wrong = submit(name.trim(), chosen);
        setError(wrong);
        if (!wrong) cancel();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Closes the form, not the panel it is in.
        event.preventDefault();
        cancel();
      }}>
      <div className="flex items-center gap-2">
        <input autoFocus required maxLength={MAX_NAME} value={name} onChange={(event) => { setName(event.target.value); setError(null); }}
          aria-label="Folder name" aria-invalid={!!error} aria-describedby={error ? errorId : undefined} placeholder="Folder name..."
          className="min-w-0 flex-1 bg-transparent ok-field rounded-lg text-xs text-ink placeholder:text-mut px-2 py-1" />
        <button disabled={!name.trim()} className={primary}>{label}</button>
        <button type="button" onClick={cancel} aria-label="Cancel" className={iconButton}><X className="w-3.5 h-3.5" /></button>
      </div>
      {error && <p id={errorId} role="alert" className="px-2 text-xs text-[var(--rose-text)]">{error}</p>}
      <div className="px-2"><ColourPicker value={chosen} onChange={setChosen} /></div>
    </form>
  );
}

/** Says whether a change is still on its way. Nothing while the server has confirmed everything for it. */
export function Saving({ keys }: { keys: string[] }) {
  const { writes } = useLibrary();
  if (writes.stopped.some((s) => keys.includes(s.key))) return <span className="text-[11px] text-[var(--rose-text)]">Not saved</span>;
  if (keys.some((key) => writes.pending.has(key))) return <span className="text-[11px] text-mut">Saving…</span>;
  return null;
}

/** The folders of one saved paper as checkboxes, and a form for a new one that the paper goes into. */
export function FolderPicker({ paper, inside }: { paper: string; inside: string[] }) {
  const { folders, file, createFolder } = useLibrary();
  const [adding, setAdding] = useState(false);
  const { target, focusBack } = useFocusBack();
  return (
    <div className="space-y-2">
      {folders.length > 0 && (
        <fieldset>
          <legend className="sr-only">Folders</legend>
          {folders.map((f) => (
            <label key={f.id} className="flex items-center gap-2 py-1 cursor-pointer min-w-0">
              <input type="checkbox" checked={inside.includes(f.id)}
                onChange={(event) => {
                  file(paper, f.id, event.target.checked);
                  // Taken out of the folder that the library page shows, the paper leaves the list.
                  rescueFocus("lib-papers-heading");
                }}
                className="accent-[#757baf] shrink-0" />
              <FolderIcon className="w-3.5 h-3.5 shrink-0" style={colour(f.colour)} aria-hidden="true" />
              <span className="truncate">{f.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {adding ? (
        <FolderForm label="Add" submit={(name, colour) => createFolder(name, colour, paper)}
          cancel={() => { focusBack(); setAdding(false); }} />
      ) : (
        <button ref={target} onClick={() => setAdding(true)} className="font-semibold hover:underline flex items-center gap-1 py-1" style={accent}>
          <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" /> New folder
        </button>
      )}
      <div className="empty:hidden"><Saving keys={[`folders:${paper}`]} /></div>
    </div>
  );
}
