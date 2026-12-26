import { approve } from "../approval";
import { BrandMark } from "../Home";
import { PRIVACY_URL } from "../features";

/** Shown instead of the app until the visitor approves. Nothing lies behind the window, so it needs no focus trap. */
export function ApprovalPage() {
  return (
    <main className="flex-1 home-hero-wash flex flex-col items-center justify-center gap-6 p-4">
      <div className="flex items-center gap-2.5">
        <BrandMark />
        <span className="font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
      </div>
      <div role="dialog" aria-modal="true" aria-labelledby="approval-title" aria-describedby="approval-text"
        className="ok-float rounded-2xl w-full max-w-sm p-5 space-y-4">
        <h1 id="approval-title" className="type-h4 text-ink">Before you start</h1>
        <p id="approval-text" className="text-sm text-sec">
          We process your searches and, if you use them, your account, library and feedback.
          The <a href={PRIVACY_URL} className="text-ink underline">privacy page</a> explains how and lets you withdraw
          your approval.
        </p>
        <button type="button" autoFocus onClick={approve}
          className="w-full px-3.5 py-2 rounded-xl text-sm font-semibold text-white bg-[var(--accent-fill)] hover:brightness-95 transition">
          Approve
        </button>
      </div>
    </main>
  );
}
