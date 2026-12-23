import { useCallback, useEffect, useState } from "react";
import { fragmentFromState, stateFromUrl, type SearchState } from "./params";

/** Keeps the search in the URL fragment, so back, forward and shared links work. Other fragments mean no search. */
export function useUrlState(): [SearchState, (next: SearchState) => void] {
  const [state, setState] = useState(() => stateFromUrl(window.location.hash));

  useEffect(() => {
    const onPop = () => setState(stateFromUrl(window.location.hash));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next: SearchState) => {
    const fragment = fragmentFromState(next);
    const { hash, pathname, search } = window.location;
    if (import.meta.env.MODE !== "preview" && fragment !== hash) {
      window.history.pushState(null, "", pathname + search + fragment);
    }
    setState(stateFromUrl(fragment));
  }, []);

  return [state, navigate];
}
