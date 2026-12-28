import { unsent } from "feedback-kit";
import { X } from "lucide-react";
import {
  createContext, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ComponentProps,
} from "react";
import { sameOrigin } from ".";
import { useDismiss } from "../components/overlay";
import { LIBRARY_URL, PRIVACY_URL } from "../features";
import { forgetPlace, keepPlace } from "./place";

type Session = {
  mode: "disabled" | "dev" | "workos";
  public_search: boolean;
  authenticated: boolean;
  csrf_token: string | null;
  // Missing from servers before feedback.
  feedback?: boolean;
  // Missing from servers before sending to Zotero.
  zotero?: boolean;
};

/** Null means refused. Throws if the session could not be read. */
export async function readSession(signal: AbortSignal): Promise<Session | null> {
  const response = await fetch("/api/v1/session", { ...sameOrigin, signal });
  if (response.status === 403) return null;
  if (!response.ok) throw new Error();
  const session: Session = await response.json();
  if (!["disabled", "dev", "workos"].includes(session.mode)) throw new Error();
  if (typeof session.public_search !== "boolean") throw new Error();
  if (session.feedback !== undefined && typeof session.feedback !== "boolean") throw new Error();
  if (session.zotero !== undefined && typeof session.zotero !== "boolean") throw new Error();
  if (session.authenticated === true) {
    if (session.mode === "disabled" || typeof session.csrf_token !== "string" || !session.csrf_token) {
      throw new Error();
    }
  } else if (session.authenticated !== false || session.csrf_token !== null) {
    throw new Error();
  }
  return session;
}

function postLogout(token: string) {
  return fetch("/api/v1/auth/logout", {
    ...sameOrigin,
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
    body: "{}",
    signal: AbortSignal.timeout(10000),
  });
}

async function signOut(token: string, hosted: boolean) {
  // A lost response may still leave a hosted sign-out redirect for the same token.
  const response = await postLogout(token).catch((error: unknown) => {
    if (!hosted) throw error;
    return postLogout(token);
  });
  if (!response.ok) throw new Error();
  const { redirect_url }: { redirect_url: unknown } = await response.json();
  if (typeof redirect_url !== "string") throw new Error();
  const url = new URL(redirect_url, location.origin);
  const trusted = (url.protocol === "http:" || url.protocol === "https:") &&
    (url.origin === location.origin || url.origin === "https://api.workos.com");
  location.replace(trusted && !url.username && !url.password ? url.href : "/");
}

const LOGIN = "/api/v1/auth/login?screen=sign-in";

/**
 * Goes to the sign-in page, which comes back to the library if it was opened there, else to the home page. From there
 * the browser goes on to the kept place.
 */
function startSignIn(remember = false, paper?: string) {
  keepPlace(paper);
  location.assign(LOGIN + (remember ? "&remember=true" : "") + (location.pathname === LIBRARY_URL ? "&library=true" : ""));
}

const UNCONFIRMED = "ok-sign-out-unconfirmed";

let signOutGuard: (() => Promise<boolean>) | null = null;
let unsaved: (() => boolean) | null = null;
let over = false;

/** True once the session ended. The page reloads, or stays while changes are unsaved, but the library stops. */
export function sessionEnded() {
  return over;
}

/**
 * Lets unsaved changes delay a sign-out, or stop it. While `pending` says something is
 * unsaved, an ended session does not reload the page, so typed text stays to be copied.
 */
export function setSignOutGuard(guard: typeof signOutGuard, pending: typeof unsaved = null) {
  signOutGuard = guard;
  unsaved = pending;
}

function takeSignOutNotice(next: Session | null) {
  try {
    const mode = sessionStorage.getItem(UNCONFIRMED);
    if (mode === null) return null;
    sessionStorage.removeItem(UNCONFIRMED);
    return unconfirmedNotice(mode === "workos", next);
  } catch {
    return null;
  }
}

function unconfirmedNotice(hosted: boolean, next: Session | null) {
  if (next?.authenticated) return "You’re signed in. Check the account before trying again.";
  if (next && hosted) return "Signed out here. We couldn’t confirm sign-out with your provider.";
  return next ? null : "Couldn't confirm sign-out. Reload to check.";
}

const Account = createContext<{
  dev: boolean;
  authenticated: boolean;
  signInRequired: boolean | undefined;
  sessionReady: boolean;
  accountsAvailable: boolean;
  csrf: string | null;
  feedback: boolean | undefined;
  zotero: boolean;
  busy: boolean;
  /** `reason`: why the sign-in window opens, shown in it. `paper`: selected after the sign-in. */
  activate: (reason?: string, paper?: string) => void;
} | null>(null);

export function SessionProvider({ children, notify }: {
  children: React.ReactNode;
  notify: (message: string) => void;
}) {
  const [session, setSession] = useState<Session | null>();
  const [signingOut, setSigningOut] = useState(false);
  // Why the sign-in window is open, or an empty text without a reason. Null while it is closed.
  const [signingIn, setSigningIn] = useState<{ reason: string; paper: string | undefined } | null>(null);
  const [ended, setEnded] = useState(false);
  const guarding = useRef(false);

  // `next` is undefined if the check failed, which says nothing about a session read before.
  const update = useEffectEvent((checked: Session | null | undefined, restored: boolean) => {
    if (checked === undefined && session && !(restored && session.authenticated)) return;
    const next = checked ?? null;
    // A new document discards the current query, inspectors and in-flight private requests.
    if (session?.authenticated && next?.csrf_token !== session.csrf_token) {
      over = true;
      if (unsaved?.() || unsent()) setEnded(true);
      else location.replace("/");
      return;
    }
    const notice = session === undefined ? takeSignOutNotice(next) : null;
    if (notice) {
      notify(notice);
    } else if (!session?.authenticated && next?.mode === "dev" && next.authenticated) {
      notify("Signed in as the local development user.");
    }
    setSession(next);
  });

  useEffect(() => {
    if (signingOut) return;
    let controller: AbortController;
    // A page from the back cache may predate a sign-out, so it needs a successful check.
    let restored = false;
    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const next = await readSession(AbortSignal.any([signal, AbortSignal.timeout(10000)])).catch(() => undefined);
      if (signal.aborted) return;
      update(next, restored);
      if (next !== undefined) restored = false;
    }
    function show(event: PageTransitionEvent) {
      if (!event.persisted) return;
      restored = true;
      void refresh();
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", show);
    window.addEventListener("session-denied", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("session-denied", refresh);
    };
  }, [signingOut]);

  async function activate(reason = "", paper?: string) {
    if (!session) return notify("Unable to check your session. Reload to try again.");
    if (session.csrf_token) {
      // A second click while the library finishes its changes does nothing.
      if (guarding.current) return;
      guarding.current = true;
      const go = !signOutGuard || await signOutGuard();
      guarding.current = false;
      if (!go) return;
      setSigningOut(true);
      // Nothing can be typed that would be lost: the page is replaced in every case.
      document.body.inert = true;
      // Also if it comes back from the back cache.
      window.addEventListener("pageshow", (event) => { if (event.persisted) location.replace("/"); });
      try {
        await signOut(session.csrf_token, session.mode === "workos");
        // Still here after this: the provider does not answer, or the browser's Stop button was used.
        await new Promise((resolve) => setTimeout(resolve, 10_000));
        throw new Error();
      } catch {
        // Start a fresh document so no private state outlives a session that may have ended.
        try {
          sessionStorage.setItem(UNCONFIRMED, session.mode);
        } catch {
          // The page then reloads without the notice.
        }
        location.replace("/");
      }
    } else if (session.mode === "dev") {
      startSignIn(false, paper);
    } else {
      const lost = !keepPlace(paper) && "This import can’t be kept. Choose the file again after you sign in.";
      setSigningIn({ reason: [reason, lost].filter(Boolean).join(" "), paper });
    }
  }

  const account = {
    dev: session?.mode === "dev",
    authenticated: session?.authenticated === true,
    signInRequired: session === undefined ? undefined : session?.public_search === false,
    sessionReady: session !== undefined,
    accountsAvailable: session !== undefined && session?.mode !== "disabled",
    csrf: session?.csrf_token ?? null,
    feedback: import.meta.env.MODE === "preview" ? false : session === undefined ? undefined : session?.feedback === true,
    zotero: session?.zotero === true,
    busy: signingOut,
    activate,
  };
  return (
    <Account.Provider value={account}>
      {children}
      {signingIn !== null && !account.authenticated && <SignIn {...signingIn} onClose={() => setSigningIn(null)} />}
      {ended && (
        <div role="alert" className="fixed top-20 left-1/2 -translate-x-1/2 z-50 ok-float rounded-2xl px-4 py-3 w-max max-w-[calc(100vw-2rem)] flex flex-wrap items-center gap-3 text-xs text-ink">
          <span className="min-w-0 flex-1">Your session has ended. Copy any text you still need, then reload to sign in again.</span>
          <button onClick={() => location.replace("/")} className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[var(--accent-fill)]">Reload</button>
        </div>
      )}
    </Account.Provider>
  );
}

function SignIn({ reason, paper, onClose }: { reason: string; paper: string | undefined; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const [remember, setRemember] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // The browser would choose the close button.
    submit.current!.focus();
    // Back leaves the place this sign-in would return to.
    window.addEventListener("popstate", onClose);
    return () => {
      window.removeEventListener("popstate", onClose);
      element.close();
      forgetPlace();
    };
  }, []);
  const dismiss = useDismiss(onClose);

  return (
    <dialog ref={dialog} aria-labelledby="sign-in-title" aria-describedby={reason ? "sign-in-reason" : undefined} {...dismiss}
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-sm p-5 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px]">
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        startSignIn(remember, paper);
      }}>
        <div className="flex items-center justify-between">
          <h2 id="sign-in-title" className="type-h4 text-ink">Sign in</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-mut hover:text-ink">
            <X className="w-4 h-4" />
          </button>
        </div>
        {reason && <p id="sign-in-reason" className="text-sm text-ink">{reason}</p>}
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}
            className="mt-0.5 accent-[#757baf]" />
          <span>
            <span className="block text-sm font-semibold text-ink">Keep me signed in</span>
            <span className="block text-xs text-sec mt-0.5">
              Uses a cookie that lasts up to 14 days. Otherwise it ends when you close your browser. On a shared
              computer, always sign out.
            </span>
          </span>
        </label>
        <button ref={submit} className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--accent-fill)] hover:brightness-95 transition">
          Continue
        </button>
        <p className="text-xs text-sec">
          By signing in, you agree to the{" "}
          <a href={`${PRIVACY_URL}#terms`} className="font-semibold underline text-[var(--accent-primary-text)]">
            terms of use
          </a>{" "}
          and acknowledge the{" "}
          <a href={PRIVACY_URL} className="font-semibold underline text-[var(--accent-primary-text)]">
            privacy notice
          </a>.
        </p>
        <p className="text-xs text-sec">
          Accounts are by invitation.{" "}
          <a href={REQUEST_ACCOUNT_URL} className="font-semibold hover:underline text-[var(--accent-primary-text)]">
            Request an account
          </a>
        </p>
      </form>
    </dialog>
  );
}

export const REQUEST_ACCOUNT_URL = "https://openknowledgehub.app/#early-access";

/** Whether search is known to need a sign-in. Undefined until the first session check has ended. */
export function useSignInRequired() {
  return useContext(Account)!.signInRequired;
}

/** False until the first session check has ended. A failed check does not hide accounts. */
export function useAccountsAvailable() {
  return useContext(Account)!.accountsAvailable;
}

/** The signed-in session's CSRF token, whether accounts and Zotero can be used here, and the sign-in window. */
export function useAccount() {
  const { csrf, sessionReady, accountsAvailable, zotero, activate } = useContext(Account)!;
  return { csrf, sessionReady, accountsAvailable, zotero, signIn: activate };
}

/**
 * Whether the server stores feedback, undefined until the first check has ended, and the token of a signed-in session.
 * Null outside the provider.
 */
export function useSessionFeedback(): { feedback: boolean | undefined; csrf: string | null } | null {
  const account = useContext(Account);
  return account ? { feedback: account.feedback, csrf: account.csrf } : null;
}

export function AccountButton({ children, ...props }:
  Pick<ComponentProps<"button">, "children" | "className" | "style">) {
  const { sessionReady, accountsAvailable, authenticated, dev, busy, activate } = useContext(Account)!;
  if (!sessionReady) return null;
  if (!accountsAvailable) {
    return (
      <a href={REQUEST_ACCOUNT_URL} className={props.className} style={props.style}>
        Request access
      </a>
    );
  }
  const label = authenticated ? "Sign out" : dev ? "Dev login" : children;
  return (
    <button type="button" disabled={busy} onClick={() => activate()}
      title={dev ? "Local development user" : undefined} {...props}>
      {label}
    </button>
  );
}
