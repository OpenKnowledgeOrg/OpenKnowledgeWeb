# OpenKnowledge Web

Use the Node.js version in `.node-version` and run `npm ci --ignore-scripts`.
For development, `npm run dev` proxies `/api` to `http://127.0.0.1:8100`.

Each build type-checks the app and replaces `dist/`.

- `npm run build` serves the production app at `/` with a same-origin API under `/api/v1`.
- `npm run build:preview` builds a static preview at `/` without API requests or sign-in.
- `npm run build:pages` builds the same preview at `/OpenKnowledgeWeb/`.

Run `npm run preview` to inspect the last build. For Pages, pass
`-- --base=/OpenKnowledgeWeb/` and open that path.

Once the organization permits GitHub Pages, select **GitHub Actions** as the
Pages source. Run **Actions → Checks → Run workflow** on `main` to publish.
Pushes and pull requests only run checks.
