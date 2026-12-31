import { useEffect, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';

interface TitleBarProps {
  title: string;
  onMinimizeNote?: () => void;
  onMaximizeToggle?: () => void;
  onCloseNote?: () => void;
}

export function TitleBar({
  title,
  onMinimizeNote,
  onMaximizeToggle,
  onCloseNote,
}: TitleBarProps) {
  const desktop = typeof window !== 'undefined' ? window.rjspDesktop : undefined;
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!desktop) return;
    desktop.isMaximized?.().then(setIsMaximized).catch(() => {});
    return desktop.onMaximizeChange?.(setIsMaximized);
  }, [desktop]);

  const handleMinimize = () => {
    if (desktop) desktop.minimize();
    else onMinimizeNote?.();
  };

  const handleMaximize = () => {
    if (desktop) {
      desktop.maximize();
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
        setIsMaximized(false);
      } else {
        setIsMaximized((prev) => !prev);
      }
      onMaximizeToggle?.();
    }
  };

  const handleClose = () => {
    if (desktop) desktop.close();
    else onCloseNote?.();
  };

  return (
    <header
      className="app-drag-region flex items-center justify-between h-9 bg-[#191a1d] border-b border-[var(--border-subtle)] select-none shrink-0 pl-3"
      onDoubleClick={handleMaximize}
    >
      <div className="flex items-center gap-2 min-w-0">
        <img
          src="/icons/icon-32.png"
          alt="RJSP Archive Manager"
          className="w-4 h-4 object-contain shrink-0"
          referrerPolicy="no-referrer"
        />
        <span className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
          {title}
        </span>
      </div>

      <div className="app-no-drag flex items-center h-full shrink-0">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize window"
          title="Minimize"
          className="flex items-center justify-center w-11 h-full text-[var(--text-secondary)] hover:bg-[#2c2e34] hover:text-white transition-colors"
        >
          <Minus size={13} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={handleMaximize}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="flex items-center justify-center w-11 h-full text-[var(--text-secondary)] hover:bg-[#2c2e34] hover:text-white transition-colors"
        >
          {isMaximized ? <Copy size={11} strokeWidth={1.75} /> : <Square size={11} strokeWidth={1.75} />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close window"
          title="Close"
          className="flex items-center justify-center w-11 h-full text-[var(--text-secondary)] hover:bg-[#c42b1c] hover:text-white transition-colors"
        >
          <X size={14} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
