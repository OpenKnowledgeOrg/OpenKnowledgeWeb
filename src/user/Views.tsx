import { CloudUpload, FileUp, FolderPlus, Layers, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

const accent = { color: "var(--accent-primary-text)" };

const countClass = "font-mono-metric text-[11px] px-1.5 py-0.5 rounded-full ok-recessed text-sec";
const paperCountClass = "font-mono-metric text-xs font-semibold px-2 py-0.5 rounded-full ok-recessed text-sec";

export function Library({ notify }: { notify: (message: string) => void }) {
  const [showFolder, setShowFolder] = useState(false);
  return (
    <section id="view-library" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="type-h1 text-ink">My Library</h1>
          <p className="text-xs text-sec mt-1">Organize saved papers into folders, capture reading notes, and revisit saved discovery queries.</p>
        </div>
        <div className="flex items-center gap-2 ok-card rounded-xl px-3 py-2 w-full sm:w-72">
          <Search className="w-4 h-4 text-mut shrink-0" />
          <input disabled id="lib-note-search" aria-label="Filter saved papers and notes" placeholder="Filter saved papers & notes..." className="w-full bg-transparent text-xs text-ink placeholder:text-mut cursor-not-allowed" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="type-h6 text-mut">FOLDERS</h2>
                <span id="lib-folder-count" className={countClass}>—</span>
              </div>
              <button
                aria-expanded={showFolder}
                onClick={() => {
                  if (!showFolder) notify("Folders aren't available yet.");
                  setShowFolder(!showFolder);
                }}
                className="text-xs font-semibold hover:underline flex items-center gap-1" style={accent}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                New Folder
              </button>
            </div>
            {showFolder && (
              <div id="lib-new-folder-row" className="ok-card rounded-2xl p-2.5 flex items-center gap-2">
                <input disabled aria-label="Folder name" placeholder="Folder name..." className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-mut px-2 cursor-not-allowed" />
                <button disabled className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#757baf] cursor-not-allowed">Add</button>
              </div>
            )}
            <div id="lib-folders-list" className="space-y-2">
              <button disabled className="w-full ok-card ok-card-selected rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left cursor-not-allowed">
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl ok-recessed flex items-center justify-center shrink-0 text-[#757baf]">
                    <Layers className="w-3.5 h-3.5" />
                  </span>
                  <span className="type-h5 text-ink truncate">All Saved Papers</span>
                </span>
                <span className={paperCountClass}>—</span>
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="type-h6 text-mut">SAVED SEARCHES</h2>
              <span id="lib-search-count" className={countClass}>—</span>
            </div>
            <div id="lib-saved-searches" className="ok-card rounded-2xl p-4 text-xs text-mut">Saved searches aren’t available yet.</div>
          </div>
        </div>
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2">
            <h2 id="lib-papers-heading" className="type-h3 text-ink">Saved papers &amp; notes</h2>
            <span id="lib-saved-count" className={paperCountClass}>—</span>
          </div>
          <div id="lib-saved-papers" className="ok-card rounded-2xl p-6 text-center text-xs text-mut">
            Saved papers, notes and folders aren’t available yet.
          </div>
        </div>
      </div>
    </section>
  );
}

export function Bibliography({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      id="bib-modal"
      aria-labelledby="bib-title"
      aria-describedby="bib-status"
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-lg p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px]"
      onCancel={onClose}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
    >
      <div className="flex items-center justify-between pb-3 border-b ok-divider">
        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-[#757baf]" />
          <h3 id="bib-title" className="type-h4 text-ink">Import BibTeX (.bib) Reference List</h3>
        </div>
        <button aria-label="Close import dialog" onClick={onClose} className="text-mut hover:text-ink"><X className="w-4 h-4" /></button>
      </div>
      <p className="text-xs text-sec">Import a <span className="font-mono-metric">.bib</span> file to match papers by DOI or title and launch a citation map.</p>
      <div className="rounded-2xl ok-recessed-soft p-5 text-center space-y-3">
        <CloudUpload className="w-7 h-7 mx-auto text-[#757baf]" />
        <button disabled className="inline-block px-3.5 py-1.5 rounded-xl ok-card text-xs font-semibold text-ink cursor-not-allowed">
          Choose local .bib file
        </button>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2 border-t ok-divider">
        <p id="bib-status" className="mr-auto text-xs text-sec">Import isn’t available yet.</p>
        <button onClick={onClose} className="px-3.5 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec">Close</button>
      </div>
    </dialog>
  );
}
