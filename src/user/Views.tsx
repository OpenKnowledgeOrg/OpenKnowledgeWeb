import { CloudUpload, FileUp, FolderPlus, Layers, Mail, Moon, Search, Sun, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

const accent = { color: "var(--accent-primary-text)" };
const providerClass =
  "w-full h-11 px-5 rounded-full ok-recessed flex items-center justify-center gap-3 text-sm font-medium text-ink cursor-not-allowed";

interface AuthProps {
  dark: boolean;
  toggleTheme: () => void;
  onBack: () => void;
}

export function Auth({ dark, toggleTheme, onBack }: AuthProps) {
  const [signIn, setSignIn] = useState(false);
  const ThemeIcon = dark ? Sun : Moon;

  return (
    <section id="view-auth" className="min-h-screen flex flex-col justify-between px-4 sm:px-8 py-6 relative">
      <div className="flex items-center justify-end">
        <button onClick={toggleTheme} title="Toggle light/dark mode" className="w-9 h-9 rounded-full ok-recessed flex items-center justify-center text-sec hover:text-ink transition-colors">
          <ThemeIcon id="auth-theme-icon" className="w-4 h-4" />
        </button>
      </div>

      <div className="w-full max-w-[460px] mx-auto my-auto py-8 flex flex-col items-center text-center space-y-6">
        <button onClick={onBack} className="flex items-center gap-2.5 hover:opacity-85 transition-opacity">
          <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[#757baf]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M7 8L17 7L12 17Z" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
              <circle cx="7" cy="8" r="3.4" fill="#ffffff" />
              <circle cx="17" cy="7" r="2.8" fill="#aea96e" />
              <circle cx="12" cy="17" r="3.1" fill="#8ea99d" />
            </svg>
          </div>
          <span className="font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
        </button>

        <div className="space-y-1.5" aria-live="polite">
          <h1 id="auth-page-title" className="type-h1 text-ink">
            {signIn ? "Sign in to OpenKnowledge" : "Create your account"}
          </h1>
          <p id="auth-page-subtitle" className="text-sm text-sec">
            {signIn ? "Access your saved papers, folders, and citation graphs." : "100% free. No credit card needed."}
          </p>
        </div>

        <div className="w-full space-y-3">
          <button disabled className={providerClass}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
            Continue with Google
          </button>
          <button disabled className={providerClass}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
            </svg>
            Continue with Apple
          </button>
        </div>

        <div className="w-full flex items-center gap-3">
          <div className="flex-1 h-px bg-[var(--divider-hairline)]" />
          <span className="type-h6 text-mut">OR</span>
          <div className="flex-1 h-px bg-[var(--divider-hairline)]" />
        </div>

        <div className="w-full space-y-3">
          <div className="w-full h-11 px-4 rounded-xl ok-recessed flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-mut shrink-0" />
            <input disabled autoComplete="off" id="auth-email-input" type="email" aria-label="email address" placeholder="email address" className="w-full bg-transparent text-sm text-ink placeholder:text-mut cursor-not-allowed" />
          </div>
          <button id="auth-email-submit-btn" disabled className="w-full h-11 px-5 rounded-full ok-recessed text-sm font-semibold text-mut cursor-not-allowed transition-colors">
            Continue with email
          </button>
        </div>

        <p className="text-xs text-sec sm:whitespace-nowrap">
          By continuing, you acknowledge OpenKnowledge’s{" "}
          <button disabled className="font-semibold cursor-not-allowed" style={accent}>Privacy Policy</button>.
        </p>

        <div className="text-xs text-sec">
          <span id="auth-switch-prompt">{signIn ? "Don’t have an account?" : "Have an account?"}</span>
          <button id="auth-switch-btn" onClick={() => setSignIn(!signIn)} className="font-semibold hover:underline ml-1" style={accent}>
            {signIn ? "Create account" : "Sign in"}
          </button>
        </div>
      </div>
      <p className="min-h-4 text-xs text-sec text-center">Sign-in and account creation are unavailable in this build.</p>
    </section>
  );
}

const countClass = "font-mono-metric text-[11px] px-1.5 py-0.5 rounded-full ok-recessed text-sec";
const paperCountClass = "font-mono-metric text-xs font-semibold px-2 py-0.5 rounded-full ok-recessed text-sec";

export function Library({ notify }: { notify: (message: string) => void }) {
  const [showFolder, setShowFolder] = useState(false);
  return (
    <section id="view-library" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="type-h1 text-ink">My Library</h1>
          <p className="text-xs text-sec mt-1">Organize saved papers into folders, capture reading notes, and revisit saved discovery queries.</p>
        </div>
        <div className="flex items-center gap-2 ok-card rounded-xl px-3 py-2 w-full sm:w-72">
          <Search className="w-4 h-4 text-mut shrink-0" />
          <input disabled id="lib-note-search" aria-label="Filter saved papers and notes" placeholder="Filter saved papers & notes..." className="w-full bg-transparent text-xs text-ink placeholder:text-mut cursor-not-allowed" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="type-h6 text-mut">FOLDERS</h2>
                <span id="lib-folder-count" className={countClass}>—</span>
              </div>
              <button
                aria-expanded={showFolder}
                onClick={() => {
                  if (!showFolder) notify("Creating folders is unavailable in this build.");
                  setShowFolder(!showFolder);
                }}
                className="text-xs font-semibold hover:underline flex items-center gap-1" style={accent}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                New Folder
              </button>
            </div>
            {showFolder && (
              <div id="lib-new-folder-row" className="ok-card rounded-2xl p-2.5 flex items-center gap-2">
                <input disabled aria-label="Folder name" placeholder="Folder name..." className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-mut px-2 cursor-not-allowed" />
                <button disabled className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#757baf] cursor-not-allowed">Add</button>
              </div>
            )}
            <div id="lib-folders-list" className="space-y-2">
              <button disabled className="w-full ok-card ok-card-selected rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left cursor-not-allowed">
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl ok-recessed flex items-center justify-center shrink-0 text-[#757baf]">
                    <Layers className="w-3.5 h-3.5" />
                  </span>
                  <span className="type-h5 text-ink truncate">All Saved Papers</span>
                </span>
                <span className={paperCountClass}>—</span>
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="type-h6 text-mut">SAVED SEARCHES</h2>
              <span id="lib-search-count" className={countClass}>—</span>
            </div>
            <div id="lib-saved-searches" className="ok-card rounded-2xl p-4 text-xs text-mut">Saved searches are unavailable.</div>
          </div>
        </div>
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2">
            <h2 id="lib-papers-heading" className="type-h3 text-ink">Saved papers &amp; notes</h2>
            <span id="lib-saved-count" className={paperCountClass}>—</span>
          </div>
          <div id="lib-saved-papers" className="ok-card rounded-2xl p-6 text-center text-xs text-mut">
            Saved papers, notes and folders are unavailable in this build.
          </div>
        </div>
      </div>
    </section>
  );
}

export function Bibliography({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      id="bib-modal"
      aria-labelledby="bib-title"
      aria-describedby="bib-status"
      className="ok-float rounded-2xl w-[calc(100%-2rem)] max-w-lg p-5 space-y-4 m-auto backdrop:bg-black/40 backdrop:backdrop-blur-[1px]"
      onCancel={onClose}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
    >
      <div className="flex items-center justify-between pb-3 border-b ok-divider">
        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-[#757baf]" />
          <h3 id="bib-title" className="type-h4 text-ink">Import BibTeX (.bib) Reference List</h3>
        </div>
        <button aria-label="Close import dialog" onClick={onClose} className="text-mut hover:text-ink"><X className="w-4 h-4" /></button>
      </div>
      <p className="text-xs text-sec">Import a <span className="font-mono-metric">.bib</span> file to match papers by DOI or title and launch a citation map.</p>
      <div className="rounded-2xl ok-recessed-soft p-5 text-center space-y-3">
        <CloudUpload className="w-7 h-7 mx-auto text-[#757baf]" />
        <button disabled className="inline-block px-3.5 py-1.5 rounded-xl ok-card text-xs font-semibold text-ink cursor-not-allowed">
          Choose local .bib file
        </button>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2 border-t ok-divider">
        <p id="bib-status" className="mr-auto text-xs text-sec">Import is unavailable in this build.</p>
        <button onClick={onClose} className="px-3.5 py-1.5 rounded-xl ok-recessed text-xs font-semibold text-sec">Close</button>
      </div>
    </dialog>
  );
}
