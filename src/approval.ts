import { useSyncExternalStore } from "react";

const KEY = "ok-approval";
/** Raise it when the approval window says something new, so that everyone is asked again. */
const VERSION = "1";

function read() {
  try {
    return localStorage.getItem(KEY) === VERSION;
  } catch {
    return false;
  }
}

let stored = read();
// Approved, but the browser stores nothing: counts until this page is closed.
let unstored = false;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

export function approve() {
  try {
    localStorage.setItem(KEY, VERSION);
  } catch {
    // Storage is blocked.
  }
  stored = read();
  unstored = !stored;
  changed();
}

export function withdraw() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Then nothing is stored either.
  }
  stored = unstored = false;
  changed();
}

/** Another tab may have approved or withdrawn, also while this page was in the back cache. */
function recheck(event: Event) {
  const next = read();
  if (next === stored) return;
  stored = next;
  changed();
  if (next) return;
  // The app's own listeners would still ask the server, and an open feedback form outlives the app.
  event.stopImmediatePropagation();
  setTimeout(() => location.reload());
}
// Registered before the app's listeners, so it runs first.
for (const type of ["storage", "pageshow", "focus"]) window.addEventListener(type, recheck);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Whether the visitor approved. Until then nothing may be sent to the server. */
export function useApproved() {
  return useSyncExternalStore(subscribe, () => stored || unstored);
}
