import { memo, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, HardDrive, Star, Archive, Folder } from 'lucide-react';
import { FileTypeIcon } from './FileTypeIcon';
import { formatBytes } from '../utils/formatters';
import type {
  FavoriteItem,
  NativeDriveInfo,
  NativeQuickFolder,
  VfsNode,
} from '../types/archive';

interface FolderTreeProps {
  nodes: VfsNode[];
  favorites: FavoriteItem[];
  currentSource: 'sample' | 'native';
  currentFolderPath: string;
  currentArchivePath?: string;
  nativeDrives?: NativeDriveInfo[];
  nativeQuickFolders?: NativeQuickFolder[];
  onSelectFolder: (path: string, source?: 'sample' | 'native') => void;
  onSelectArchive: (path: string, source?: 'sample' | 'native') => void;
}

function FolderTreeComponent({
  nodes,
  favorites,
  currentSource,
  currentFolderPath,
  currentArchivePath,
  nativeDrives = [],
  nativeQuickFolders = [],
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

  const { folderChildrenMap, archives } = useMemo(() => {
    const map = new Map<string, VfsNode[]>();
    const arcList: VfsNode[] = [];
    for (const n of nodes) {
      if (n.isDirectory) {
        const parentKey = n.parentPath.toLowerCase();
        const list = map.get(parentKey);
        if (list) list.push(n);
        else map.set(parentKey, [n]);
      } else if (n.isArchive) {
        arcList.push(n);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    arcList.sort((a, b) => a.name.localeCompare(b.name));
    return { folderChildrenMap: map, archives: arcList };
  }, [nodes]);

  const renderFolderChildren = (parentPath: string, depth: number) => {
    const childFolders = folderChildrenMap.get(parentPath.toLowerCase()) ?? [];

    return childFolders.map((folder) => {
      const subChildren = folderChildrenMap.get(folder.path.toLowerCase());
      const hasSub = Boolean(subChildren && subChildren.length > 0);
      const isOpen = expanded.has(folder.path);
      const isActive =
        currentSource === 'sample' &&
        !currentArchivePath &&
        currentFolderPath.toLowerCase() === folder.path.toLowerCase();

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
              onClick={() => onSelectFolder(folder.path, 'sample')}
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

  return (
    <aside
      aria-label="Folder navigation"
      className="w-[clamp(180px,15vw,272px)] hidden md:flex flex-col bg-[#212226] border-r border-[var(--border-subtle)] select-none shrink-0 overflow-y-auto py-2 px-1.5"
    >
      {/* Real Windows Drives & Quick Folders (when running in Windows Desktop App) */}
      {(nativeDrives.length > 0 || nativeQuickFolders.length > 0) && (
        <div className="mb-3" data-testid="native-drives-section">
          <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--accent)]">
            <HardDrive size={11} />
            <span>This PC (Windows)</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {nativeQuickFolders.map((qf) => {
              const active =
                currentSource === 'native' &&
                !currentArchivePath &&
                currentFolderPath.toLowerCase() === qf.path.toLowerCase();
              return (
                <button
                  key={qf.id}
                  type="button"
                  onClick={() => onSelectFolder(qf.path, 'native')}
                  className={`flex items-center gap-2 h-6 px-2.5 rounded-[4px] text-left text-[12px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
                  }`}
                >
                  <Folder size={13} className="text-[var(--accent)] shrink-0" />
                  <span className="truncate">{qf.label}</span>
                </button>
              );
            })}
            {nativeDrives.map((drv) => {
              const active =
                currentSource === 'native' &&
                !currentArchivePath &&
                currentFolderPath.replace(/\\+$/, '').toLowerCase() ===
                  drv.path.replace(/\\+$/, '').toLowerCase();
              return (
                <button
                  key={drv.path}
                  type="button"
                  onClick={() => onSelectFolder(drv.path, 'native')}
                  title={
                    drv.totalBytes > 0
                      ? `${drv.label} · ${formatBytes(drv.freeBytes)} free of ${formatBytes(drv.totalBytes)}`
                      : drv.label
                  }
                  className={`flex items-center justify-between gap-1.5 h-6 px-2.5 rounded-[4px] text-left text-[12px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <HardDrive size={13} className="text-[#91a4be] shrink-0" />
                    <span className="truncate">{drv.label}</span>
                  </span>
                  {drv.freeBytes > 0 && (
                    <span className="text-[10px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                      {formatBytes(drv.freeBytes)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Favorites */}
      <div className="mb-3">
        <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <Star size={11} />
          <span>Favorites</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {favorites.map((fav) => {
            const favSource = fav.source ?? 'sample';
            const active =
              currentSource === favSource &&
              (fav.kind === 'archive'
                ? currentArchivePath === fav.path
                : !currentArchivePath && currentFolderPath.toLowerCase() === fav.path.toLowerCase());
            return (
              <button
                key={fav.id}
                type="button"
                onClick={() =>
                  fav.kind === 'archive'
                    ? onSelectArchive(fav.path, favSource)
                    : onSelectFolder(fav.path, favSource)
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

      {/* Local Workspace Drive / Directory Tree */}
      <div className="mb-3">
        <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <HardDrive size={11} />
          <span>Workspace</span>
        </div>
        <div
          className={`flex items-center h-6 px-2 rounded-[4px] transition-colors ${
            currentSource === 'sample' && !currentArchivePath && currentFolderPath === 'C:\\'
              ? 'bg-[var(--accent-soft)] text-white'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-white'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleExpand('C:\\')}
            aria-label="Toggle Workspace"
            className="w-4 h-4 flex items-center justify-center shrink-0 mr-0.5 text-[var(--text-muted)]"
          >
            {expanded.has('C:\\') ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          </button>
          <button
            type="button"
            onClick={() => onSelectFolder('C:\\', 'sample')}
            className="flex items-center gap-1.5 flex-1 text-left text-[12px]"
          >
            <HardDrive size={13} className="text-[#91a4be] shrink-0" />
            <span className="truncate">Local Drive (C:)</span>
          </button>
        </div>
        {expanded.has('C:\\') && renderFolderChildren('C:\\', 1)}
      </div>

      {/* Archives quick list (shown only once user has archives in workspace) */}
      {archives.length > 0 && (
        <div>
          <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
            <Archive size={11} />
            <span>Workspace Archives</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {archives.slice(0, 8).map((arc) => {
              const active = currentSource === 'sample' && currentArchivePath === arc.path;
              return (
                <button
                  key={arc.id}
                  type="button"
                  onClick={() => onSelectArchive(arc.path, 'sample')}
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

export const FolderTree = memo(FolderTreeComponent);
