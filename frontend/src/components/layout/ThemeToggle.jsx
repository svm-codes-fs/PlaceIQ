import { useState } from "react";
import { Moon, Sun } from "lucide-react";

// Light / night mode. The choice is saved; first visit follows the device setting
// (index.html applies it before the app loads, so there is no flash).
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("placeiq-theme", next ? "dark" : "light"); } catch { /* private mode */ }
    setDark(next);
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to night mode"}
      title={dark ? "Light mode" : "Night mode"}
      className="rounded-md p-1.5 text-muted transition-colors hover:bg-slate-100 hover:text-ink"
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
