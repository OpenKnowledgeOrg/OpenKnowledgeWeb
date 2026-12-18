import { createContext, useContext, useEffect, useEffectEvent, useState, type ComponentProps } from "react";

type Screen = "sign-in" | "sign-up";
type Session = {
  mode: "disabled" | "dev" | "workos";
  authenticated: boolean;
  csrf_token: string | null;
};

const request = {
  credentials: "same-origin",
  mode: "same-origin",
  redirect: "error",
  cache: "no-store",
} satisfies RequestInit;

async function readSession(signal: AbortSignal): Promise<Session> {
  const response = await fetch("/api/v1/session", { ...request, signal });
  if (!response.ok) throw new Error();
  const session: Session = await response.json();
  if (!["disabled", "dev", "workos"].includes(session.mode)) throw new Error();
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
    ...request,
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

const UNCONFIRMED = "ok-sign-out-unconfirmed";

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
  busy: boolean;
  activate: (screen: Screen) => void;
} | null>(null);

export function SessionProvider({ children, onUnavailable, notify }: {
  children: React.ReactNode;
  onUnavailable: () => void;
  notify: (message: string) => void;
}) {
  const [session, setSession] = useState<Session | null>();
  const [signingOut, setSigningOut] = useState(false);

  const update = useEffectEvent((next: Session | null) => {
    // A new document discards the current query, inspectors and in-flight private requests.
    if (session?.authenticated && next?.csrf_token !== session.csrf_token) {
      location.replace("/");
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
    if (import.meta.env.MODE === "preview" || signingOut) return;
    let controller: AbortController;
    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const next = await readSession(AbortSignal.any([signal, AbortSignal.timeout(10000)])).catch(() => null);
      if (!signal.aborted) update(next);
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restored);
    window.addEventListener("session-denied", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("session-denied", refresh);
    };
  }, [signingOut]);

  async function activate(screen: Screen) {
    if (import.meta.env.MODE === "preview") return onUnavailable();
    if (!session) return notify("Unable to check your session. Reload to try again.");
    if (session.mode === "disabled") return onUnavailable();
    if (session.csrf_token) {
      setSigningOut(true);
      try {
        await signOut(session.csrf_token, session.mode === "workos");
      } catch {
        // Start a fresh document so no private state outlives a session that may have ended.
        try {
          sessionStorage.setItem(UNCONFIRMED, session.mode);
        } catch {
          // The page then reloads without the notice.
        }
        location.replace("/");
      }
    } else {
      location.assign(`/api/v1/auth/login?screen=${screen}`);
    }
  }

  const account = {
    dev: session?.mode === "dev",
    authenticated: session?.authenticated === true,
    busy: import.meta.env.MODE !== "preview" && (session === undefined || signingOut),
    activate,
  };
  return <Account.Provider value={account}>{children}</Account.Provider>;
}

export function AccountButton({ screen = "sign-in", children, ...props }:
  Pick<ComponentProps<"button">, "children" | "className" | "style"> & { screen?: Screen }) {
  const { authenticated, dev, busy, activate } = useContext(Account)!;
  const label = authenticated ? "Sign out" : dev ? "Dev login" : children;
  return (
    <button type="button" disabled={busy} onClick={() => activate(screen)}
      title={dev ? "Local development user" : undefined} {...props}>
      {label}
    </button>
  );
}
