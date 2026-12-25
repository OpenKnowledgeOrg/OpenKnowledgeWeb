import { CloudUpload, FileUp, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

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
