import { isAuthorId, type AuthorSort } from "../api/authors";
import { AUTHOR_URL } from "../features";
import { parseOffset } from "../search/params";

/** What an author page's address holds. The ID is empty if the address has no valid one. */
export interface AuthorState {
  id: string;
  sort: AuthorSort;
  offset: number;
}

/** Everything after the "#", as for a search, so one file serves every author. */
export function authorUrl({ id, sort = "citations", offset = 0 }: Pick<AuthorState, "id"> & Partial<AuthorState>) {
  return `${AUTHOR_URL}#id=${id}${sort === "year" ? "&sort=year" : ""}${offset ? `&offset=${offset}` : ""}`;
}

/** The author page at this address, or null if it is another page. */
export function authorFromUrl({ pathname, hash }: Pick<Location, "pathname" | "hash">): AuthorState | null {
  if (pathname !== AUTHOR_URL) return null;
  const params = new URLSearchParams(hash.slice(1));
  const id = params.get("id");
  return {
    id: isAuthorId(id) ? id : "",
    sort: params.get("sort") === "year" ? "year" : "citations",
    offset: parseOffset(params.get("offset")),
  };
}
