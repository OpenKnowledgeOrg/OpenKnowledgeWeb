import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Dev login requires a direct connection. Keep the browser host and mark forwarded requests.
const proxy = { "/api": { target: "http://127.0.0.1:8110", changeOrigin: false, xfwd: true } };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
});
