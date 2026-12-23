import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { moveQueryToFragment } from "./search/useUrlState";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

moveQueryToFragment();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
