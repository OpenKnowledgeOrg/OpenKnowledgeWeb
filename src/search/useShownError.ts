import { SearchError, searchUnavailable } from "../api/client";
import { useSignInRequired } from "../user/Session";

/**
 * Only the session tells whether signing in would help after a refused request. Until it is
 * known this returns undefined. Unless a sign-in is required, a refusal is an outage,
 * and only then its reference is offered.
 */
export function useShownError(error: SearchError | undefined): SearchError | undefined {
  const signInRequired = useSignInRequired();
  if (error?.kind !== "access") return error;
  if (signInRequired === undefined) return undefined;
  return signInRequired ? new SearchError("access", error.message) : searchUnavailable(error.reference);
}
