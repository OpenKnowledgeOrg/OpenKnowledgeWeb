/** Only the server can confirm the current session and invite. */
export class AccessDenied extends Error {
  constructor() {
    super("We couldn't confirm your access to the Alpha. Check your session and try again.");
  }
}

export async function sessionGet(path: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(path, {
    signal,
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    headers: { Accept: "application/json, application/problem+json" },
  });
  if (response.status === 401 || response.status === 403) {
    if (!signal.aborted) window.dispatchEvent(new Event("session-denied"));
    throw new AccessDenied();
  }
  return response;
}
