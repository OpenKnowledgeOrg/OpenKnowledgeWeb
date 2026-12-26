import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Dev login requires a direct connection. Keep the browser host and mark forwarded requests.
const proxy = { "/api": { target: "http://127.0.0.1:8110", changeOrigin: false, xfwd: true } };

// The backend and GitHub Pages have no fallback route, so these addresses need a file of their own.
const pages: Plugin = {
  name: "pages",
  enforce: "post",
  generateBundle(_, bundle) {
    const shell = bundle["index.html"];
    if (shell?.type !== "asset") throw new Error("Missing index.html");
    for (const page of ["privacy", "library"]) {
      this.emitFile({ type: "asset", fileName: `${page}/index.html`, source: shell.source });
    }
    // Pages about people stay out of search engines, which read this before any script runs.
    const source = String(shell.source).replace("<head>", '<head><meta name="robots" content="noindex">');
    this.emitFile({ type: "asset", fileName: "author/index.html", source });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), pages],
  server: { proxy },
  preview: { proxy },
});
