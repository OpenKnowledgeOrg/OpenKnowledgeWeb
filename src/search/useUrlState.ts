import { useCallback, useEffect, useState } from "react";
import { stateFromUrl, urlFromState, type SearchState } from "./params";

/** Keeps the search in the address bar, so back, forward and shared links work. */
export function useUrlState(): [SearchState, (next: SearchState) => void] {
  const [state, setState] = useState(() => stateFromUrl(window.location.search));

  useEffect(() => {
    const onPop = () => setState(stateFromUrl(window.location.search));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next: SearchState) => {
    const search = urlFromState(next);
    if (import.meta.env.MODE !== "preview" && search !== window.location.search) {
      window.history.pushState(null, "", `${window.location.pathname}${search}${window.location.hash}`);
    }
    setState(stateFromUrl(search));
  }, []);

  return [state, navigate];
}
