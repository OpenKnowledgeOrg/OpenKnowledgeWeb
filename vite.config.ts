import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Dev login requires a direct connection. Keep the browser host and mark forwarded requests.
const proxy = { "/api": { target: "http://127.0.0.1:8110", changeOrigin: false, xfwd: true } };

// The backend and GitHub Pages have no fallback route, so /privacy/ needs a file of its own.
const privacyPage: Plugin = {
  name: "privacy-page",
  enforce: "post",
  generateBundle(_, bundle) {
    const shell = bundle["index.html"];
    if (shell?.type !== "asset") throw new Error("Missing index.html");
    this.emitFile({ type: "asset", fileName: "privacy/index.html", source: shell.source });
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), privacyPage],
  // The PR preview on GitHub Pages accepts a single script.
  build: mode === "preview" ? { rolldownOptions: { output: { codeSplitting: false } } } : {},
  server: { proxy },
  preview: { proxy },
}));
