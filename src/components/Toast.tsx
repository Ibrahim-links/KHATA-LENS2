import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print fixed bottom-20 right-4 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:bottom-6 sm:w-96"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0F7B4F]" />
          ) : toast.type === "error" ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-slate-600" />
          );

        const borderClass =
          toast.type === "success"
            ? "border-[#0F7B4F]/30 bg-white"
            : toast.type === "error"
              ? "border-red-200 bg-white"
              : "border-slate-200 bg-white";

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${borderClass}`}
            role="status"
          >
            {icon}
            <p className="flex-1 text-sm font-medium text-slate-800">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
