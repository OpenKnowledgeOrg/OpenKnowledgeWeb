import { useCallback, useEffect, useRef, useState } from "react";
import { authorFromUrl, authorUrl, type AuthorState } from "../author/url";
import { GRAPH_ENABLED, LIBRARY_URL } from "../features";
import { EMPTY_STATE, fragmentFromState, graphFragment, graphFromUrl, paperFromUrl, searchFromUrl, stateFromUrl, withPaper, type GraphScope, type SearchState } from "./params";

/** Pages with a fixed text, by their fragment. */
const PAGES = { "#platform": "features", "#contact": "contact" } as const;
type PageName = typeof PAGES[keyof typeof PAGES];

/** What an address shows. `search` is null where there is none: in the library, on an author's page, on PAGES and in some graphs. */
function read({ pathname, hash }: Pick<Location, "pathname" | "hash">) {
  const library = pathname === LIBRARY_URL;
  const author = authorFromUrl({ pathname, hash });
  const page = library || author ? undefined : (PAGES as Record<string, PageName | undefined>)[hash];
  const other = library || author || page;
  const graph = GRAPH_ENABLED && !other ? graphFromUrl(hash) : undefined;
  return { library, author, page, paper: paperFromUrl(hash), search: other ? null : graph ? searchFromUrl(hash) : stateFromUrl(hash), graph };
}

/**
 * Keeps the search and the selected paper in the URL fragment, so back, forward, reload and shared links work. Other
 * fragments mean no search. While an address holds no search, the last one stays in memory.
 */
export function useUrlState() {
  const [place, setPlace] = useState(() => read(window.location));
  const [state, setState] = useState(place.search ?? EMPTY_STATE);
  // A step back to close a paper takes a moment.
  const closing = useRef(false);

  const show = useCallback((address: Pick<Location, "pathname" | "hash">) => {
    const next = read(address);
    setPlace(next);
    // For the same search, the results are still there.
    if (next.search) setState((state) => fragmentFromState(state) === fragmentFromState(next.search!) ? state : next.search!);
  }, []);

  useEffect(() => {
    const onPop = () => {
      closing.current = false;
      show(window.location);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((url: string, change: () => void = () => window.history.pushState(null, "", url)) => {
    const { pathname, search, hash } = window.location;
    if (url !== pathname + search + hash) change();
    show(new URL(url, "https://app.invalid"));
  }, []);

  const navigate = useCallback((next: SearchState) => {
    const fragment = fragmentFromState(next);
    go(import.meta.env.BASE_URL + fragment);
    // Also asks again for the same search.
    setState(stateFromUrl(fragment));
  }, []);

  const openLibrary = useCallback(() => go(LIBRARY_URL), []);
  const openAuthor = useCallback((next: AuthorState) => go(authorUrl(next)), []);
  const openPage = useCallback((page: PageName) => {
    go(import.meta.env.BASE_URL + Object.entries(PAGES).find(([, name]) => name === page)![0]);
  }, []);

  const openGraph = useCallback((scope: GraphScope) => go(import.meta.env.BASE_URL + graphFragment(state, scope, !!place.search)), [place, state]);

  /** Goes on with the search that was open before the library, an author page or a graph. */
  const backToSearch = useCallback(() => {
    if (!place.search || place.graph) go(import.meta.env.BASE_URL + fragmentFromState(state));
  }, [place, state]);

  /**
   * Selects a paper of the list at this address, or none. Only `covers`, for a paper shown over the list, adds a step
   * for Back, and closing the paper takes that step back. Until it is done, a second click does nothing.
   */
  const selectPaper = useCallback((id: string | undefined, covers = false) => {
    const { history, location } = window;
    if (closing.current) return;
    if (!id && history.state?.covers) {
      closing.current = true;
      return history.back();
    }
    const url = location.pathname + location.search + withPaper(location.hash, id);
    const step = covers && !history.state?.covers;
    go(url, () => step ? history.pushState({ covers }, "", url) : history.replaceState(history.state, "", url));
  }, []);

  return { state, navigate, ...place, openLibrary, openAuthor, openPage, openGraph, backToSearch, selectPaper };
}
