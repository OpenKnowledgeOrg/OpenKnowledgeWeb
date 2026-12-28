import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PrivacyPage } from "./components/PrivacyPage";
import { PRIVACY_URL } from "./features";
import { returnToPlace } from "./user/place";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

// Imported only here, so that no example data reaches the production build.
if (import.meta.env.MODE === "preview") (await import("./preview/api")).installPreview();

returnToPlace();
createRoot(root).render(
  <StrictMode>
    {location.pathname === PRIVACY_URL ? <PrivacyPage /> : <App />}
  </StrictMode>,
);
