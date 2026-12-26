import { useCallback, useEffect, useState } from "react";
import { authorFromUrl, authorUrl, type AuthorState } from "../author/url";
import { LIBRARY_URL } from "../features";
import { EMPTY_STATE, fragmentFromState, stateFromUrl, type SearchState } from "./params";

const inLibrary = () => window.location.pathname === LIBRARY_URL;
const author = () => authorFromUrl(window.location);
const away = () => inLibrary() || author() !== null;

const push = (url: string) => window.history.pushState(null, "", url);

/**
 * Keeps the search in the URL fragment, so back, forward and shared links work. Other fragments mean no search.
 * The library and the author pages have their own addresses, which never hold a search: the last one stays in
 * memory meanwhile.
 */
export function useUrlState() {
  const [state, setState] = useState(() => away() ? EMPTY_STATE : stateFromUrl(window.location.hash));
  const [library, setLibrary] = useState(inLibrary);
  const [authorState, setAuthor] = useState(author);

  useEffect(() => {
    const onPop = () => {
      setLibrary(inLibrary());
      setAuthor(author());
      if (away()) return;
      const next = stateFromUrl(window.location.hash);
      // Back from there, the results are still there.
      setState((state) => fragmentFromState(state) === fragmentFromState(next) ? state : next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next: SearchState) => {
    const fragment = fragmentFromState(next);
    const { hash, pathname, search } = window.location;
    if (away()) push(import.meta.env.BASE_URL + fragment);
    else if (fragment !== hash) push(pathname + search + fragment);
    setLibrary(false);
    setAuthor(null);
    setState(stateFromUrl(fragment));
  }, []);

  const openLibrary = useCallback(() => {
    if (!inLibrary()) push(LIBRARY_URL);
    setLibrary(true);
    setAuthor(null);
  }, []);

  const openAuthor = useCallback((next: AuthorState) => {
    const url = authorUrl(next);
    if (url !== window.location.pathname + window.location.hash) push(url);
    setLibrary(false);
    setAuthor(next);
  }, []);

  /** Goes on with the search that was open before the library or an author page. */
  const backToSearch = useCallback(() => {
    if (away()) push(import.meta.env.BASE_URL + fragmentFromState(state));
    setLibrary(false);
    setAuthor(null);
  }, [state]);

  return { state, navigate, library, openLibrary, author: authorState, openAuthor, backToSearch };
}
