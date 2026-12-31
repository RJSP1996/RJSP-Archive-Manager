import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Minus, X } from 'lucide-react';

const StandaloneDialogContext = createContext(false);

export const StandaloneDialogProvider = StandaloneDialogContext.Provider;

interface ModalFrameProps {
  title: string;
  subtitle?: string;
  widthClass?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function ModalFrame({
  title,
  subtitle,
  widthClass = 'max-w-[540px]',
  onClose,
  children,
  footer,
}: ModalFrameProps) {
  const standalone = useContext(StandaloneDialogContext);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const card = (
    <div
      role="dialog"
      aria-modal={!standalone}
      aria-label={title}
      className={
        standalone
          ? 'flex flex-col w-full h-full bg-[#25272c] border border-[var(--border-strong)] overflow-hidden'
          : `dialog-enter flex flex-col w-full ${widthClass} max-h-[min(88vh,calc(100dvh-1.5rem))] bg-[#25272c] border border-[var(--border-strong)] rounded-lg shadow-2xl overflow-hidden`
      }
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3 bg-[#1f2125] border-b border-[var(--border-subtle)] shrink-0 ${
          standalone ? 'app-drag-region select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icons/icon-32.png"
            alt=""
            className="w-4 h-4 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-semibold text-white truncate">{title}</h2>
            {subtitle && (
              <p className="text-[11.5px] text-[var(--text-muted)] truncate">{subtitle}</p>
            )}
          </div>
        </div>
        <div className={`flex items-center gap-1 shrink-0 ${standalone ? 'app-no-drag' : ''}`}>
          {standalone && window.rjspDesktop?.minimize && (
            <button
              type="button"
              onClick={() => window.rjspDesktop?.minimize()}
              aria-label="Minimize window"
              className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[#3a3d45] hover:text-white shrink-0"
            >
              <Minus size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[#c42b1c] hover:text-white shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-[12.5px] text-[var(--text-primary)]">
        {children}
      </div>

      {footer && (
        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-[#1f2125] border-t border-[var(--border-subtle)] shrink-0">
          {footer}
        </div>
      )}
    </div>
  );

  if (standalone) {
    return <div className="w-screen h-screen flex flex-col bg-[#25272c]">{card}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {card}
    </div>
  );
}
