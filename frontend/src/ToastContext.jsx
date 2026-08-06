import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((message, { actionLabel, onAction, duration = 3500 } = {}) => {
    clearTimeout(timerRef.current);
    setToast({ id: Date.now(), message, actionLabel, onAction });
    timerRef.current = setTimeout(() => setToast(null), duration);
  }, []);

  const dismiss = () => {
    clearTimeout(timerRef.current);
    setToast(null);
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <span className="toast__dot" />
          <span className="toast__message">{toast.message}</span>
          {toast.actionLabel && (
            <button
              className="toast__action"
              onClick={() => {
                toast.onAction?.();
                dismiss();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button className="toast__close" onClick={dismiss} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
