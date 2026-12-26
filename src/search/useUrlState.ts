import { useCallback, useEffect, useState } from "react";
import { LIBRARY_URL } from "../features";
import { EMPTY_STATE, fragmentFromState, stateFromUrl, type SearchState } from "./params";

const inLibrary = () => window.location.pathname === LIBRARY_URL;

function push(url: string) {
  // The static preview runs in a frame without an address of its own.
  if (import.meta.env.MODE !== "preview") window.history.pushState(null, "", url);
}

/**
 * Keeps the search in the URL fragment, so back, forward and shared links work. Other fragments mean no search.
 * The library has its own address, which never holds a search: the last one stays in memory meanwhile.
 */
export function useUrlState() {
  const [state, setState] = useState(() => inLibrary() ? EMPTY_STATE : stateFromUrl(window.location.hash));
  const [library, setLibrary] = useState(inLibrary);

  useEffect(() => {
    const onPop = () => {
      setLibrary(inLibrary());
      if (inLibrary()) return;
      const next = stateFromUrl(window.location.hash);
      // Back from the library, the results are still there.
      setState((state) => fragmentFromState(state) === fragmentFromState(next) ? state : next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next: SearchState) => {
    const fragment = fragmentFromState(next);
    const { hash, pathname, search } = window.location;
    if (inLibrary()) push(import.meta.env.BASE_URL + fragment);
    else if (fragment !== hash) push(pathname + search + fragment);
    setLibrary(false);
    setState(stateFromUrl(fragment));
  }, []);

  const openLibrary = useCallback(() => {
    if (!inLibrary()) push(LIBRARY_URL);
    setLibrary(true);
  }, []);

  /** Goes on with the search that was open before the library. */
  const leaveLibrary = useCallback(() => {
    if (inLibrary()) push(import.meta.env.BASE_URL + fragmentFromState(state));
    setLibrary(false);
  }, [state]);

  return { state, navigate, library, openLibrary, leaveLibrary };
}
