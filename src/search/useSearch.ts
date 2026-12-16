import { useCallback, useEffect, useState } from "react";
import { SearchError, searchPapers } from "../api/client";
import type { SearchResponse } from "../api/types";
import type { SearchState } from "./params";

export type SearchResult =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; response: SearchResponse }
  | { status: "error"; error: SearchError };

type Settled = { state: SearchState; attempt: number } & (
  | { status: "success"; response: SearchResponse }
  | { status: "error"; error: SearchError }
);

/**
 * Fetches the page that `state` describes. A newer search aborts the older one,
 * and an answer is only shown for the exact request it belongs to, so a slow
 * reply can never replace a newer list.
 */
export function useSearch(state: SearchState): { result: SearchResult; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    if (!state.q) return;
    const controller = new AbortController();
    searchPapers(state, controller.signal).then(
      (response) => {
        if (!controller.signal.aborted) setSettled({ state, attempt, status: "success", response });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const searchError =
          error instanceof SearchError
            ? error
            : new SearchError("unexpected", "Something went wrong while searching.");
        setSettled({ state, attempt, status: "error", error: searchError });
      },
    );
    return () => controller.abort();
  }, [state, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  let result: SearchResult;
  if (!state.q) result = { status: "idle" };
  else if (!settled || settled.state !== state || settled.attempt !== attempt) result = { status: "loading" };
  else if (settled.status === "success") result = { status: "success", response: settled.response };
  else result = { status: "error", error: settled.error };

  return { result, retry };
}
