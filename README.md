# OpenKnowledge Web

Use the Node.js version in `.node-version` and run `npm ci --ignore-scripts`.
`npm run dev` previews the UI only. The backend rejects development sessions
through the Vite proxy. For sign-in and search, serve the production build from
the backend’s `web/` directory. Start `ok-app` with `OK_APP_MODE=dev` and proxy
headers disabled, then open http://127.0.0.1:8110/ directly.

A search lives in the URL fragment (`#q=…`) and reaches the API in a request body.
Never put search text in a path or query string, because servers and proxies log those.
The selected paper follows as `&paper=…`, also on author pages. Platform is at `/#platform` and Contact at `/#contact`.

The privacy page is its own document at `/privacy/`, a copy of `index.html`. Update its text
whenever the processing of personal data changes. A PR preview does not include it.

The library has an address of its own, `/library/`, also a copy of `index.html`. It is part of the app and
never holds a folder, paper or search.

Author pages are at `/author/#id=…`. Their copy of `index.html` has a `noindex` tag, so search engines don't list
any of them. Every other view is at `/`.

## Hidden features

Nobody sees these yet. Most have no data from the backend: set the switch in `src/features.ts` to `true` to
show one again. It then still has to be connected to its data. The graph is finished and connected. A build with
`VITE_GRAPH=true` shows it.

| Hidden | Switch | Needed first |
| --- | --- | --- |
| Graph tab and its links | `VITE_GRAPH=true` in the build | The graph service on the server |
| Colours, legend and filter for Citation Intent in the graph | `CITATION_INTENTS` | An intent for each citation |
| Hulls in the graph | `GRAPH_HULLS` | Groups of papers in the graph response |
| Communities tab and the links to it | `COMMUNITIES_ENABLED` | Groups of papers for a search, with names and claims |
| Sliders Min Score, Semantic Sim and Citation Weight in the filters | `RANKING_SLIDERS` | Scores in the search results, and a search that takes the weights |
| Filter Archetypes | `ARCHETYPE_FILTER` | The archetype of each paper in the search index |
| Filter Peer Reviewed | `PEER_REVIEW_FILTER` | The peer review status of each paper in the search index |
| Sort by Semantic Similarity | `SEMANTIC_SORT` | A search that compares papers by meaning |

Seed Paper on Home is visible: it finds the paper, but does not start a search from it yet.

## Builds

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

Each merge to `main` publishes the preview build of
[main](https://openknowledgeorg.github.io/OpenKnowledgeWeb/) once its checks pass. PRs only run checks here.
To publish `main` again, use **Actions → Checks → Run workflow** on `main`.
