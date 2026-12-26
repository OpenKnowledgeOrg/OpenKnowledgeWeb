import { createContext, Fragment, useContext } from "react";
import type { Author } from "../api/authors";
import { authorUrl } from "./url";

/** Opens an author's page in the app. `current` is the author whose page is open: their name is not linked there. */
export const AuthorLinks = createContext<{ open: (id: string) => void; current?: string }>({ open: () => {} });

/**
 * Names in order, each a link if its ID is known. A click on a link never reaches the card around it.
 * `matched` is the name of the author whose page is open. It follows at the end if it is not among `authors`.
 */
export function AuthorNames({ authors, more, matched }: { authors: Author[]; more: number; matched?: string | null | undefined }) {
  const { open, current } = useContext(AuthorLinks);
  const missing = current && matched && !authors.some(({ name, id }) => id === current || (id === null && name === matched));
  return (
    <>
      {authors.map(({ name, id }, i) => (
        <Fragment key={i}>
          {i > 0 && ", "}
          {id === null ? name : id === current ? <strong className="font-semibold">{name}</strong> : (
            <a
              href={authorUrl({ id })}
              onClick={(event) => {
                event.stopPropagation();
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                open(id);
              }}
              className="underline decoration-dotted underline-offset-2 hover:decoration-solid hover:text-ink"
            >
              {name}
            </a>
          )}
        </Fragment>
      ))}
      {missing ? (
        <>{more > 1 ? ` and ${more.toLocaleString()} more, including ` : " and "}<strong className="font-semibold">{matched}</strong></>
      ) : more > 0 && ` and ${more.toLocaleString()} more`}
    </>
  );
}
