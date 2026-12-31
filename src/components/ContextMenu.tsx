import { useEffect, useRef } from 'react';
import type { MenuEntry } from './MenuBar';

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const clampedX = Math.min(x, Math.max(8, window.innerWidth - 230));
  const clampedY = Math.min(y, Math.max(8, window.innerHeight - items.length * 28 - 24));

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: clampedX, top: clampedY }}
      className="menu-enter fixed z-[70] min-w-[218px] py-1 bg-[#2b2d33] border border-[var(--border-strong)] rounded-md shadow-2xl select-none"
    >
      {items.map((item) => {
        if (item.separator) {
          return <div key={item.id} role="separator" className="my-1 mx-2 h-px bg-[var(--border-subtle)]" />;
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onClick?.();
            }}
            className="flex items-center justify-between w-full px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <span className="whitespace-nowrap">{item.label}</span>
            {item.shortcut && (
              <span className="ml-5 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
