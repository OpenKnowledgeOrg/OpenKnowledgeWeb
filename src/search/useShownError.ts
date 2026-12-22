import { searchUnavailable, type SearchError } from "../api/client";
import { usePublicSearch } from "../user/Session";

/**
 * Only the session tells whether signing in would help after a refused request. Until it is
 * known this returns undefined. With public search nobody has to sign in, so a refusal is an outage.
 */
export function useShownError(error: SearchError | undefined): SearchError | undefined {
  const publicSearch = usePublicSearch();
  if (error?.kind !== "access") return error;
  if (publicSearch === undefined) return undefined;
  return publicSearch ? searchUnavailable() : error;
}
