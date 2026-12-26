import { useEffect, useState } from "react";
import { useMedia } from "./useMedia";

// index.html reads the same key, so that the first paint already has the right colours.
const KEY = "ok-theme";

function chosen() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Follows the system until someone chooses, then the browser remembers the choice. */
export function useTheme() {
  const system = useMedia("(prefers-color-scheme: dark)");
  const [choice, setChoice] = useState(chosen);
  const dark = choice ? choice === "dark" : system;
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    setChoice(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Then the choice holds until the page is loaded again.
    }
  }
  return { dark, toggleTheme };
}
