import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';

export interface MenuEntry {
  id: string;
  label?: string;
  shortcut?: string;
  separator?: boolean;
  disabled?: boolean;
  checked?: boolean;
  primary?: boolean;
  icon?: ReactNode;
  onClick?: () => void;
}

export interface MenuDefinition {
  id: string;
  label: string;
  items: MenuEntry[];
}

interface MenuBarProps {
  menus: MenuDefinition[];
}

export function MenuBar({ menus }: MenuBarProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <nav
      ref={barRef}
      aria-label="Main menu"
      className="relative flex items-center h-7 px-1.5 bg-[var(--bg-chrome)] border-b border-[var(--border-subtle)] select-none shrink-0 z-40"
    >
      {menus.map((menu) => {
        const isOpen = openId === menu.id;
        return (
          <div key={menu.id} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : menu.id)}
              onMouseEnter={() => {
                if (openId && openId !== menu.id) setOpenId(menu.id);
              }}
              className={`px-2.5 h-6 text-[12px] rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                isOpen
                  ? 'bg-[var(--bg-hover)] text-white'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {menu.label}
            </button>

            {isOpen && (
              <div
                role="menu"
                className="menu-enter absolute left-0 top-full mt-0.5 min-w-[232px] py-1 bg-[#2b2d33] border border-[var(--border-strong)] rounded-md shadow-2xl z-50"
              >
                {menu.items.map((item) => {
                  if (item.separator) {
                    return (
                      <div
                        key={item.id}
                        role="separator"
                        className="my-1 mx-2 h-px bg-[var(--border-subtle)]"
                      />
                    );
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpenId(null);
                        item.onClick?.();
                      }}
                      className="flex items-center justify-between w-full px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-3.5 inline-flex items-center justify-center text-[var(--accent)]">
                          {item.checked ? <Check size={12} strokeWidth={2.5} /> : null}
                        </span>
                        {item.label}
                      </span>
                      {item.shortcut && (
                        <span className="ml-6 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
