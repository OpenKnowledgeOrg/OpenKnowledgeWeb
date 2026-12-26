import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { useApproved } from "./approval";
import { ApprovalPage } from "./components/ApprovalPage";
import { PrivacyPage } from "./components/PrivacyPage";
import { PRIVACY_URL } from "./features";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

function Root() {
  const approved = useApproved();
  if (location.pathname === PRIVACY_URL) return <PrivacyPage />;
  // The static preview sends nothing to us, so it does not ask.
  return approved || import.meta.env.MODE === "preview" ? <App /> : <ApprovalPage />;
}

// Imported only here, so that no example data reaches the production build.
if (import.meta.env.MODE === "preview") (await import("./preview/api")).installPreview();

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
