import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Alert } from "./ui/alert";

/** How long a toast stays. */
const TOAST_MS = 5000;

interface Toast {
  /** Shows a message; with `undo` it has an Undo button that runs it. */
  show: (message: string, undo?: () => Promise<unknown>) => void;
}

const Context = createContext<Toast>({ show: () => undefined });

/**
 * "Saved 45,000" with an Undo, for a few seconds after a create: no confirmation dialog stands in the way of recording.
 * `onUndone` runs after an undo went through (the app reads its data again); `labels` are the words, in the language of the app.
 */
export function ToastProvider({ children, labels, onUndone }: { children: ReactNode; labels: { undo: string; undoFailed: string }; onUndone?: () => void }) {
  const [item, setItem] = useState<{ id: number; message: string; undo?: () => Promise<unknown> }>();
  const [failed, setFailed] = useState(false);
  const timer = useRef<number>();
  const show = useCallback((message: string, undo?: () => Promise<unknown>) => {
    window.clearTimeout(timer.current);
    setFailed(false);
    setItem({ id: Date.now(), message, undo });
    timer.current = window.setTimeout(() => setItem(undefined), TOAST_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const value = useMemo(() => ({ show }), [show]);
  async function undo() {
    const u = item?.undo;
    window.clearTimeout(timer.current);
    setItem(undefined);
    if (!u) return;
    try {
      await u();
      onUndone?.();
    } catch {
      setFailed(true);
      timer.current = window.setTimeout(() => setFailed(false), TOAST_MS);
    }
  }
  return (
    <Context.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-24 z-[60] mx-auto flex max-w-md flex-col gap-2 md:bottom-6" aria-live="polite">
        {item ? (
          <div className="pointer-events-auto" data-testid="saved-notice">
            <Alert variant="success" action={item.undo ? { label: labels.undo, onClick: () => void undo() } : undefined}>
              {item.message}
            </Alert>
          </div>
        ) : null}
        {failed ? (
          <div className="pointer-events-auto">
            <Alert variant="destructive">{labels.undoFailed}</Alert>
          </div>
        ) : null}
      </div>
    </Context.Provider>
  );
}

export function useToast(): Toast {
  return useContext(Context);
}
