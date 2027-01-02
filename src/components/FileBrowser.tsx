import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Upload } from 'lucide-react';
import { FileTypeIcon } from './FileTypeIcon';
import { formatBytes, formatDateTime } from '../utils/formatters';
import type { SortColumn, SortDirection } from '../types/archive';

const ROW_HEIGHT = 31;
const VIRTUAL_OVERSCAN = 12;
const VIRTUAL_THRESHOLD = 150;

export interface BrowserRowItem {
  id: string;
  keyPath: string; // VFS path, native disk path, or archive entry path
  name: string;
  isDirectory: boolean;
  isArchive: boolean;
  encrypted?: boolean;
  size: number;
  packedSize: number;
  type: string;
  modified: number;
  crc32: string;
}

interface FileBrowserProps {
  rows: BrowserRowItem[];
  showParentRow: boolean;
  selectedIds: Set<string>;
  sortColumn: SortColumn;
  sortDirection: SortDirection;
  showGridLines: boolean;
  emptyMessage: string;
  isDraggingOver: boolean;
  renamingKeyPath?: string | null;
  renameValue?: string;
  onRenameValueChange?: (val: string) => void;
  onCommitInlineRename?: () => void;
  onCancelInlineRename?: () => void;
  onSort: (col: SortColumn) => void;
  onSelect: (ids: Set<string>, anchorId?: string) => void;
  onOpenRow: (row: BrowserRowItem) => void;
  onOpenParent: () => void;
  onContextMenu: (e: React.MouseEvent, row?: BrowserRowItem) => void;
  onImportFiles: () => void;
  onDragStateChange: (active: boolean) => void;
  onDropFiles: (files: FileList) => void;
}

const COLUMNS: Array<{ id: SortColumn; label: string; width: string; align: 'left' | 'right' }> = [
  { id: 'name', label: 'Name', width: 'minmax(200px, 2.6fr)', align: 'left' },
  { id: 'size', label: 'Size', width: 'minmax(88px, 0.55fr)', align: 'right' },
  { id: 'packedSize', label: 'Packed Size', width: 'minmax(98px, 0.6fr)', align: 'right' },
  { id: 'type', label: 'Type', width: 'minmax(124px, 0.9fr)', align: 'left' },
  { id: 'modified', label: 'Modified', width: 'minmax(136px, 0.85fr)', align: 'left' },
  { id: 'crc32', label: 'CRC / Checksum', width: 'minmax(132px, 0.8fr)', align: 'left' },
];

function FileBrowserComponent({
  rows,
  showParentRow,
  selectedIds,
  sortColumn,
  sortDirection,
  showGridLines,
  emptyMessage,
  isDraggingOver,
  renamingKeyPath,
  renameValue = '',
  onRenameValueChange,
  onCommitInlineRename,
  onCancelInlineRename,
  onSort,
  onSelect,
  onOpenRow,
  onOpenParent,
  onContextMenu,
  onImportFiles,
  onDragStateChange,
  onDropFiles,
}: FileBrowserProps) {
  const anchorRef = useRef<string | null>(null);
  const rowsRef = useRef<BrowserRowItem[]>(rows);
  rowsRef.current = rows;
  const renameInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const gridTemplate = COLUMNS.map((c) => c.width).join(' ');

  // Measure viewport height once and on resize for smooth row windowing
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setViewportHeight(el.clientHeight || 600);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 0) setViewportHeight(h);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Clamp scroll offset when navigating into a shorter directory
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, rows.length * ROW_HEIGHT + 64 - el.clientHeight);
    if (el.scrollTop > maxScroll) {
      el.scrollTop = 0;
      setScrollTop(0);
    }
  }, [rows.length]);

  const handleScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (scrollContainerRef.current) {
        setScrollTop(scrollContainerRef.current.scrollTop);
      }
    });
  };

  // Focus and select filename stem (preserving extension) when inline rename starts
  useEffect(() => {
    if (!renamingKeyPath) return;
    const input = renameInputRef.current;
    if (!input) return;
    input.focus();
    const row = rowsRef.current.find((r) => r.keyPath === renamingKeyPath);
    const val = input.value;
    if (row && !row.isDirectory) {
      const dot = val.lastIndexOf('.');
      if (dot > 0) {
        input.setSelectionRange(0, dot);
        return;
      }
    }
    input.select();
  }, [renamingKeyPath]);

  const handleRowClick = (e: React.MouseEvent, row: BrowserRowItem) => {
    e.stopPropagation();
    const isCtrl = e.ctrlKey || e.metaKey;
    const isShift = e.shiftKey;

    if (isShift && anchorRef.current) {
      const startIdx = rows.findIndex((r) => r.id === anchorRef.current);
      const endIdx = rows.findIndex((r) => r.id === row.id);
      if (startIdx >= 0 && endIdx >= 0) {
        const lo = Math.min(startIdx, endIdx);
        const hi = Math.max(startIdx, endIdx);
        const next = isCtrl ? new Set(selectedIds) : new Set<string>();
        for (let i = lo; i <= hi; i++) next.add(rows[i].id);
        onSelect(next, anchorRef.current);
        return;
      }
    }

    if (isCtrl) {
      const next = new Set(selectedIds);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      anchorRef.current = row.id;
      onSelect(next, row.id);
      return;
    }

    anchorRef.current = row.id;
    onSelect(new Set([row.id]), row.id);
  };

  const shouldVirtualize = rows.length > VIRTUAL_THRESHOLD && !renamingKeyPath;
  const headerOffset = 32 + (showParentRow ? 30 : 0);
  const effectiveScroll = Math.max(0, scrollTop - headerOffset);
  const startIdx = shouldVirtualize
    ? Math.min(rows.length, Math.max(0, Math.floor(effectiveScroll / ROW_HEIGHT) - VIRTUAL_OVERSCAN))
    : 0;
  const visibleCount = shouldVirtualize
    ? Math.ceil(viewportHeight / ROW_HEIGHT) + VIRTUAL_OVERSCAN * 2
    : rows.length;
  const endIdx = shouldVirtualize ? Math.min(rows.length, startIdx + visibleCount) : rows.length;
  const visibleRows = shouldVirtualize ? rows.slice(startIdx, endIdx) : rows;
  const topPad = shouldVirtualize ? startIdx * ROW_HEIGHT : 0;
  const bottomPad = shouldVirtualize ? Math.max(0, (rows.length - endIdx) * ROW_HEIGHT) : 0;

  return (
    <div
      className="relative flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-window)] overflow-hidden select-none"
      onClick={() => {
        if (!renamingKeyPath) onSelect(new Set());
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, undefined);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingOver) onDragStateChange(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) onDragStateChange(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDragStateChange(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Horizontally scrollable grid wrapper */}
      <div
        ref={scrollContainerRef}
        onScroll={rows.length > VIRTUAL_THRESHOLD ? handleScroll : undefined}
        className="flex-1 overflow-auto min-h-0"
      >
        <div className="min-w-[778px]">
          {/* Column headers */}
          <div
            role="row"
            className="sticky top-0 z-10 grid items-center h-8 bg-[#24262b] border-b border-[var(--border-subtle)] text-[11.5px] font-semibold text-[var(--text-secondary)]"
            style={{ gridTemplateColumns: gridTemplate }}
          >
            {COLUMNS.map((col, idx) => {
              const isSorted = sortColumn === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSort(col.id);
                  }}
                  className={`flex items-center gap-1 h-full px-3 hover:bg-[var(--bg-elevated)] hover:text-white transition-colors ${
                    col.align === 'right' ? 'justify-end' : 'justify-start'
                  } ${idx < COLUMNS.length - 1 ? 'border-r border-[var(--border-subtle)]/70' : ''}`}
                >
                  <span className="truncate">{col.label}</span>
                  {isSorted &&
                    (sortDirection === 'asc' ? (
                      <ChevronUp size={12} className="text-[var(--accent)] shrink-0" />
                    ) : (
                      <ChevronDown size={12} className="text-[var(--accent)] shrink-0" />
                    ))}
                </button>
              );
            })}
          </div>

          {/* List rows */}
          <div role="list" aria-label="Files and archives">
            {showParentRow && (
              <div
                role="listitem"
                tabIndex={0}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onOpenParent();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpenParent();
                }}
                className={`grid items-center h-[30px] text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer ${
                  showGridLines ? 'border-b border-[var(--border-subtle)]/40' : ''
                }`}
                style={{ gridTemplateColumns: gridTemplate }}
              >
                <div className="flex items-center gap-2 px-3 truncate">
                  <FileTypeIcon name=".." isParent size={14} />
                  <span className="font-mono-tabular">..</span>
                </div>
                <div className="px-3 text-right text-[var(--text-muted)]">—</div>
                <div className="px-3 text-right text-[var(--text-muted)]">—</div>
                <div className="px-3 text-[var(--text-muted)]">Parent folder</div>
                <div className="px-3 text-[var(--text-muted)]">—</div>
                <div className="px-3 text-[var(--text-muted)]">—</div>
              </div>
            )}

            {topPad > 0 && <div aria-hidden="true" style={{ height: topPad }} />}

            {visibleRows.map((row, idx) => {
              const isSelected = selectedIds.has(row.id);
              const isRenaming = renamingKeyPath === row.keyPath;
              return (
                <div
                  key={row.id || `${row.keyPath}-${startIdx + idx}`}
                  role="listitem"
                  aria-selected={isSelected}
                  tabIndex={0}
                  onClick={(e) => handleRowClick(e, row)}
                  onDoubleClick={(e) => {
                    if (isRenaming) return;
                    e.stopPropagation();
                    onOpenRow(row);
                  }}
                  onKeyDown={(e) => {
                    if (isRenaming) return;
                    if (e.key === 'Enter') onOpenRow(row);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!selectedIds.has(row.id)) {
                      anchorRef.current = row.id;
                      onSelect(new Set([row.id]), row.id);
                    }
                    onContextMenu(e, row);
                  }}
                  className={`grid items-center h-[31px] text-[12.5px] cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                    isSelected
                      ? 'bg-[var(--bg-selected)] text-white'
                      : 'text-[var(--text-primary)] hover:bg-[#2a2c32]'
                  } ${showGridLines ? 'border-b border-[var(--border-subtle)]/40' : ''}`}
                  style={{ gridTemplateColumns: gridTemplate, contain: 'layout style paint' }}
                >
                  <div className="flex items-center gap-2 px-3 min-w-0">
                    <FileTypeIcon
                      name={row.name}
                      isDirectory={row.isDirectory}
                      isArchive={row.isArchive}
                      isEncrypted={row.encrypted}
                      size={16}
                    />
                    {isRenaming ? (
                      <input
                        ref={renameInputRef}
                        type="text"
                        aria-label={`Rename ${row.name}`}
                        value={renameValue}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onChange={(e) => onRenameValueChange?.(e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onCommitInlineRename?.();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onCancelInlineRename?.();
                          }
                        }}
                        onBlur={() => onCommitInlineRename?.()}
                        className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[#18191d] border border-[var(--accent)] text-[12.5px] text-white outline-none select-text"
                      />
                    ) : (
                      <span className={`truncate ${isSelected ? 'font-medium' : ''}`}>
                        {row.name}
                      </span>
                    )}
                    {!isRenaming && row.encrypted && (
                      <Lock
                        size={11}
                        className="text-[var(--accent)] shrink-0"
                        aria-label="Encrypted"
                      />
                    )}
                  </div>
                  <div className="px-3 text-right font-mono-tabular text-[12px] text-[var(--text-secondary)]">
                    {row.isDirectory && row.size === 0 ? '—' : formatBytes(row.size)}
                  </div>
                  <div className="px-3 text-right font-mono-tabular text-[12px] text-[var(--text-secondary)]">
                    {row.isDirectory && row.packedSize === 0 ? '—' : formatBytes(row.packedSize)}
                  </div>
                  <div className="px-3 text-[12px] text-[var(--text-secondary)] truncate">
                    {row.type}
                  </div>
                  <div className="px-3 font-mono-tabular text-[11.5px] text-[var(--text-secondary)] whitespace-nowrap">
                    {formatDateTime(row.modified)}
                  </div>
                  <div className="px-3 font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                    {row.crc32 || '—'}
                  </div>
                </div>
              );
            })}

            {bottomPad > 0 && <div aria-hidden="true" style={{ height: bottomPad }} />}

            {rows.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <p className="text-[13px] text-[var(--text-secondary)] mb-3">{emptyMessage}</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onImportFiles();
                  }}
                  className="desktop-btn inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[12px] font-medium text-[var(--text-primary)]"
                >
                  <Upload size={13} className="text-[var(--accent)]" />
                  <span>Open or Import Files</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Drag and drop overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[var(--accent)] bg-[#1e1f22]/90">
          <Upload size={32} className="text-[var(--accent)] mb-2" />
          <p className="text-[14px] font-semibold text-white">Drop files or archives here</p>
          <p className="text-[12px] text-[var(--text-secondary)] mt-1">
            Archives will be opened or added to the current view
          </p>
        </div>
      )}
    </div>
  );
}

export const FileBrowser = memo(FileBrowserComponent);
