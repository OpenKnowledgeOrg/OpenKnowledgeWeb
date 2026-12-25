import { Bookmark, BookmarkCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useLibrary } from "./LibraryState";
import { useAccount } from "./Session";

/**
 * Saves a paper, or removes it again. It says "Saved" only once the server confirmed it.
 * Without an account it says that nothing was saved.
 */
export function SaveButton({ id, label, className }: { id: string; label: string; className: string }) {
  const { status, known, writes, check, save, remove } = useLibrary();
  const [busy, setBusy] = useState(false);
  const { csrf } = useAccount();
  // Asked again once a session arrives: the button may have been shown before it.
  useEffect(() => check(id), [id, csrf]);
  const key = `paper:${id}`;
  const saved = status !== "signed-out" && !!known[id];
  const pending = writes.pending.has(key);
  const stopped = writes.stopped.some((s) => s.key === key);
  // `saved` is what was asked for last, so a stopped removal means the paper is still in the library.
  const text = stopped ? (saved ? "Not saved" : "Not removed") : pending ? (saved ? "Saving…" : "Removing…") : saved ? "Saved" : label;
  const hint = stopped
    ? (saved ? "Not saved yet. The message below says why." : "Still in your library: it couldn’t be removed. The message below says why.")
    : saved && !pending ? "Saved. Select to remove it from your library." : undefined;
  const Icon = saved && !pending ? BookmarkCheck : Bookmark;
  async function toggle() {
    setBusy(true);
    await (saved ? remove(id) : save(id));
    setBusy(false);
  }
  return (
    <button className={className} aria-pressed={saved} disabled={busy || pending} onClick={toggle}
      title={hint}>
      <Icon className={`w-3.5 h-3.5 ${saved && !pending ? "text-[#757baf]" : ""}`} />
      <span>{text}</span>
    </button>
  );
}
