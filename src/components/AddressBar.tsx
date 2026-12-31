import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Download,
  FolderTree,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { splitWindowsBreadcrumbs } from '../utils/formatters';
import { APP_VERSION } from '../version';

interface AddressBarProps {
  folderPath: string;
  archivePath?: string;
  archiveSubPath: string;
  canBack: boolean;
  canForward: boolean;
  canUp: boolean;
  quickFilter: string;
  showFolderTree: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onRefresh: () => void;
  onNavigateFolder: (folderPath: string) => void;
  onNavigateArchiveSub: (subPath: string) => void;
  onQuickFilterChange: (value: string) => void;
  onToggleTree: () => void;
  onImportFiles: () => void;
  onOpenBuildKit?: () => void;
}

export function AddressBar({
  folderPath,
  archivePath,
  archiveSubPath,
  canBack,
  canForward,
  canUp,
  quickFilter,
  showFolderTree,
  onBack,
  onForward,
  onUp,
  onRefresh,
  onNavigateFolder,
  onNavigateArchiveSub,
  onQuickFilterChange,
  onToggleTree,
  onImportFiles,
  onOpenBuildKit,
}: AddressBarProps) {
  const [editing, setEditing] = useState(false);
  const fullDisplayPath = archivePath
    ? archiveSubPath
      ? `${archivePath}\\${archiveSubPath.replace(/\//g, '\\')}`
      : archivePath
    : folderPath;
  const [draftPath, setDraftPath] = useState(fullDisplayPath);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftPath(fullDisplayPath);
  }, [fullDisplayPath]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const folderCrumbs = splitWindowsBreadcrumbs(folderPath);
  const archiveName = archivePath ? archivePath.split('\\').pop() ?? archivePath : null;
  const archiveSubParts = archiveSubPath ? archiveSubPath.split('/').filter(Boolean) : [];

  const handleSubmitPath = (e: React.FormEvent) => {
    e.preventDefault();
    setEditing(false);
    const trimmed = draftPath.trim();
    if (!trimmed) return;
    onNavigateFolder(trimmed);
  };

  return (
    <div className="flex items-center gap-1.5 px-2 py-1.5 bg-[var(--bg-chrome)] border-b border-[var(--border-subtle)] shrink-0">
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={!canBack}
          aria-label="Back"
          title="Back (Alt+Left)"
          className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white disabled:opacity-30 disabled:pointer-events-none"
        >
          <ArrowLeft size={14} />
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={!canForward}
          aria-label="Forward"
          title="Forward (Alt+Right)"
          className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white disabled:opacity-30 disabled:pointer-events-none"
        >
          <ArrowRight size={14} />
        </button>
        <button
          type="button"
          onClick={onUp}
          disabled={!canUp}
          aria-label="Up one level"
          title="Up one level (Backspace)"
          className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white disabled:opacity-30 disabled:pointer-events-none"
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh"
          title="Refresh (F5)"
          className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
        >
          <RefreshCw size={13} />
        </button>
        <button
          type="button"
          onClick={onToggleTree}
          aria-label="Toggle folder tree"
          title="Toggle folder tree panel"
          className={`desktop-btn flex items-center justify-center w-7 h-7 rounded ml-0.5 ${
            showFolderTree
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white'
          }`}
        >
          <FolderTree size={14} />
        </button>
      </div>

      {/* Address / breadcrumb bar */}
      <div
        className="flex-1 min-w-0 h-7 flex items-center bg-[#1b1c20] border border-[var(--border-subtle)] rounded px-2 overflow-hidden hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] transition-colors"
        onDoubleClick={() => setEditing(true)}
      >
        {editing ? (
          <form onSubmit={handleSubmitPath} className="w-full">
            <input
              ref={inputRef}
              type="text"
              value={draftPath}
              onChange={(e) => setDraftPath(e.target.value)}
              onBlur={() => setEditing(false)}
              aria-label="Address path"
              className="w-full bg-transparent text-[12px] font-mono-tabular text-white outline-none"
            />
          </form>
        ) : (
          <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
            {folderCrumbs.map((crumb, idx) => (
              <div key={crumb.path} className="flex items-center shrink-0">
                {idx > 0 && <ChevronRight size={12} className="text-[var(--text-muted)] mx-0.5" />}
                <button
                  type="button"
                  onClick={() => onNavigateFolder(crumb.path)}
                  className="px-1.5 py-0.5 text-[12px] text-[var(--text-secondary)] hover:text-white hover:bg-[var(--bg-elevated)] rounded whitespace-nowrap transition-colors"
                >
                  {crumb.label}
                </button>
              </div>
            ))}
            {archiveName && (
              <>
                <ChevronRight size={12} className="text-[var(--text-muted)] mx-0.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => onNavigateArchiveSub('')}
                  className="px-1.5 py-0.5 text-[12px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] rounded whitespace-nowrap shrink-0 transition-colors"
                >
                  {archiveName}
                </button>
              </>
            )}
            {archiveSubParts.map((part, i) => {
              const targetSub = archiveSubParts.slice(0, i + 1).join('/');
              return (
                <div key={targetSub} className="flex items-center shrink-0">
                  <ChevronRight size={12} className="text-[var(--text-muted)] mx-0.5" />
                  <button
                    type="button"
                    onClick={() => onNavigateArchiveSub(targetSub)}
                    className="px-1.5 py-0.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] rounded whitespace-nowrap transition-colors"
                  >
                    {part}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick filter input */}
      <div className="relative flex items-center w-[clamp(112px,13vw,220px)] h-7 bg-[#1b1c20] border border-[var(--border-subtle)] rounded px-2 focus-within:border-[var(--accent)] transition-colors shrink-0">
        <Search size={12} className="text-[var(--text-muted)] shrink-0 mr-1.5" />
        <input
          type="text"
          value={quickFilter}
          onChange={(e) => onQuickFilterChange(e.target.value)}
          placeholder="Filter view..."
          aria-label="Filter current listing"
          className="w-full bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
        />
        {quickFilter && (
          <button
            type="button"
            onClick={() => onQuickFilterChange('')}
            aria-label="Clear filter"
            className="text-[var(--text-muted)] hover:text-white ml-1"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* Open real file from PC button */}
      <button
        type="button"
        onClick={onImportFiles}
        className="desktop-btn flex items-center gap-1.5 h-7 px-2.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0"
        title="Open archive or import files from your computer"
      >
        <Upload size={12} className="text-[var(--accent)]" />
        <span className="hidden sm:inline">Open File</span>
      </button>

      {/* Download Windows Build Kit button (Web Preview only) */}
      {onOpenBuildKit && (
        <button
          type="button"
          onClick={onOpenBuildKit}
          className="desktop-btn flex items-center gap-1.5 h-7 px-2.5 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] text-[12px] font-semibold whitespace-nowrap shrink-0"
          title={`Download Windows Build Kit v${APP_VERSION} (.zip / .bat)`}
          aria-label={`Download Windows Build Kit v${APP_VERSION}`}
        >
          <Download size={12} />
          <span className="hidden md:inline">Build Kit</span>
        </button>
      )}
    </div>
  );
}
