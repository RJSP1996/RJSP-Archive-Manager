import { memo } from 'react';
import { formatBytes, formatRatio } from '../utils/formatters';

interface StatusBarProps {
  totalItems: number;
  selectedCount: number;
  selectedBytes: number;
  totalSize: number;
  totalPackedSize: number;
  archiveFormatLabel?: string;
  isEncrypted?: boolean;
  notice?: string | null;
}

function StatusBarComponent({
  totalItems,
  selectedCount,
  selectedBytes,
  totalSize,
  totalPackedSize,
  archiveFormatLabel,
  isEncrypted,
  notice,
}: StatusBarProps) {
  return (
    <footer className="flex items-center justify-between gap-4 h-7 px-3 bg-[#1d1e22] border-t border-[var(--border-subtle)] text-[11.5px] text-[var(--text-secondary)] select-none shrink-0 overflow-hidden">
      <div className="flex items-center gap-3 min-w-0 truncate">
        {notice ? (
          <span className="text-[var(--accent)] font-medium truncate">{notice}</span>
        ) : (
          <>
            <span className="whitespace-nowrap font-mono-tabular">
              {selectedCount > 0
                ? `Selected ${selectedCount} item${selectedCount === 1 ? '' : 's'} (${formatBytes(selectedBytes)})`
                : `${totalItems} item${totalItems === 1 ? '' : 's'}`}
            </span>
            <span aria-hidden="true" className="text-[var(--border-strong)]">
              ·
            </span>
            <span className="whitespace-nowrap font-mono-tabular">
              Total {formatBytes(totalSize)}
            </span>
            {archiveFormatLabel && totalSize > 0 && (
              <>
                <span aria-hidden="true" className="text-[var(--border-strong)]">
                  ·
                </span>
                <span className="whitespace-nowrap font-mono-tabular">
                  Packed {formatBytes(totalPackedSize)} ({formatRatio(totalSize, totalPackedSize)} saved)
                </span>
              </>
            )}
          </>
        )}
      </div>

      <div className="hidden sm:flex items-center gap-2.5 shrink-0 text-[var(--text-muted)]">
        {archiveFormatLabel && (
          <>
            <span className="text-[var(--text-secondary)] whitespace-nowrap">
              {archiveFormatLabel}
              {isEncrypted ? ' · Encrypted' : ''}
            </span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span className="whitespace-nowrap">Made by RJSP (Rodney Jan S. Parian)</span>
      </div>
    </footer>
  );
}

export const StatusBar = memo(StatusBarComponent);
