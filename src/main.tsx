import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PrivacyPage } from "./components/PrivacyPage";
import { PRIVACY_URL } from "./features";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    {location.pathname === PRIVACY_URL ? <PrivacyPage /> : <App />}
  </StrictMode>,
);
