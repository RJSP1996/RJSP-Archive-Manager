import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MenuEntry } from './MenuBar';

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: Math.min(x, Math.max(8, window.innerWidth - 260)),
    top: Math.min(y, Math.max(8, window.innerHeight - items.length * 28 - 24)),
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    setPos({
      left: Math.max(8, Math.min(x, maxLeft)),
      top: Math.max(8, Math.min(y, maxTop)),
    });
  }, [x, y, items]);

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

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: pos.left, top: pos.top }}
      className="menu-enter fixed z-[70] min-w-[238px] max-w-[320px] py-1 bg-[#2b2d33] border border-[var(--border-strong)] rounded-md shadow-2xl select-none"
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
            className={`flex items-center justify-between w-full px-2.5 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors ${
              item.primary ? 'font-semibold text-white' : ''
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-4 h-4 inline-flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                {item.icon ?? null}
              </span>
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="ml-5 text-[11px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
