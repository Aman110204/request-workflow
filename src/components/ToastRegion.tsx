export interface Toast {
  id: number;
  kind: "error" | "success";
  message: string;
  code?: string;
}

interface Props {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}

export default function ToastRegion({ toasts, onDismiss }: Props) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" data-kind={toast.kind} role={toast.kind === "error" ? "alert" : "status"}>
          <p>
            {toast.code ? <strong>{toast.code}: </strong> : null}
            {toast.message}
          </p>
          <button type="button" className="btn btn-quiet" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}>
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
