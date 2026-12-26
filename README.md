# OpenKnowledge Web

Use the Node.js version in `.node-version` and run `npm ci --ignore-scripts`.
`npm run dev` previews the UI only. The backend rejects development sessions
through the Vite proxy. For sign-in and search, serve the production build from
the backend’s `web/` directory. Start `ok-app` with `OK_APP_MODE=dev` and proxy
headers disabled, then open http://127.0.0.1:8110/ directly.

A search lives in the URL fragment (`#q=…`) and reaches the API in a request body.
Never put search text in a path or query string, because servers and proxies log those.

The privacy page is its own document at `/privacy/`, a copy of `index.html`. Update its text
whenever the processing of personal data changes. A PR preview does not include it.

Nothing is sent to the server before the visitor clicks "Approve". The browser then stores `ok-approval` = `1` in
localStorage (`src/approval.ts`). Raise that version when the approval window says something new. Browser tests
set the entry before the page loads. The static preview does not ask.

The library has an address of its own, `/library/`, also a copy of `index.html`. It is part of the app and
never holds a folder, paper or search. Every other view is at `/`.

Each build type-checks the app and replaces `dist/`.

- `npm run build` serves the production app at `/` with a same-origin API under `/api/v1`.
- `npm run build:preview` builds a static preview at `/` with example data and a simulated sign-in.
- `npm run build:pages` builds the same preview at `/OpenKnowledgeWeb/`.

Run `npm run preview` to inspect the last build. For Pages, pass
`-- --base=/OpenKnowledgeWeb/` and open that path.

## Pull request previews

Each push to a PR from this repository publishes its preview build on Cloudflare. The PR links to it as
its "Preview" deployment. PRs from forks get none. The address stays the same for the whole PR and is
public but not listed in search engines. After the PR is closed, the next merge or the nightly run removes it.

A preview is published in two steps, which keep the code of the PR away from the Cloudflare token:

1. `preview-build.yml` builds the page from the code of the PR. It has no secrets.
2. `preview.yml` uploads the finished page. It can read the token, so GitHub always runs the version of this file
   on `main`, and a PR cannot change what it does.

## GitHub Pages

Each merge to `main` publishes [main](https://openknowledgeorg.github.io/OpenKnowledgeWeb/)
once its checks pass, and removes any PR preview. PRs only run checks.

To also publish one PR at `/OpenKnowledgeWeb/pr/<number>/`, use
**Actions → Checks → Run workflow** on `main` and enter its number and full
40-character lowercase head SHA. Leave both fields blank to publish `main` again.
Start a new dispatch for each deployment. A preview stays public until the next
merge or dispatch.

Only open, non-draft PRs from this repository into `main` qualify. A reviewer
with write access must approve the exact head. Both paths share the Pages
origin, so review the code before publishing. The PR runs in a sandboxed
frame without API, storage or service worker access. Changes to the HTML
shell, favicon or asset layout require updating the preview checks first.
