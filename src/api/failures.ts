/** How long the form offers the reference of an error. */
const RECENT_MS = 10 * 60_000;

// In memory only, so a reload forgets it.
let last: { reference: string; at: number } | undefined;

/** The server's random ID of a request, which finds its entry in our log. Other answers, such as a proxy's, have none. */
export function referenceOf(response: Response) {
  const id = response.headers.get("X-Request-ID") ?? "";
  return /^[0-9a-f]{32}$/.test(id) ? id : undefined;
}

/**
 * Remembers an unexpected error, not a refusal, and returns its reference. Not for an unreadable answer,
 * which can also be one that the page itself stopped reading.
 */
export function failed(response: Response) {
  const reference = referenceOf(response);
  if (reference) last = { reference, at: Date.now() };
  return reference;
}

export function recentReference() {
  return last && Date.now() - last.at < RECENT_MS ? last.reference : undefined;
}
