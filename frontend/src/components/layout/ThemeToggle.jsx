import { useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

// Light / night mode. The choice is saved; first visit follows the device setting
// (theme-init.js applies it before the app loads, so there is no flash).
// The new theme spreads out from the button as a circle where the browser supports it.
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  const apply = (next) => {
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("placeiq-theme", next ? "dark" : "light"); } catch { /* private mode */ }
    setDark(next);
  };

  const toggle = (e) => {
    const next = !dark;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
      apply(next);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => flushSync(() => apply(next)));
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to night mode"}
      title={dark ? "Light mode" : "Night mode"}
      className="relative flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-slate-100 hover:text-ink"
    >
      {/* Icons cross-fade through a soft blur instead of snapping */}
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={dark ? "sun" : "moon"}
          initial={{ opacity: 0, scale: 0.6, filter: "blur(4px)", rotate: -30 }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)", rotate: 0 }}
          exit={{ opacity: 0, scale: 0.6, filter: "blur(4px)", rotate: 30 }}
          transition={{ duration: 0.22 }}
          className="flex"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
