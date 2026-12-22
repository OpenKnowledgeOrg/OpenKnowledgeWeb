# OpenKnowledge Web

Use the Node.js version in `.node-version` and run `npm ci --ignore-scripts`.
`npm run dev` previews the UI only. The backend rejects development sessions
through the Vite proxy. For sign-in and search, serve the production build from
the backend’s `web/` directory. Start `ok-app` with `OK_APP_MODE=dev` and proxy
headers disabled, then open http://127.0.0.1:8110/ directly.

A search lives in the URL fragment (`#q=…`) and reaches the API in a request body.
Never put search text in a path or query string, because servers and proxies log those.

Each build type-checks the app and replaces `dist/`.

- `npm run build` serves the production app at `/` with a same-origin API under `/api/v1`.
- `npm run build:preview` builds a static preview at `/` without API requests or sign-in.
- `npm run build:pages` builds the same preview at `/OpenKnowledgeWeb/`.

Run `npm run preview` to inspect the last build. For Pages, pass
`-- --base=/OpenKnowledgeWeb/` and open that path.

## GitHub Pages

Use **Actions → Checks → Run workflow** on `main`. Pushes and PRs only run checks.
Leave both fields blank to publish [main](https://openknowledgeorg.github.io/OpenKnowledgeWeb/)
and remove any preview. To also publish one PR at `/OpenKnowledgeWeb/pr/<number>/`,
enter its number and full 40-character lowercase head SHA. Start a new dispatch
for each deployment. The last preview stays public until replaced or removed.

Only open, non-draft PRs from this repository into `main` qualify. A reviewer
with write access must approve the exact head. Both paths share the Pages
origin, so review the code before publishing. The PR runs in a sandboxed
frame without API, storage or service worker access. Changes to the HTML
shell, favicon or asset layout require updating the preview checks first.
