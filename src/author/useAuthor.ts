import { useCallback, useEffect, useState } from "react";
import { authorPage, type AuthorPage } from "../api/authors";
import { SearchError } from "../api/client";
import type { AuthorState } from "./url";

type Settled = { key: string } & ({ page: AuthorPage; error?: undefined } | { page?: undefined; error: SearchError });

/**
 * One page of an author's papers, and the header. It stays while sorting and paging, as only the first page has the
 * totals, years, fields and venues. An address that starts on a later page also asks for the first one to get them.
 */
export function useAuthor({ id, sort, offset }: AuthorState) {
  const [attempt, setAttempt] = useState(0);
  const [header, setHeader] = useState<AuthorPage>();
  const [settled, setSettled] = useState<Settled>();
  const key = `${sort} ${offset} ${attempt}`;
  const known = header !== undefined;

  useEffect(() => {
    const controller = new AbortController();
    // The app answers within 44 s, as for paper details.
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(50000)]);
    async function load() {
      if (!id) throw new SearchError("missing", "This address has no valid author ID.");
      const [page, first] = await Promise.all([
        authorPage(id, sort, offset, signal),
        // The papers are still shown if this one fails.
        offset > 0 && !known ? authorPage(id, sort, 0, signal).catch(() => undefined) : undefined,
      ]);
      return { page, first: offset === 0 ? page : first };
    }
    load().then(
      ({ page, first }) => {
        if (controller.signal.aborted) return;
        // The server leaves the totals out if they take too long, so keep those that came before from the same index.
        if (first) setHeader((old) => old && old.citation_count !== null && old.meta.snapshot === first.meta.snapshot ? old : first);
        setSettled({ key, page });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setSettled({
          key,
          error: error instanceof SearchError ? error : new SearchError("unexpected", "Could not load this author page."),
        });
      },
    );
    return () => controller.abort();
    // `known` only decides about an extra request, so it must not start one.
  }, [id, sort, offset, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = settled?.key === key ? settled : undefined;
  return { page: current?.page, error: current?.error, header: header ?? current?.page, retry };
}
