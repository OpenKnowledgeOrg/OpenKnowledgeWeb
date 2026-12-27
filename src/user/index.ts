import { referenceOf } from "../api/failures";

/** Only the server can confirm the current session and invite. */
export class AccessDenied extends Error {
  constructor(readonly reference: string | undefined) {
    super("We couldn't confirm your access to the Alpha. Check your session and try again.");
  }
}

export const sameOrigin = {
  credentials: "same-origin",
  mode: "same-origin",
  redirect: "error",
  cache: "no-store",
  // Under the page's no-referrer policy, Safari sends `Origin: null` with a POST and the API refuses it.
  referrerPolicy: "strict-origin",
} satisfies RequestInit;

/** Sends a GET, or a POST if there is a JSON body. */
export async function sessionFetch(path: string, signal: AbortSignal, body?: object): Promise<Response> {
  const response = await fetch(path, {
    ...sameOrigin,
    signal,
    headers: {
      Accept: "application/json, application/problem+json",
      ...(body && { "Content-Type": "application/json" }),
    },
    ...(body && { method: "POST", body: JSON.stringify(body) }),
  });
  if (response.status === 401 || response.status === 403) {
    if (!signal.aborted) window.dispatchEvent(new Event("session-denied"));
    throw new AccessDenied(referenceOf(response));
  }
  return response;
}
