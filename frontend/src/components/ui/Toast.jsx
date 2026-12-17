import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CircleCheck, CircleAlert, X } from "lucide-react";
import { cn } from "@/utils/cn";

const ToastContext = createContext({ toast: () => {} });

// Short confirmations ("Applied to Amazon") stack in the corner and leave on their own,
// instead of banners that push the page down.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((text, type = "success") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, type }]); // at most three at once
    setTimeout(() => dismiss(id), type === "error" ? 6000 : 3500);
  }, [dismiss]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end"
          role="status" aria-live="polite">
          <AnimatePresence initial={false}>
            {toasts.map((t, i) => {
              const depth = toasts.length - 1 - i; // 0 = newest
              return (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1 - depth * 0.15, y: 0, scale: 1 - depth * 0.03 }}
                  exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className={cn(
                    "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-pop",
                    t.type === "error" ? "border-red-200" : "border-line"
                  )}
                >
                  {t.type === "error"
                    ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    : <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />}
                  <p className="flex-1 text-ink">{t.text}</p>
                  <button onClick={() => dismiss(t.id)} className="-m-1 rounded p-1 text-muted hover:text-ink" aria-label="Dismiss">
                    <X className="h-4 w-4" />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext).toast;
