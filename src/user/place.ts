import type { Import } from "../bibtex/BibImport";
import { withPaper } from "../search/params";

/**
 * Where someone was when they started to sign in, kept in this tab until they are back. The address names the search,
 * so it must not go to the server or the sign-in provider.
 */
const KEY = "ok-sign-in";
// As long as the server gives a sign-in.
const LASTS = 10 * 60 * 1000;

let current: Import | undefined;
let returned: Import | undefined;

/** The import that is open now, if any. */
export function setOpenImport(next: Import | undefined) {
  current = next;
  returned = undefined;
}

/** The import that was open before the sign-in, until it is shown again. */
export function returnedImport() {
  return returned;
}

function write(place: object) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(place));
    return true;
  } catch {
    return false;
  }
}

/** `paper`: what someone wanted to save. False if the open import will be lost: it still runs or is too large. */
export function keepPlace(paper?: string): boolean {
  const { pathname, hash } = window.location;
  const place = { until: Date.now() + LASTS, url: pathname + (paper && !current ? withPaper(hash, paper) : hash) };
  if (current?.done) {
    // Only the entry's key is shown.
    const rows = current.rows.map((row) => ({ ...row, reference: undefined, entry: { ...row.entry, fields: {} } }));
    if (write({ ...place, import: { ...current, rows } })) return true;
  }
  write(place);
  return !current;
}

export function forgetPlace() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Then nothing was kept either.
  }
}

/** Whether the import can be shown. Throws for some that cannot. */
function usable({ done, name, error, reference, rows, problems }: Import) {
  const text = (...values: unknown[]) => values.every((value) => typeof value !== "object" || value === null);
  return done === true && text(name, error, reference)
    && rows.every(({ title, authors, year, entry, skipped, result }) => typeof title === "string"
      && text(authors, year, entry.key, skipped)
      && (!result || ((result.status !== "matched" || result.papers.length > 0)
        && result.papers.every((paper) => typeof paper.id === "string" && text(paper.title, paper.year, paper.authors?.[0])))))
    && problems.every(({ line, key, message }) => typeof line === "number" && text(key, message));
}

/** Before the app starts: a sign-in ends on the home page or in the library. Anywhere else the place is forgotten. */
export function returnToPlace() {
  try {
    const kept = sessionStorage.getItem(KEY);
    forgetPlace();
    // It can be damaged or from another release.
    const place = JSON.parse(kept ?? "null");
    const here = window.location.pathname + window.location.hash;
    if (typeof place?.until !== "number" || place.until < Date.now() || typeof place.url !== "string") return;
    if (place.import && !usable(place.import)) return;
    if (here !== import.meta.env.BASE_URL && here !== place.url) return;
    // Throws for another site.
    if (here !== place.url) window.history.replaceState(null, "", place.url);
    returned = place.import;
  } catch {
    // The page then starts as usual.
  }
}
