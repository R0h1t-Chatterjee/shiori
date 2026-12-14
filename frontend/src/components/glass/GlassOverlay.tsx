import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import OpticalGlass from "./OpticalGlass";
export default function GlassOverlay({
  title,
  children,
  onDismiss,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    id = useId(),
    callback = useRef(onDismiss),
    [closing, setClosing] = useState(false);
  callback.current = onDismiss;
  useEffect(() => {
    const node = dialog.current,
      before = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (before instanceof HTMLElement && before.isConnected)
        before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(
      () => callback.current(),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180,
    );
    return () => clearTimeout(timer);
  }, [closing]);
  return (
    <dialog
      ref={dialog}
      className={`member-dialog ${wide ? "member-dialog-wide" : ""} ${closing ? "is-closing" : ""}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            setClosing(true);
        }
      }}
    >
      <OpticalGlass material="frosted">
        <header className="member-dialog-heading">
          <div>
            <p className="member-eyebrow">SHIORI 栞</p>
            <h2 id={id}>{title}</h2>
          </div>
          <button
            type="button"
            className="member-icon-button"
            aria-label="Close dialog"
            onClick={() => setClosing(true)}
          >
            ×
          </button>
        </header>
        <div className="member-dialog-body" inert={closing}>
          {children}
        </div>
      </OpticalGlass>
    </dialog>
  );
}
