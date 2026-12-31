import { useState } from 'react';
import { ChevronDown, ChevronRight, HardDrive, Star, Archive } from 'lucide-react';
import { FileTypeIcon } from './FileTypeIcon';
import type { FavoriteItem, VfsNode } from '../types/archive';

interface FolderTreeProps {
  nodes: VfsNode[];
  favorites: FavoriteItem[];
  currentFolderPath: string;
  currentArchivePath?: string;
  onSelectFolder: (path: string) => void;
  onSelectArchive: (path: string) => void;
}

export function FolderTree({
  nodes,
  favorites,
  currentFolderPath,
  currentArchivePath,
  onSelectFolder,
  onSelectArchive,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set([
        'C:\\',
        'C:\\Users',
        'C:\\Users\\RJSP',
        'C:\\Users\\RJSP\\Documents',
      ])
  );

  const toggleExpand = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderFolderChildren = (parentPath: string, depth: number) => {
    const childFolders = nodes
      .filter((n) => n.isDirectory && n.parentPath.toLowerCase() === parentPath.toLowerCase())
      .sort((a, b) => a.name.localeCompare(b.name));

    return childFolders.map((folder) => {
      const hasSub = nodes.some(
        (n) => n.isDirectory && n.parentPath.toLowerCase() === folder.path.toLowerCase()
      );
      const isOpen = expanded.has(folder.path);
      const isActive = !currentArchivePath && currentFolderPath.toLowerCase() === folder.path.toLowerCase();

      return (
        <div key={folder.path}>
          <div
            className={`flex items-center h-6 pr-2 rounded-[4px] cursor-pointer transition-colors ${
              isActive
                ? 'bg-[var(--accent-soft)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
            }`}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
          >
            <button
              type="button"
              onClick={() => hasSub && toggleExpand(folder.path)}
              aria-label={isOpen ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
              className={`w-4 h-4 flex items-center justify-center shrink-0 mr-0.5 ${
                hasSub ? 'text-[var(--text-muted)] hover:text-white' : 'invisible'
              }`}
            >
              {isOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </button>
            <button
              type="button"
              onClick={() => onSelectFolder(folder.path)}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-left text-[12px]"
            >
              <FileTypeIcon name={folder.name} isDirectory isOpen={isOpen || isActive} size={14} />
              <span className="truncate">{folder.name}</span>
            </button>
          </div>
          {isOpen && hasSub && renderFolderChildren(folder.path, depth + 1)}
        </div>
      );
    });
  };

  const archives = nodes
    .filter((n) => n.isArchive && !n.isDirectory)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <aside
      aria-label="Folder navigation"
      className="w-[clamp(180px,15vw,272px)] hidden md:flex flex-col bg-[#212226] border-r border-[var(--border-subtle)] select-none shrink-0 overflow-y-auto py-2 px-1.5"
    >
      {/* Favorites */}
      <div className="mb-3">
        <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <Star size={11} />
          <span>Favorites</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {favorites.map((fav) => {
            const active =
              fav.kind === 'archive'
                ? currentArchivePath === fav.path
                : !currentArchivePath && currentFolderPath.toLowerCase() === fav.path.toLowerCase();
            return (
              <button
                key={fav.id}
                type="button"
                onClick={() =>
                  fav.kind === 'archive' ? onSelectArchive(fav.path) : onSelectFolder(fav.path)
                }
                className={`flex items-center gap-2 h-6 px-2.5 rounded-[4px] text-left text-[12px] transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
                }`}
              >
                <FileTypeIcon
                  name={fav.label}
                  isDirectory={fav.kind === 'folder'}
                  isArchive={fav.kind === 'archive'}
                  size={13}
                />
                <span className="truncate">{fav.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Drive / Directory Tree */}
      <div className="mb-3">
        <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <HardDrive size={11} />
          <span>Folders</span>
        </div>
        <div
          className={`flex items-center h-6 px-2 rounded-[4px] transition-colors ${
            !currentArchivePath && currentFolderPath === 'C:\\'
              ? 'bg-[var(--accent-soft)] text-white'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleExpand('C:\\')}
            aria-label="Toggle drive C"
            className="w-4 h-4 flex items-center justify-center shrink-0 mr-0.5 text-[var(--text-muted)]"
          >
            {expanded.has('C:\\') ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          </button>
          <button
            type="button"
            onClick={() => onSelectFolder('C:\\')}
            className="flex items-center gap-1.5 flex-1 text-left text-[12px]"
          >
            <HardDrive size={13} className="text-[#91a4be] shrink-0" />
            <span className="truncate">Local Disk (C:)</span>
          </button>
        </div>
        {expanded.has('C:\\') && renderFolderChildren('C:\\', 1)}
      </div>

      {/* Archives quick list */}
      {archives.length > 0 && (
        <div>
          <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
            <Archive size={11} />
            <span>Archives</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {archives.slice(0, 8).map((arc) => {
              const active = currentArchivePath === arc.path;
              return (
                <button
                  key={arc.id}
                  type="button"
                  onClick={() => onSelectArchive(arc.path)}
                  className={`flex items-center gap-2 h-6 px-2.5 rounded-[4px] text-left text-[12px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
                  }`}
                >
                  <FileTypeIcon name={arc.name} isArchive isEncrypted={arc.encrypted} showLockBadge size={13} />
                  <span className="truncate">{arc.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
