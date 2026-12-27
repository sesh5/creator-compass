import { useEffect, useState } from "react";

const KEY = "ca-theme";
const EVENT = "ca-theme-change";

/** Light unless the person has chosen dark. The root document applies this before first paint. */
export function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains("dark"));
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(KEY, next ? "dark" : "light");
    } catch {
      // Private windows can refuse storage. The choice then lasts for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return { dark, toggle };
}
