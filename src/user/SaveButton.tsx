import { Bookmark, BookmarkCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { PANEL, usePopover } from "../components/overlay";
import { FolderPicker } from "./Folders";
import { LibraryNotice, useLibrary } from "./LibraryState";
import { useAccount } from "./Session";

/**
 * Saves a paper and opens a panel with its folders. For a saved paper it only opens the panel, which can also remove
 * it. It says "Saved" only once the server confirmed it. Without an account it says that nothing was saved.
 */
export function SaveButton({ id, label, className }: { id: string; label: string; className: string }) {
  const { status, known, writes, check, save, remove, refusal, foldersRead, readFolders } = useLibrary();
  const { csrf } = useAccount();
  const { button, panel, close } = usePopover();
  // The content stays once it was opened, so that a folder name typed in it survives a click outside.
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  // Asked again once a session arrives: the button may have been shown before it.
  useEffect(() => check(id), [id, csrf]);
  const key = `paper:${id}`;
  const kept = status !== "signed-out" && known[id];
  const saved = !!kept;
  const pending = writes.pending.has(key);
  const stopped = writes.stopped.some((s) => s.key === key);
  // `saved` is what was asked for last, so a stopped removal means the paper is still in the library.
  const text = stopped ? (saved ? "Not saved" : "Not removed") : pending ? (saved ? "Saving…" : "Removing…") : saved ? "Saved" : label;
  const hint = !stopped ? undefined
    : saved ? "Not saved yet. The message below says why." : "Still in your library: it couldn’t be removed. The message below says why.";
  const Icon = saved && !pending ? BookmarkCheck : Bookmark;
  const removing = pending && !saved;
  useEffect(() => {
    if (saved) return;
    close();
    setOpened(false);
  }, [id, saved]);

  async function load() {
    setFailed(false);
    setFailed(!(await readFolders(id)));
  }
  function click(event: MouseEvent) {
    // The browser then opens or closes the panel, unless this is prevented. A double click does not close it again.
    if (removing || event.detail > 1 || !save(id)) return event.preventDefault();
    setOpened(true);
    void load();
  }
  return (
    <>
      <button {...button} className={`${className} aria-disabled:opacity-60`} aria-disabled={removing} onClick={click} title={hint}>
        <Icon className={`w-3.5 h-3.5 ${saved && !pending ? "text-[#757baf]" : ""}`} />
        <span>{text}</span>
      </button>
      <div {...panel} role="group" aria-label="Saved paper" className={PANEL}>
        {opened && saved && (
          <div className="space-y-3">
            <p role="status" className="font-semibold">{stopped ? "Not saved yet" : pending ? "Saving…" : "Saved to your library"}</p>
            <LibraryNotice notice={refusal} />
            {foldersRead && typeof kept === "object" ? <FolderPicker paper={id} inside={kept.folders} />
              : failed ? (
                <p className="text-sec">
                  Your folders couldn’t be loaded.{" "}
                  <button onClick={load} className="font-semibold underline">Try again</button>
                </p>
              ) : <p className="text-mut">Loading your folders…</p>}
            <button onClick={() => { close(); void remove(id); }}
              className="w-full pt-2.5 border-t ok-divider flex items-center gap-1.5 font-semibold text-[#a35f70] dark:text-[#d4919f] hover:underline">
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Remove from library
            </button>
          </div>
        )}
      </div>
    </>
  );
}
