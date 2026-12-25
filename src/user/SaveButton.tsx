import { Bookmark, BookmarkCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useLibrary } from "./LibraryState";

/**
 * Saves a paper, or removes it again. It says "Saved" only once the server confirmed it.
 * Without an account it says that nothing was saved.
 */
export function SaveButton({ id, label, className }: { id: string; label: string; className: string }) {
  const { status, known, writes, check, save, remove } = useLibrary();
  const [busy, setBusy] = useState(false);
  useEffect(() => check(id), [id]);
  const key = `paper:${id}`;
  const saved = status !== "signed-out" && !!known[id];
  const pending = writes.pending.has(key);
  const stopped = writes.stopped.some((s) => s.key === key);
  const text = stopped ? "Not saved" : pending ? (saved ? "Saving…" : "Removing…") : saved ? "Saved" : label;
  const Icon = saved && !pending ? BookmarkCheck : Bookmark;
  async function toggle() {
    setBusy(true);
    await (saved ? remove(id) : save(id));
    setBusy(false);
  }
  return (
    <button className={className} aria-pressed={saved} disabled={busy || pending} onClick={toggle}
      title={saved && !pending ? "Saved. Select to remove it from your library." : undefined}>
      <Icon className={`w-3.5 h-3.5 ${saved && !pending ? "text-[#757baf]" : ""}`} />
      <span>{text}</span>
    </button>
  );
}
