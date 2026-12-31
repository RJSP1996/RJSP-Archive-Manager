import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { MenuBar, type MenuDefinition, type MenuEntry } from './components/MenuBar';
import { Toolbar } from './components/Toolbar';
import { AddressBar } from './components/AddressBar';
import { FolderTree } from './components/FolderTree';
import { FileBrowser, type BrowserRowItem } from './components/FileBrowser';
import { ContextMenu } from './components/ContextMenu';
import { StatusBar } from './components/StatusBar';
import { ModalFrame } from './components/ModalFrame';
import {
  AddArchiveDialog,
  CommentDialog,
  ExtractDialog,
  PasswordPromptDialog,
  ProgressDialog,
  ProtectDialog,
  SfxDialog,
} from './components/dialogs/ArchiveDialogs';
import {
  FileViewerDialog,
  FindDialog,
  InfoDialog,
  RepairDialog,
  TestResultDialog,
  WizardDialog,
  type ArchiveInfoPayload,
} from './components/dialogs/InspectDialogs';
import {
  AboutDialog,
  BenchmarkDialog,
  CompareDialog,
  ConvertDialog,
  FormatsMatrixDialog,
  SettingsDialog,
  SplitDialog,
} from './components/dialogs/ToolsDialogs';
import { BuildKitDialog } from './components/dialogs/BuildKitDialog';
import { APP_NAME, APP_VERSION } from './version';
import {
  ArchivePasswordError,
  buildSelfExtractingPackage,
  compareArchiveEntries,
  computeBufferChecksums,
  convertArchiveFormat,
  createArchive,
  extractAllEntries,
  extractArchiveEntry,
  inspectArchive,
  mergeVolumes,
  rebuildZipArchive,
  repairArchive,
  splitIntoVolumes,
  testArchiveIntegrity,
  triggerBrowserDownload,
  UnsupportedCodecError,
  type ArchiveInputFile,
} from './engine/archiveEngine';
import { crc32Hex, sha256Hex } from './engine/checksums';
import { detectArchiveFormat, getFormatById, isArchiveFilename } from './engine/formatRegistry';
import {
  ACCENT_PRESETS,
  applyAccentPreset,
  loadFavorites,
  loadPreferences,
  saveFavorites,
  savePreferences,
} from './engine/preferences';
import { buildInitialWorkspace, DEFAULT_FOLDER } from './engine/sampleWorkspace';
import {
  clearPersistedWorkspace,
  loadPersistedWorkspace,
  savePersistedWorkspace,
} from './engine/workspaceDb';
import {
  getFileTypeLabel,
  getParentWindowsPath,
  isImagePreviewable,
  isTextPreviewable,
  joinWindowsPath,
  listDirectChildren,
  sortRows,
} from './utils/formatters';
import type {
  ActiveLocation,
  AnyTargetFormat,
  AppPreferences,
  ArchiveInspectResult,
  CodecStatus,
  CompareDiffItem,
  CreateArchiveOptions,
  ExtractOptions,
  FavoriteItem,
  NativeDriveInfo,
  NativeFsItem,
  NativeQuickFolder,
  ProgressSnapshot,
  SearchFilter,
  SearchResultItem,
  SortColumn,
  SortDirection,
  TestArchiveResult,
  VfsNode,
} from './types/archive';

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const textEncoder = new TextEncoder();

type ActiveModal =
  | { type: 'none' }
  | { type: 'add' }
  | { type: 'extract'; targetArchivePath: string }
  | { type: 'password'; targetArchivePath: string; errorMessage?: string; retryAction: 'open' | 'extract' | 'test' | 'comment' | 'protect' }
  | { type: 'comment'; targetArchivePath: string; initialComment: string; canEdit: boolean }
  | { type: 'protect'; targetArchivePath: string; encrypted: boolean }
  | { type: 'sfx'; targetArchivePath: string }
  | { type: 'viewer'; filename: string; contentText?: string; imageUrl?: string; sizeBytes: number; crc32: string; sha256: string; rawData: Uint8Array }
  | { type: 'test'; result: TestArchiveResult }
  | { type: 'info'; info: ArchiveInfoPayload }
  | { type: 'repair'; archiveName: string; report: string[]; recoveredCount: number; repairedName: string }
  | { type: 'find' }
  | { type: 'wizard' }
  | { type: 'convert'; targetArchivePath: string }
  | { type: 'split'; targetArchivePath: string }
  | { type: 'compare'; leftPath?: string }
  | { type: 'benchmark' }
  | { type: 'formats' }
  | { type: 'settings' }
  | { type: 'buildkit' }
  | { type: 'about' }
  | { type: 'rename'; currentName: string; targetKey: string; insideArchive: boolean }
  | { type: 'newFolder' }
  | { type: 'notice'; title: string; message: string; detail?: string };

export default function App() {
  const isNativeDesktop = Boolean(typeof window !== 'undefined' && window.rjspDesktop?.isDesktop);
  const [nodes, setNodes] = useState<VfsNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => loadFavorites());

  const [history, setHistory] = useState<ActiveLocation[]>([
    { source: 'sample', folderPath: DEFAULT_FOLDER, archivePath: undefined, archiveSubPath: '' },
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const location = history[historyIdx];
  const activeSource: 'sample' | 'native' = location.source === 'native' ? 'native' : 'sample';

  const [nativeDrives, setNativeDrives] = useState<NativeDriveInfo[]>([]);
  const [nativeQuickFolders, setNativeQuickFolders] = useState<NativeQuickFolder[]>([]);
  const [nativeDirItems, setNativeDirItems] = useState<NativeFsItem[]>([]);
  const [codecStatus, setCodecStatus] = useState<CodecStatus | null>(null);

  const [renamingKeyPath, setRenamingKeyPath] = useState<string | null>(null);
  const [inlineRenameValue, setInlineRenameValue] = useState('');

  const [openArchiveInfo, setOpenArchiveInfo] = useState<ArchiveInspectResult | null>(null);
  const [passwordCache, setPasswordCache] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortColumn, setSortColumn] = useState<SortColumn>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [quickFilter, setQuickFilter] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [modal, setModal] = useState<ActiveModal>({ type: 'none' });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; row?: BrowserRowItem } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showCommentPane, setShowCommentPane] = useState(true);

  const [findResults, setFindResults] = useState<SearchResultItem[]>([]);
  const [compareDiff, setCompareDiff] = useState<CompareDiffItem[] | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newFolderDraft, setNewFolderDraft] = useState('');

  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const cancelOpRef = useRef(false);
  const pauseOpRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const workspaceReadyRef = useRef(false);
  const skipBlurCommitRef = useRef(false);

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4000);
  }, []);

  // Apply customizable dark grey accent preset immediately
  useEffect(() => {
    applyAccentPreset(prefs.accent);
  }, [prefs.accent]);

  // Load persisted IndexedDB workspace or seed initial real binary archives on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await loadPersistedWorkspace();
        const initialNodes = saved && saved.length > 0 ? saved : await buildInitialWorkspace();
        if (!active) return;
        setNodes(initialNodes);
        workspaceReadyRef.current = true;
      } catch {
        // Ignore
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace changes automatically to IndexedDB (debounced)
  useEffect(() => {
    if (!workspaceReadyRef.current || nodes.length === 0) return;
    const timer = window.setTimeout(() => {
      void savePersistedWorkspace(nodes);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [nodes]);

  // Discover real Windows drives & bundled codec status inside Electron Desktop
  useEffect(() => {
    if (!isNativeDesktop) return;
    let active = true;
    window.rjspDesktop?.listDrives?.().then((res) => {
      if (!active || !res) return;
      setNativeDrives(res.drives ?? []);
      setNativeQuickFolders(res.quickFolders ?? []);
    }).catch(() => {});
    window.rjspDesktop?.getCodecStatus?.().then((st) => {
      if (active && st) setCodecStatus(st);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [isNativeDesktop]);

  const refreshNativeDir = useCallback(async (dirPath: string) => {
    if (!window.rjspDesktop?.readDir) return;
    try {
      const list = await window.rjspDesktop.readDir(dirPath);
      setNativeDirItems(list);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : `Unable to open ${dirPath}`);
    }
  }, [flashNotice]);

  useEffect(() => {
    if (activeSource === 'native' && !location.archivePath) {
      void refreshNativeDir(location.folderPath);
    }
  }, [activeSource, location.archivePath, location.folderPath, refreshNativeDir]);

  const nodeByPath = useMemo(() => {
    const map = new Map<string, VfsNode>();
    for (const n of nodes) map.set(n.path, n);
    return map;
  }, [nodes]);

  const activeArchiveNode =
    activeSource === 'sample' && location.archivePath ? nodeByPath.get(location.archivePath) : undefined;
  const activeArchiveDisplayName = location.archivePath
    ? activeArchiveNode?.name ?? location.archivePath.split('\\').pop() ?? location.archivePath
    : undefined;
  const canWriteCurrentArchive = activeArchiveNode
    ? ['zip', 'zipx', 'jar', 'apk', 'epub', 'war', 'ear'].includes(
        detectArchiveFormat(activeArchiveNode.name, activeArchiveNode.data).spec.id
      )
    : false;

  const navigate = useCallback(
    (next: ActiveLocation) => {
      const normalized: ActiveLocation = {
        ...next,
        source: next.source ?? activeSource,
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        sliced.push(normalized);
        return sliced;
      });
      setHistoryIdx((idx) => idx + 1);
      setSelectedIds(new Set());
      setRenamingKeyPath(null);
      setQuickFilter('');
    },
    [activeSource, historyIdx]
  );

  const upsertNode = useCallback((newNode: VfsNode) => {
    setNodes((prev) => {
      const idx = prev.findIndex((n) => n.path.toLowerCase() === newNode.path.toLowerCase());
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = newNode;
        return copy;
      }
      return [...prev, newNode];
    });
  }, []);

  const ensureFolderPath = useCallback((folderPath: string) => {
    const clean = folderPath.replace(/\//g, '\\').replace(/\\+$/, '');
    const parts = clean.split('\\').filter(Boolean);
    if (parts.length <= 1) return;
    setNodes((prev) => {
      const existing = new Set(prev.map((n) => n.path.toLowerCase()));
      const additions: VfsNode[] = [];
      let parent = `${parts[0]}\\`;
      for (let i = 1; i < parts.length; i++) {
        const cur = i === 1 ? `${parent}${parts[1]}` : `${parent}\\${parts[i]}`;
        if (!existing.has(cur.toLowerCase())) {
          additions.push({
            id: `vfs:${cur}`,
            name: parts[i],
            path: cur,
            parentPath: parent,
            isDirectory: true,
            size: 0,
            packedSize: 0,
            type: 'File folder',
            modified: Date.now(),
            crc32: '',
            isArchive: false,
          });
          existing.add(cur.toLowerCase());
        }
        parent = cur;
      }
      return additions.length ? [...prev, ...additions] : prev;
    });
  }, []);

  // Open an archive (supports Sample Workspace + real Windows disk + bundled 7z/zstd/lz4/xz/brotli codecs)
  const openArchive = useCallback(
    async (archivePath: string, pwOverride?: string, sourceOverride?: 'sample' | 'native') => {
      const src = sourceOverride ?? activeSource;
      const pw = pwOverride ?? passwordCache[archivePath];

      if (src === 'native') {
        if (!window.rjspDesktop?.inspectArchiveNative) return;
        try {
          const nativeRes = await window.rjspDesktop.inspectArchiveNative(archivePath, pw);
          const det = detectArchiveFormat(archivePath);
          const info: ArchiveInspectResult = {
            format: {
              ...det,
              spec: getFormatById(nativeRes.formatId || det.spec.id),
              detectedDetail: nativeRes.formatLabel || det.detectedDetail,
            },
            entries: nativeRes.entries,
            comment: nativeRes.comment || '',
            encrypted: Boolean(nativeRes.encrypted),
            filenamesHidden: Boolean(nativeRes.filenamesHidden),
            totalSize: nativeRes.totalSize,
            totalPackedSize: nativeRes.totalPackedSize,
            solid: Boolean(nativeRes.solid),
            methodSummary: nativeRes.methodSummary || det.spec.label,
          };
          setOpenArchiveInfo(info);
          if (pwOverride) {
            setPasswordCache((prev) => ({ ...prev, [archivePath]: pwOverride }));
          }
          navigate({
            source: 'native',
            folderPath: getParentWindowsPath(archivePath),
            archivePath,
            archiveSubPath: '',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to inspect native archive.';
          if (/password/i.test(msg)) {
            setModal({
              type: 'password',
              targetArchivePath: archivePath,
              errorMessage: msg,
              retryAction: 'open',
            });
          } else {
            setModal({
              type: 'notice',
              title: 'Cannot Open Archive',
              message: msg,
            });
          }
        }
        return;
      }

      const node = nodeByPath.get(archivePath);
      if (!node || !node.data) return;
      try {
        const info = await inspectArchive(node.name, node.data, pw);
        setOpenArchiveInfo(info);
        if (pwOverride) {
          setPasswordCache((prev) => ({ ...prev, [archivePath]: pwOverride }));
        }
        navigate({
          source: 'sample',
          folderPath: node.parentPath,
          archivePath: node.path,
          archiveSubPath: '',
        });
        setPrefs((prev) => {
          const updated: AppPreferences = {
            ...prev,
            recentPaths: [node.path, ...prev.recentPaths.filter((p) => p !== node.path)].slice(0, 8),
          };
          savePreferences(updated);
          return updated;
        });
      } catch (err) {
        if (err instanceof UnsupportedCodecError && window.rjspDesktop?.inspectBufferNative) {
          try {
            const nativeRes = await window.rjspDesktop.inspectBufferNative(node.name, node.data, pw);
            const det = detectArchiveFormat(node.name, node.data);
            setOpenArchiveInfo({
              format: det,
              entries: nativeRes.entries,
              comment: nativeRes.comment || '',
              encrypted: Boolean(nativeRes.encrypted),
              filenamesHidden: Boolean(nativeRes.filenamesHidden),
              totalSize: nativeRes.totalSize,
              totalPackedSize: nativeRes.totalPackedSize,
              solid: Boolean(nativeRes.solid),
              methodSummary: nativeRes.methodSummary || det.spec.label,
            });
            navigate({
              source: 'sample',
              folderPath: node.parentPath,
              archivePath: node.path,
              archiveSubPath: '',
            });
            return;
          } catch {
            // Fall through to honest unsupported dialog if header sample has no inner payload
          }
        }
        if (err instanceof UnsupportedCodecError) {
          setModal({
            type: 'notice',
            title: `${err.formatLabel} Detected`,
            message: err.reason,
            detail: `Header inspected cleanly for "${node.name}". Use Tools → Universal Format Matrix to see built-in vs. Windows desktop codec support.`,
          });
        } else if (err instanceof ArchivePasswordError) {
          setModal({
            type: 'password',
            targetArchivePath: archivePath,
            errorMessage: err.message,
            retryAction: 'open',
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Cannot Open Archive',
            message: err instanceof Error ? err.message : 'The archive appears damaged or unsupported.',
          });
        }
      }
    },
    [activeSource, navigate, nodeByPath, passwordCache]
  );

  // Refresh open archive metadata if user modified its bytes
  const reloadOpenArchive = useCallback(
    async (archivePath: string, bytes: Uint8Array, pw?: string) => {
      const node = nodeByPath.get(archivePath);
      const name = node?.name ?? archivePath.split('\\').pop() ?? 'Archive.zip';
      const info = await inspectArchive(name, bytes, pw ?? passwordCache[archivePath]);
      setOpenArchiveInfo(info);
    },
    [nodeByPath, passwordCache]
  );

  // Current rows displayed in FileBrowser
  const currentRows: BrowserRowItem[] = useMemo(() => {
    let raw: BrowserRowItem[] = [];
    if (location.archivePath && openArchiveInfo) {
      const entries = listDirectChildren(openArchiveInfo.entries, location.archiveSubPath);
      raw = entries.map((e) => ({
        id: e.id,
        keyPath: e.path,
        name: e.name,
        isDirectory: e.isDirectory,
        isArchive: false,
        encrypted: e.encrypted,
        size: e.size,
        packedSize: e.packedSize,
        type: e.type,
        modified: e.modified,
        crc32: e.crc32,
      }));
    } else if (activeSource === 'native') {
      raw = nativeDirItems.map((n) => ({
        id: n.id,
        keyPath: n.path,
        name: n.name,
        isDirectory: n.isDirectory,
        isArchive: n.isArchive,
        size: n.size,
        packedSize: n.packedSize,
        type: n.type,
        modified: n.modified,
        crc32: n.crc32,
      }));
    } else {
      const folderLower = location.folderPath.replace(/\\+$/, '').toLowerCase();
      raw = nodes
        .filter((n) => {
          const p = n.parentPath.replace(/\\+$/, '').toLowerCase();
          return p === folderLower;
        })
        .map((n) => ({
          id: n.id,
          keyPath: n.path,
          name: n.name,
          isDirectory: n.isDirectory,
          isArchive: n.isArchive,
          encrypted: n.encrypted,
          size: n.size,
          packedSize: n.packedSize,
          type: n.type,
          modified: n.modified,
          crc32: n.crc32,
        }));
    }

    const q = quickFilter.trim().toLowerCase();
    const filtered = q
      ? raw.filter((r) => r.name.toLowerCase().includes(q) || r.type.toLowerCase().includes(q))
      : raw;
    return sortRows(filtered, sortColumn, sortDirection);
  }, [activeSource, location, nativeDirItems, nodes, openArchiveInfo, quickFilter, sortColumn, sortDirection]);

  const selectedRows = useMemo(
    () => currentRows.filter((r) => selectedIds.has(r.id)),
    [currentRows, selectedIds]
  );

  const selectedArchivePath = useMemo(() => {
    if (location.archivePath) return location.archivePath;
    const hit = selectedRows.find((r) => r.isArchive);
    return hit?.keyPath;
  }, [location.archivePath, selectedRows]);

  const totals = useMemo(() => {
    const totalSize = currentRows.reduce((acc, r) => acc + (r.isDirectory ? 0 : r.size), 0);
    const totalPacked = currentRows.reduce((acc, r) => acc + (r.isDirectory ? 0 : r.packedSize), 0);
    const selectedBytes = selectedRows.reduce((acc, r) => acc + r.size, 0);
    return { totalSize, totalPacked, selectedBytes };
  }, [currentRows, selectedRows]);

  const showParentRow = Boolean(
    location.archivePath || location.folderPath.replace(/\\+$/, '').length > 2
  );

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
  };

  const handleUp = useCallback(() => {
    if (location.archivePath) {
      if (location.archiveSubPath) {
        const parts = location.archiveSubPath.split('/').filter(Boolean);
        parts.pop();
        navigate({ ...location, archiveSubPath: parts.join('/') });
      } else {
        setOpenArchiveInfo(null);
        navigate({ folderPath: location.folderPath, archivePath: undefined, archiveSubPath: '' });
      }
      return;
    }
    const parent = getParentWindowsPath(location.folderPath);
    if (parent !== location.folderPath) {
      navigate({ folderPath: parent, archivePath: undefined, archiveSubPath: '' });
    }
  }, [location, navigate]);

  const handleBack = () => {
    if (historyIdx <= 0) return;
    const target = history[historyIdx - 1];
    setHistoryIdx(historyIdx - 1);
    setSelectedIds(new Set());
    if (!target.archivePath) setOpenArchiveInfo(null);
  };

  const handleForward = () => {
    if (historyIdx >= history.length - 1) return;
    const target = history[historyIdx + 1];
    setHistoryIdx(historyIdx + 1);
    setSelectedIds(new Set());
    if (target.archivePath) {
      if (target.source === 'native' && window.rjspDesktop?.inspectArchiveNative) {
        window.rjspDesktop
          .inspectArchiveNative(target.archivePath, passwordCache[target.archivePath])
          .then((nativeRes) => {
            const det = detectArchiveFormat(target.archivePath!);
            setOpenArchiveInfo({
              format: {
                ...det,
                spec: getFormatById(nativeRes.formatId || det.spec.id),
                detectedDetail: nativeRes.formatLabel || det.detectedDetail,
              },
              entries: nativeRes.entries,
              comment: nativeRes.comment || '',
              encrypted: Boolean(nativeRes.encrypted),
              filenamesHidden: Boolean(nativeRes.filenamesHidden),
              totalSize: nativeRes.totalSize,
              totalPackedSize: nativeRes.totalPackedSize,
              solid: Boolean(nativeRes.solid),
              methodSummary: nativeRes.methodSummary || det.spec.label,
            });
          })
          .catch(() => {});
        return;
      }
      const node = nodeByPath.get(target.archivePath);
      if (node?.data) {
        inspectArchive(node.name, node.data, passwordCache[node.path])
          .then(setOpenArchiveInfo)
          .catch(() => {});
      }
    } else {
      setOpenArchiveInfo(null);
    }
  };

  // Real file viewer (inside archive or loose VFS file)
  const handleViewRow = useCallback(
    async (row?: BrowserRowItem) => {
      const target = row ?? selectedRows[0];
      if (!target) return;
      if (target.isDirectory) {
        if (location.archivePath) {
          navigate({ ...location, archiveSubPath: target.keyPath });
        } else {
          navigate({ folderPath: target.keyPath, archivePath: undefined, archiveSubPath: '' });
        }
        return;
      }

      try {
        let data: Uint8Array;
        if (location.archivePath) {
          if (activeSource === 'native' && window.rjspDesktop?.extractEntryBytesNative) {
            const rawBuf = await window.rjspDesktop.extractEntryBytesNative(
              location.archivePath,
              target.keyPath,
              passwordCache[location.archivePath]
            );
            data = new Uint8Array(rawBuf);
          } else if (activeArchiveNode?.data) {
            data = await extractArchiveEntry(
              activeArchiveNode.name,
              activeArchiveNode.data,
              target.keyPath,
              passwordCache[activeArchiveNode.path]
            );
          } else {
            return;
          }
        } else if (activeSource === 'native' && window.rjspDesktop?.readFileBytes) {
          const rawBuf = await window.rjspDesktop.readFileBytes(target.keyPath);
          data = new Uint8Array(rawBuf);
        } else {
          const node = nodeByPath.get(target.keyPath);
          if (!node?.data) return;
          data = node.data;
        }

        const crc32 = crc32Hex(data);
        const sha256 = await sha256Hex(data);

        if (isImagePreviewable(target.name)) {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          const ext = target.name.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png';
          const url = URL.createObjectURL(new Blob([copy.buffer], { type: ext }));
          setModal({
            type: 'viewer',
            filename: target.name,
            imageUrl: url,
            sizeBytes: data.length,
            crc32,
            sha256,
            rawData: data,
          });
        } else if (isTextPreviewable(target.name)) {
          setModal({
            type: 'viewer',
            filename: target.name,
            contentText: textDecoder.decode(data),
            sizeBytes: data.length,
            crc32,
            sha256,
            rawData: data,
          });
        } else {
          setModal({
            type: 'viewer',
            filename: target.name,
            sizeBytes: data.length,
            crc32,
            sha256,
            rawData: data,
          });
        }
      } catch (err) {
        if (err instanceof ArchivePasswordError && location.archivePath) {
          setModal({
            type: 'password',
            targetArchivePath: location.archivePath,
            errorMessage: err.message,
            retryAction: 'open',
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Cannot Preview File',
            message: err instanceof Error ? err.message : 'Unable to read file contents.',
          });
        }
      }
    },
    [activeArchiveNode, activeSource, location, navigate, nodeByPath, passwordCache, selectedRows]
  );

  const handleOpenRow = useCallback(
    (row: BrowserRowItem) => {
      if (row.isDirectory) {
        if (location.archivePath) {
          navigate({ ...location, archiveSubPath: row.keyPath });
        } else {
          navigate({ folderPath: row.keyPath, archivePath: undefined, archiveSubPath: '' });
        }
        return;
      }
      if (!location.archivePath && row.isArchive) {
        openArchive(row.keyPath);
        return;
      }
      handleViewRow(row);
    },
    [handleViewRow, location, navigate, openArchive]
  );

  // Import real local files via picker or drag & drop
  const importFileList = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      // If inside a writable archive, add dropped files straight into it
      if (location.archivePath && activeArchiveNode?.data && canWriteCurrentArchive) {
        const added: ArchiveInputFile[] = [];
        for (const f of list) {
          const buf = new Uint8Array(await f.arrayBuffer());
          const entryPath = location.archiveSubPath
            ? `${location.archiveSubPath}/${f.name}`
            : f.name;
          added.push({ path: entryPath, data: buf, modified: f.lastModified });
        }
        try {
          const rebuilt = await rebuildZipArchive(activeArchiveNode.name, activeArchiveNode.data, {
            existingPassword: passwordCache[activeArchiveNode.path],
            addFiles: added,
          });
          upsertNode({
            ...activeArchiveNode,
            data: rebuilt,
            size: rebuilt.length,
            packedSize: rebuilt.length,
            crc32: crc32Hex(rebuilt),
            modified: Date.now(),
          });
          await reloadOpenArchive(activeArchiveNode.path, rebuilt);
          flashNotice(`Added ${added.length} file${added.length === 1 ? '' : 's'} to ${activeArchiveNode.name}`);
        } catch (err) {
          setModal({
            type: 'notice',
            title: 'Failed to Add Files',
            message: err instanceof Error ? err.message : 'Unable to update archive.',
          });
        }
        return;
      }

      // If browsing a native Windows directory, write imported files straight to disk
      if (activeSource === 'native' && !location.archivePath && window.rjspDesktop?.writeFileBytes) {
        let openedSingleArchive: string | null = null;
        try {
          for (const f of list) {
            const buf = new Uint8Array(await f.arrayBuffer());
            const targetPath = joinWindowsPath(location.folderPath, f.name);
            await window.rjspDesktop.writeFileBytes(targetPath, buf);
            if (list.length === 1 && isArchiveFilename(f.name)) openedSingleArchive = targetPath;
          }
          await refreshNativeDir(location.folderPath);
          flashNotice(`Copied ${list.length} item${list.length === 1 ? '' : 's'} to ${location.folderPath}`);
          if (openedSingleArchive) {
            setTimeout(() => openArchive(openedSingleArchive!, undefined, 'native'), 60);
          }
        } catch (err) {
          setModal({
            type: 'notice',
            title: 'Import Failed',
            message: err instanceof Error ? err.message : 'Unable to write file to Windows directory.',
          });
        }
        return;
      }

      // Otherwise import into current virtual Windows folder
      let openedSingleArchive: string | null = null;
      for (const f of list) {
        const buf = new Uint8Array(await f.arrayBuffer());
        const isArc = isArchiveFilename(f.name);
        const det = isArc ? detectArchiveFormat(f.name, buf) : undefined;
        const targetPath = joinWindowsPath(location.folderPath, f.name);
        upsertNode({
          id: `vfs:${targetPath}`,
          name: f.name,
          path: targetPath,
          parentPath: location.folderPath,
          isDirectory: false,
          size: buf.length,
          packedSize: buf.length,
          type: getFileTypeLabel(f.name, false),
          modified: f.lastModified || Date.now(),
          crc32: crc32Hex(buf),
          isArchive: isArc,
          archiveFormat: det?.spec.id,
          data: buf,
        });
        if (list.length === 1 && isArc) openedSingleArchive = targetPath;
      }
      flashNotice(`Imported ${list.length} item${list.length === 1 ? '' : 's'}`);
      if (openedSingleArchive) {
        setTimeout(() => openArchive(openedSingleArchive!), 60);
      }
    },
    [
      activeArchiveNode,
      activeSource,
      canWriteCurrentArchive,
      flashNotice,
      location,
      openArchive,
      passwordCache,
      refreshNativeDir,
      reloadOpenArchive,
      upsertNode,
    ]
  );

  // Collect source files recursively for Add/Create Archive
  const collectSelectedSourceFiles = useCallback((): ArchiveInputFile[] => {
    const out: ArchiveInputFile[] = [];
    const basePrefix = location.folderPath.replace(/\\+$/, '') + '\\';
    const queue = selectedRows.length > 0 ? selectedRows : currentRows.filter((r) => !r.isArchive);

    const addFolderRecursive = (folderPath: string, relBase: string) => {
      const children = nodes.filter(
        (n) => n.parentPath.replace(/\\+$/, '').toLowerCase() === folderPath.replace(/\\+$/, '').toLowerCase()
      );
      for (const ch of children) {
        const rel = relBase ? `${relBase}/${ch.name}` : ch.name;
        if (ch.isDirectory) {
          out.push({ path: rel, data: new Uint8Array(0), isDirectory: true, modified: ch.modified });
          addFolderRecursive(ch.path, rel);
        } else if (ch.data) {
          out.push({ path: rel, data: ch.data, isDirectory: false, modified: ch.modified });
        }
      }
    };

    for (const r of queue) {
      const node = nodeByPath.get(r.keyPath);
      if (!node) continue;
      if (node.isDirectory) {
        out.push({ path: node.name, data: new Uint8Array(0), isDirectory: true, modified: node.modified });
        addFolderRecursive(node.path, node.name);
      } else if (node.data) {
        const rel = node.path.startsWith(basePrefix) ? node.path.slice(basePrefix.length) : node.name;
        out.push({ path: rel, data: node.data, isDirectory: false, modified: node.modified });
      }
    }

    if (out.length === 0) {
      out.push({
        path: 'README.txt',
        data: textEncoder.encode('Created with RJSP Archive Manager.\nMade by RJSP (Rodney Jan S. Parian).\n'),
        modified: Date.now(),
      });
    }
    return out;
  }, [currentRows, location.folderPath, nodeByPath, nodes, selectedRows]);

  // Create archive handler (shared JS engine + native 7z/zstd/xz codecs)
  const ensureTargetFilename = (rawName: string, format: AnyTargetFormat): string => {
    const cleaned = (rawName.trim() || 'Archive').replace(/[<>:"/\\|?*]/g, '_');
    const ext = format === 'tgz' ? 'tar.gz' : format === 'tzst' ? 'tar.zst' : format === 'txz' ? 'tar.xz' : format;
    const knownSuffix = /\.(zip|tar\.gz|tgz|tar|gz|7z|tar\.zst|tzst|tar\.xz|txz|zst|xz|bz2|lz4|br)$/i;
    return knownSuffix.test(cleaned)
      ? cleaned.replace(knownSuffix, `.${ext}`)
      : `${cleaned}.${ext}`;
  };

  const handleCreateArchive = async (opts: CreateArchiveOptions) => {
    setModal({ type: 'none' });

    if (activeSource === 'native' && window.rjspDesktop?.createArchiveNative) {
      const queue = selectedRows.length > 0 ? selectedRows : currentRows.filter((r) => !r.isArchive);
      const sourcePaths = queue.map((r) => r.keyPath);
      if (sourcePaths.length === 0) {
        setModal({
          type: 'notice',
          title: 'Select Files to Archive',
          message: 'Select at least one file or folder in the current Windows directory first.',
        });
        return;
      }
      const targetFilename = ensureTargetFilename(opts.name, opts.format);
      const destArchivePath = joinWindowsPath(location.folderPath, targetFilename);
      try {
        const res = await window.rjspDesktop.createArchiveNative({
          sourcePaths,
          destArchivePath,
          format: opts.format,
          compressionLevel: opts.compressionLevel,
          password: opts.password,
          encryptionType: opts.encryptionType,
          solid: opts.solid,
          splitSizeBytes: opts.splitSizeBytes,
        });
        await refreshNativeDir(location.folderPath);
        if (opts.password) {
          setPasswordCache((prev) => ({ ...prev, [destArchivePath]: opts.password! }));
        }
        flashNotice(`Created ${targetFilename} via ${res.engine}`);
      } catch (err) {
        setModal({
          type: 'notice',
          title: 'Archive Creation Failed',
          message: err instanceof Error ? err.message : 'Unable to create native archive.',
        });
      }
      return;
    }

    const files = collectSelectedSourceFiles();
    try {
      const isSharedWebFormat =
        opts.format === 'zip' || opts.format === 'tar' || opts.format === 'tgz' || opts.format === 'gz';

      let built: { filename: string; format: AnyTargetFormat; data: Uint8Array };

      if (!isSharedWebFormat && window.rjspDesktop?.convertBufferNative) {
        const tempZip = await createArchive(files, {
          ...opts,
          format: 'zip',
          method: 'Deflate',
          password: undefined,
        });
        const converted = await window.rjspDesktop.convertBufferNative({
          sourceFilename: tempZip.filename,
          sourceBytes: tempZip.data,
          targetFormat: opts.format,
          compressionLevel: opts.compressionLevel,
          password: opts.password,
        });
        built = {
          filename: ensureTargetFilename(opts.name, opts.format),
          format: opts.format,
          data: new Uint8Array(converted.data),
        };
      } else {
        built = await createArchive(files, opts);
      }

      if (opts.splitSizeBytes && opts.splitSizeBytes > 0 && built.data.length > opts.splitSizeBytes) {
        const parts = splitIntoVolumes(built.filename, built.data, opts.splitSizeBytes);
        for (const p of parts) {
          const full = joinWindowsPath(location.folderPath, p.name);
          upsertNode({
            id: `vfs:${full}`,
            name: p.name,
            path: full,
            parentPath: location.folderPath,
            isDirectory: false,
            size: p.data.length,
            packedSize: p.data.length,
            type: `Volume Part ${p.index}/${p.total}`,
            modified: Date.now(),
            crc32: crc32Hex(p.data),
            isArchive: false,
            isVolumePart: true,
            volumeGroup: built.filename,
            volumeIndex: p.index,
            volumeTotal: p.total,
            data: p.data,
          });
        }
        flashNotice(`Created ${parts.length} volume parts for ${built.filename}`);
        return;
      }

      const fullPath = joinWindowsPath(location.folderPath, built.filename);
      upsertNode({
        id: `vfs:${fullPath}`,
        name: built.filename,
        path: fullPath,
        parentPath: location.folderPath,
        isDirectory: false,
        size: built.data.length,
        packedSize: built.data.length,
        type: getFileTypeLabel(built.filename, false),
        modified: Date.now(),
        crc32: crc32Hex(built.data),
        isArchive: true,
        archiveFormat: built.format,
        encrypted: Boolean(opts.password),
        comment: opts.comment,
        data: built.data,
      });
      if (opts.password) {
        setPasswordCache((prev) => ({ ...prev, [fullPath]: opts.password! }));
      }
      flashNotice(`Created archive ${built.filename} (${built.data.length.toLocaleString()} bytes)`);
    } catch (err) {
      setModal({
        type: 'notice',
        title: err instanceof UnsupportedCodecError ? `${err.formatLabel} — Desktop Codec Required` : 'Archive Creation Failed',
        message: err instanceof Error ? err.message : 'Unable to create archive.',
      });
    }
  };

  // Extract archive with real progress bar, pause/cancel, overwrite policy, & folder preservation
  const handleExtractArchive = async (targetArchivePath: string, opts: ExtractOptions) => {
    setModal({ type: 'none' });
    const pw = opts.password ?? passwordCache[targetArchivePath];
    const selectedPaths =
      opts.selectedOnly && location.archivePath === targetArchivePath && selectedRows.length > 0
        ? new Set(selectedRows.map((r) => r.keyPath))
        : undefined;

    if (activeSource === 'native' && window.rjspDesktop?.extractArchiveNative) {
      const archiveName = targetArchivePath.split('\\').pop() ?? targetArchivePath;
      setProgress({
        operation: `Extracting ${archiveName}`,
        currentFile: archiveName,
        processedFiles: 0,
        totalFiles: selectedPaths?.size ?? 1,
        processedBytes: 0,
        totalBytes: 1,
        percent: 35,
        speedBytesPerSec: 0,
        elapsedMs: 1,
        etaMs: 0,
        paused: false,
        statusText: `Unpacking with bundled Windows engine to ${opts.destinationPath}`,
      });
      try {
        const res = await window.rjspDesktop.extractArchiveNative({
          archivePath: targetArchivePath,
          destDir: opts.destinationPath,
          preserveFolders: opts.preserveFolders,
          overwrite: opts.overwrite,
          selectedPaths: selectedPaths ? [...selectedPaths] : undefined,
          password: pw,
        });
        setProgress(null);
        if (opts.password) {
          setPasswordCache((prev) => ({ ...prev, [targetArchivePath]: opts.password! }));
        }
        if (opts.destinationPath.replace(/\\+$/, '').toLowerCase() === location.folderPath.replace(/\\+$/, '').toLowerCase()) {
          await refreshNativeDir(location.folderPath);
        }
        flashNotice(`Extracted to ${res.destDir} via ${res.engine}`);
      } catch (err) {
        setProgress(null);
        const msg = err instanceof Error ? err.message : 'Unable to extract archive.';
        if (/password/i.test(msg)) {
          setModal({
            type: 'password',
            targetArchivePath,
            errorMessage: msg,
            retryAction: 'extract',
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Extraction Failed',
            message: msg,
          });
        }
      }
      return;
    }

    const arcNode = nodeByPath.get(targetArchivePath);
    if (!arcNode?.data) return;

    cancelOpRef.current = false;
    pauseOpRef.current = false;
    const startMs = performance.now();

    try {
      let files: ArchiveInputFile[];
      try {
        files = await extractAllEntries(arcNode.name, arcNode.data, pw, selectedPaths);
      } catch (err) {
        if (err instanceof UnsupportedCodecError && window.rjspDesktop?.extractBufferNative) {
          const nativeFiles = await window.rjspDesktop.extractBufferNative(
            arcNode.name,
            arcNode.data,
            {
              selectedPaths: selectedPaths ? [...selectedPaths] : undefined,
              password: pw,
            }
          );
          files = nativeFiles.map((nf) => ({
            path: nf.path,
            data: new Uint8Array(nf.data),
            isDirectory: nf.isDirectory,
            modified: nf.modified,
          }));
        } else {
          throw err;
        }
      }

      if (opts.password) {
        setPasswordCache((prev) => ({ ...prev, [targetArchivePath]: opts.password! }));
      }

      const destRoot = opts.destinationPath.replace(/\\+$/, '');
      ensureFolderPath(destRoot);

      const totalBytes = files.reduce((s, f) => s + f.data.length, 0) || 1;
      let processedBytes = 0;

      for (let i = 0; i < files.length; i++) {
        while (pauseOpRef.current && !cancelOpRef.current) {
          setProgress((p) => (p ? { ...p, paused: true, statusText: 'Paused' } : null));
          await new Promise((r) => setTimeout(r, 120));
        }
        if (cancelOpRef.current) {
          setProgress(null);
          flashNotice('Extraction cancelled');
          return;
        }

        const f = files[i];
        const elapsedMs = Math.max(1, performance.now() - startMs);
        const speed = (processedBytes / elapsedMs) * 1000;
        const pct = Math.min(100, ((i + 1) / Math.max(1, files.length)) * 100);
        const eta = speed > 0 ? ((totalBytes - processedBytes) / speed) * 1000 : 0;

        setProgress({
          operation: `Extracting ${arcNode.name}`,
          currentFile: f.path,
          processedFiles: i + 1,
          totalFiles: files.length,
          processedBytes,
          totalBytes,
          percent: pct,
          speedBytesPerSec: speed,
          elapsedMs,
          etaMs: eta,
          paused: false,
          statusText: `Unpacking to ${destRoot}`,
        });

        const relWindows = opts.preserveFolders
          ? f.path.replace(/\//g, '\\')
          : f.path.split('/').pop() ?? f.path;
        const targetFull = joinWindowsPath(destRoot, relWindows);
        const parentDir = getParentWindowsPath(targetFull);
        ensureFolderPath(parentDir);

        if (f.isDirectory) {
          ensureFolderPath(targetFull);
        } else {
          let finalName = targetFull.split('\\').pop() ?? f.path;
          let finalPath = targetFull;
          const exists = nodes.some((n) => n.path.toLowerCase() === targetFull.toLowerCase());

          if (exists && opts.overwrite === 'skip') {
            processedBytes += f.data.length;
            continue;
          }
          if (exists && opts.overwrite === 'rename') {
            const dot = finalName.lastIndexOf('.');
            finalName =
              dot > 0
                ? `${finalName.slice(0, dot)}_copy${finalName.slice(dot)}`
                : `${finalName}_copy`;
            finalPath = joinWindowsPath(parentDir, finalName);
          }

          upsertNode({
            id: `vfs:${finalPath}`,
            name: finalName,
            path: finalPath,
            parentPath: parentDir,
            isDirectory: false,
            size: f.data.length,
            packedSize: f.data.length,
            type: getFileTypeLabel(finalName, false),
            modified: f.modified ?? Date.now(),
            crc32: crc32Hex(f.data),
            isArchive: false,
            data: f.data,
          });
        }
        processedBytes += f.data.length;
        await new Promise((r) => setTimeout(r, 45));
      }

      setProgress(null);

      if (opts.downloadToDisk && files.length > 0) {
        const onlyFile = files.filter((x) => !x.isDirectory);
        if (onlyFile.length === 1) {
          triggerBrowserDownload(onlyFile[0].path.split('/').pop() ?? 'file', onlyFile[0].data);
        } else {
          const bundle = await createArchive(onlyFile, {
            name: `${arcNode.name.replace(/\.[^.]+$/, '')}_extracted.zip`,
            format: 'zip',
            compressionLevel: 5,
            method: 'Deflate',
            preservePaths: opts.preserveFolders,
            preserveTimestamps: true,
          });
          triggerBrowserDownload(bundle.filename, bundle.data);
        }
      }

      flashNotice(`Extracted ${files.filter((f) => !f.isDirectory).length} files to ${destRoot}`);
    } catch (err) {
      setProgress(null);
      if (err instanceof ArchivePasswordError) {
        setModal({
          type: 'password',
          targetArchivePath,
          errorMessage: err.message,
          retryAction: 'extract',
        });
      } else if (err instanceof UnsupportedCodecError) {
        setModal({
          type: 'notice',
          title: `${err.formatLabel} — Desktop Codec Required`,
          message: err.reason,
        });
      } else {
        setModal({
          type: 'notice',
          title: 'Extraction Failed',
          message: err instanceof Error ? err.message : 'Unable to extract archive.',
        });
      }
    }
  };

  // Integrity test handler
  const handleTestArchive = async (targetArchivePath?: string, pwOverride?: string) => {
    const path = targetArchivePath ?? selectedArchivePath;
    if (!path) return;

    if (activeSource === 'native' && window.rjspDesktop?.testArchiveNative) {
      try {
        const res = await window.rjspDesktop.testArchiveNative(path, pwOverride ?? passwordCache[path]);
        setModal({ type: 'test', result: res });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Integrity test encountered an error.';
        if (/password/i.test(msg)) {
          setModal({
            type: 'password',
            targetArchivePath: path,
            errorMessage: msg,
            retryAction: 'test',
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Test Failed',
            message: msg,
          });
        }
      }
      return;
    }

    const node = nodeByPath.get(path);
    if (!node?.data) return;

    try {
      const res = await testArchiveIntegrity(node.name, node.data, pwOverride ?? passwordCache[path]);
      setModal({ type: 'test', result: res });
    } catch (err) {
      if (err instanceof ArchivePasswordError) {
        setModal({
          type: 'password',
          targetArchivePath: path,
          errorMessage: err.message,
          retryAction: 'test',
        });
      } else if (err instanceof UnsupportedCodecError) {
        setModal({
          type: 'notice',
          title: `${err.formatLabel} Test`,
          message: err.reason,
        });
      } else {
        setModal({
          type: 'notice',
          title: 'Test Failed',
          message: err instanceof Error ? err.message : 'Integrity test encountered an error.',
        });
      }
    }
  };

  // Info & Checksums handler
  const handleShowInfo = async (targetPath?: string) => {
    const path = targetPath ?? selectedArchivePath ?? selectedRows[0]?.keyPath;
    if (activeSource === 'native' && path) {
      const nativeRow = currentRows.find((r) => r.keyPath === path);
      if (nativeRow?.isDirectory && !location.archivePath) {
        setModal({
          type: 'notice',
          title: nativeRow.name,
          message: `Windows folder located at ${nativeRow.keyPath}`,
        });
        return;
      }
      if (window.rjspDesktop?.readFileBytes && !location.archivePath) {
        try {
          const rawBuf = await window.rjspDesktop.readFileBytes(path);
          const data = new Uint8Array(rawBuf);
          const name = path.split('\\').pop() ?? path;
          const sums = await computeBufferChecksums(data);
          const det = detectArchiveFormat(name, data);
          let totalFiles = 1;
          let totalFolders = 0;
          let uncompressedSize = data.length;
          let packedSize = data.length;
          let methodSummary = 'Windows disk file';
          let encrypted = false;
          let solid = false;
          let comment = '';

          if (isArchiveFilename(name) && window.rjspDesktop.inspectArchiveNative) {
            try {
              const info = await window.rjspDesktop.inspectArchiveNative(path, passwordCache[path]);
              totalFiles = info.entries.filter((e) => !e.isDirectory).length;
              totalFolders = info.entries.filter((e) => e.isDirectory).length;
              uncompressedSize = info.totalSize;
              packedSize = info.totalPackedSize;
              methodSummary = info.methodSummary;
              encrypted = info.encrypted;
              solid = info.solid;
              comment = info.comment;
            } catch {
              methodSummary = det.spec.label;
            }
          }

          setModal({
            type: 'info',
            info: {
              name,
              path,
              formatLabel: isArchiveFilename(name) ? det.spec.label : getFileTypeLabel(name, false),
              signatureDetail: det.detectedDetail,
              codecNote: isArchiveFilename(name) ? det.spec.codecNote : 'Native file stored on Windows disk.',
              totalFiles,
              totalFolders,
              uncompressedSize,
              packedSize,
              methodSummary,
              encrypted,
              solid,
              comment,
              crc32: sums.crc32,
              crc64: sums.crc64,
              sha256: sums.sha256,
            },
          });
          return;
        } catch (err) {
          setModal({
            type: 'notice',
            title: 'Properties Unavailable',
            message: err instanceof Error ? err.message : 'Unable to read file properties.',
          });
          return;
        }
      }
    }

    const node = path ? nodeByPath.get(path) : activeArchiveNode;
    if (!node) {
      setModal({ type: 'about' });
      return;
    }

    if (node.isDirectory || !node.data) {
      setModal({
        type: 'notice',
        title: node.name,
        message: `Folder located at ${node.path}`,
      });
      return;
    }

    const sums = await computeBufferChecksums(node.data);
    const det = detectArchiveFormat(node.name, node.data);
    let totalFiles = 1;
    let totalFolders = 0;
    let uncompressedSize = node.data.length;
    let packedSize = node.data.length;
    let methodSummary = 'Uncompressed file';
    let encrypted = Boolean(node.encrypted);
    let solid = false;
    let comment = node.comment ?? '';

    if (node.isArchive) {
      try {
        const info = await inspectArchive(node.name, node.data, passwordCache[node.path]);
        totalFiles = info.entries.filter((e) => !e.isDirectory).length;
        totalFolders = info.entries.filter((e) => e.isDirectory).length;
        uncompressedSize = info.totalSize;
        packedSize = info.totalPackedSize;
        methodSummary = info.methodSummary;
        encrypted = info.encrypted;
        solid = info.solid;
        comment = info.comment;
      } catch {
        methodSummary = det.spec.engineMode === 'desktop-codec' ? 'Desktop codec format' : 'Encrypted / Unknown';
      }
    }

    setModal({
      type: 'info',
      info: {
        name: node.name,
        path: node.path,
        formatLabel: node.isArchive ? det.spec.label : node.type,
        signatureDetail: det.detectedDetail,
        codecNote: node.isArchive ? det.spec.codecNote : 'Regular file stored in workspace.',
        totalFiles,
        totalFolders,
        uncompressedSize,
        packedSize,
        methodSummary,
        encrypted,
        solid,
        comment,
        crc32: sums.crc32,
        crc64: sums.crc64,
        sha256: sums.sha256,
      },
    });
  };

  // Repair handler
  const handleRepair = async () => {
    const path = selectedArchivePath;
    if (!path) return;
    const node = nodeByPath.get(path);
    if (!node?.data) return;

    try {
      const res = await repairArchive(node.name, node.data, passwordCache[path]);
      const repairedName = `rebuilt_${node.name}`;
      const repairedPath = joinWindowsPath(node.parentPath, repairedName);
      upsertNode({
        id: `vfs:${repairedPath}`,
        name: repairedName,
        path: repairedPath,
        parentPath: node.parentPath,
        isDirectory: false,
        size: res.repairedBytes.length,
        packedSize: res.repairedBytes.length,
        type: getFileTypeLabel(repairedName, false),
        modified: Date.now(),
        crc32: crc32Hex(res.repairedBytes),
        isArchive: true,
        archiveFormat: 'zip',
        data: res.repairedBytes,
      });
      setModal({
        type: 'repair',
        archiveName: node.name,
        report: res.report,
        recoveredCount: res.recoveredCount,
        repairedName,
      });
    } catch (err) {
      setModal({
        type: 'notice',
        title: 'Repair Unavailable',
        message: err instanceof Error ? err.message : 'Unable to repair this archive.',
      });
    }
  };

  // Delete selected items (native Recycle Bin, Sample VFS files/folders, or entries inside an archive)
  const handleDelete = async () => {
    if (selectedRows.length === 0) return;

    if (location.archivePath && activeArchiveNode?.data) {
      if (!canWriteCurrentArchive) return;
      try {
        const removeSet = new Set(selectedRows.map((r) => r.keyPath));
        const rebuilt = await rebuildZipArchive(activeArchiveNode.name, activeArchiveNode.data, {
          existingPassword: passwordCache[activeArchiveNode.path],
          removePaths: removeSet,
        });
        upsertNode({
          ...activeArchiveNode,
          data: rebuilt,
          size: rebuilt.length,
          packedSize: rebuilt.length,
          crc32: crc32Hex(rebuilt),
          modified: Date.now(),
        });
        await reloadOpenArchive(activeArchiveNode.path, rebuilt);
        setSelectedIds(new Set());
        flashNotice(`Deleted ${removeSet.size} entr${removeSet.size === 1 ? 'y' : 'ies'} from ${activeArchiveNode.name}`);
      } catch (err) {
        if (err instanceof ArchivePasswordError) {
          setModal({
            type: 'password',
            targetArchivePath: activeArchiveNode.path,
            errorMessage: err.message,
            retryAction: 'open',
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Delete Failed',
            message: err instanceof Error ? err.message : 'Could not delete entries.',
          });
        }
      }
      return;
    }

    if (activeSource === 'native' && !location.archivePath && window.rjspDesktop?.deletePaths) {
      try {
        await window.rjspDesktop.deletePaths(selectedRows.map((r) => r.keyPath));
        await refreshNativeDir(location.folderPath);
        setSelectedIds(new Set());
        flashNotice(`Moved ${selectedRows.length} item${selectedRows.length === 1 ? '' : 's'} to Recycle Bin`);
      } catch (err) {
        setModal({
          type: 'notice',
          title: 'Delete Failed',
          message: err instanceof Error ? err.message : 'Unable to move item(s) to Recycle Bin.',
        });
      }
      return;
    }

    const paths = new Set(selectedRows.map((r) => r.keyPath.toLowerCase()));
    setNodes((prev) =>
      prev.filter((n) => {
        const lp = n.path.toLowerCase();
        return ![...paths].some((p) => lp === p || lp.startsWith(`${p}\\`));
      })
    );
    setSelectedIds(new Set());
    flashNotice(`Deleted ${selectedRows.length} item${selectedRows.length === 1 ? '' : 's'}`);
  };

  // Open Comment editor
  const handleOpenComment = async (pwOverride?: string) => {
    const path = selectedArchivePath;
    if (!path) return;
    const node = nodeByPath.get(path);
    if (!node?.data) return;

    const det = detectArchiveFormat(node.name, node.data);
    const canEdit = ['zip', 'zipx', 'jar', 'apk', 'epub', 'war', 'ear'].includes(det.spec.id);
    try {
      const info = await inspectArchive(node.name, node.data, pwOverride ?? passwordCache[path]);
      setModal({
        type: 'comment',
        targetArchivePath: path,
        initialComment: info.comment,
        canEdit,
      });
    } catch {
      setModal({
        type: 'comment',
        targetArchivePath: path,
        initialComment: node.comment ?? '',
        canEdit: false,
      });
    }
  };

  // Open Protect / Encryption dialog
  const handleOpenProtect = () => {
    const path = selectedArchivePath;
    if (!path) return;
    const node = nodeByPath.get(path);
    if (!node?.data) return;
    const det = detectArchiveFormat(node.name, node.data);
    if (!['zip', 'zipx'].includes(det.spec.id)) {
      setModal({
        type: 'notice',
        title: 'Encryption Not Available',
        message: `${det.spec.label} does not support modifying encryption in the shared engine. Convert to ZIP to apply AES-256 encryption.`,
      });
      return;
    }
    setModal({ type: 'protect', targetArchivePath: path, encrypted: Boolean(node.encrypted) });
  };

  // Search across VFS & inside readable archives
  const handleFind = async (filter: SearchFilter) => {
    const q = filter.query.toLowerCase();
    const ext = filter.extension.toLowerCase();
    const minDate = filter.modifiedAfter ? new Date(filter.modifiedAfter).getTime() : null;
    const baseLower = location.folderPath.replace(/\\+$/, '').toLowerCase();
    const matches: SearchResultItem[] = [];

    for (const n of nodes) {
      if (n.isDirectory && !q) continue;
      if (!filter.includeNestedFolders && n.parentPath.replace(/\\+$/, '').toLowerCase() !== baseLower) {
        continue;
      }
      const nameHit = !q || n.name.toLowerCase().includes(q);
      const extHit = !ext || n.name.toLowerCase().endsWith(`.${ext}`);
      const sizeHit = filter.minSizeBytes === null || n.size >= filter.minSizeBytes;
      const dateHit = minDate === null || n.modified >= minDate;
      if (nameHit && extHit && sizeHit && dateHit) {
        matches.push({
          id: n.id,
          name: n.name,
          locationLabel: n.parentPath,
          folderPath: n.parentPath,
          archivePath: n.isArchive ? n.path : undefined,
          isDirectory: n.isDirectory,
          size: n.size,
          packedSize: n.packedSize,
          type: n.type,
          modified: n.modified,
          crc32: n.crc32,
        });
      }

      if (filter.searchInsideArchives && n.isArchive && n.data) {
        try {
          const info = await inspectArchive(n.name, n.data, passwordCache[n.path]);
          for (const e of info.entries) {
            if (e.isDirectory) continue;
            if (
              (!q || e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q)) &&
              (!ext || e.name.toLowerCase().endsWith(`.${ext}`)) &&
              (filter.minSizeBytes === null || e.size >= filter.minSizeBytes) &&
              (minDate === null || e.modified >= minDate)
            ) {
              matches.push({
                id: `${n.id}::${e.path}`,
                name: e.name,
                locationLabel: `${n.name}\\${e.path}`,
                folderPath: n.parentPath,
                archivePath: n.path,
                entryPath: e.path,
                isDirectory: false,
                size: e.size,
                packedSize: e.packedSize,
                type: e.type,
                modified: e.modified,
                crc32: e.crc32,
              });
            }
          }
        } catch {
          // Skip encrypted or desktop-codec archives silently during broad search
        }
      }
    }
    setFindResults(matches);
  };

  // Merge selected .part volumes
  const handleMergeVolumes = () => {
    const partNodes = selectedRows
      .map((r) => nodeByPath.get(r.keyPath))
      .filter((n): n is VfsNode => Boolean(n && n.data && /\.part\d+$/i.test(n.name)));

    if (partNodes.length < 2) {
      setModal({
        type: 'notice',
        title: 'Select Volume Parts',
        message: 'Select two or more .part1 / .part2 files to merge back into a single archive.',
      });
      return;
    }

    const merged = mergeVolumes(partNodes.map((p) => ({ name: p.name, data: p.data! })));
    const full = joinWindowsPath(location.folderPath, merged.filename);
    upsertNode({
      id: `vfs:${full}`,
      name: merged.filename,
      path: full,
      parentPath: location.folderPath,
      isDirectory: false,
      size: merged.data.length,
      packedSize: merged.data.length,
      type: getFileTypeLabel(merged.filename, false),
      modified: Date.now(),
      crc32: crc32Hex(merged.data),
      isArchive: isArchiveFilename(merged.filename),
      archiveFormat: detectArchiveFormat(merged.filename, merged.data).spec.id,
      data: merged.data,
    });
    flashNotice(`Merged ${partNodes.length} volumes into ${merged.filename}`);
  };

  // Download selected archive or file directly to user's Windows/browser downloads
  const handleDownloadSelected = async (row?: BrowserRowItem) => {
    const target = row ?? selectedRows[0];
    if (!target || target.isDirectory) return;
    if (location.archivePath) {
      try {
        let bytes: Uint8Array | undefined;
        if (activeSource === 'native' && window.rjspDesktop?.extractEntryBytesNative) {
          const raw = await window.rjspDesktop.extractEntryBytesNative(
            location.archivePath,
            target.keyPath,
            passwordCache[location.archivePath]
          );
          bytes = new Uint8Array(raw);
        } else if (activeArchiveNode?.data) {
          bytes = await extractArchiveEntry(
            activeArchiveNode.name,
            activeArchiveNode.data,
            target.keyPath,
            passwordCache[activeArchiveNode.path]
          );
        }
        if (bytes) {
          triggerBrowserDownload(target.name, bytes);
          flashNotice(`Downloaded ${target.name}`);
        }
      } catch (err) {
        if (err instanceof ArchivePasswordError) {
          setModal({
            type: 'password',
            targetArchivePath: location.archivePath,
            errorMessage: err.message,
            retryAction: 'open',
          });
        }
      }
      return;
    }
    if (activeSource === 'native' && window.rjspDesktop?.readFileBytes) {
      try {
        const raw = await window.rjspDesktop.readFileBytes(target.keyPath);
        triggerBrowserDownload(target.name, new Uint8Array(raw));
        flashNotice(`Downloaded ${target.name}`);
      } catch {
        flashNotice(`Unable to read ${target.name}`);
      }
      return;
    }
    const node = nodeByPath.get(target.keyPath);
    if (node?.data) {
      triggerBrowserDownload(node.name, node.data);
      flashNotice(`Downloaded ${node.name}`);
    }
  };

  // Add current location to Favorites
  const handleAddFavorite = () => {
    const path = location.archivePath ?? location.folderPath;
    if (favorites.some((f) => f.path.toLowerCase() === path.toLowerCase() && (f.source ?? 'sample') === activeSource)) {
      flashNotice('Already in Favorites');
      return;
    }
    const label = path.split('\\').filter(Boolean).pop() ?? path;
    const next: FavoriteItem[] = [
      ...favorites,
      { id: `fav-${Date.now()}`, label, path, kind: location.archivePath ? 'archive' : 'folder', source: activeSource },
    ];
    setFavorites(next);
    saveFavorites(next);
    flashNotice(`Added "${label}" to Favorites`);
  };

  const performRename = useCallback(
    async (targetKey: string, currentName: string, rawNextName: string, insideArchive: boolean): Promise<boolean> => {
      const nextName = rawNextName.trim();
      if (!nextName || nextName === currentName) return true;
      if (/[<>:"/\\|?*]/.test(nextName)) {
        flashNotice('File names cannot contain < > : " / \\ | ? *');
        return false;
      }

      if (insideArchive && activeArchiveNode?.data) {
        try {
          const parts = targetKey.split('/');
          parts[parts.length - 1] = nextName;
          const nextKey = parts.join('/');
          const rebuilt = await rebuildZipArchive(activeArchiveNode.name, activeArchiveNode.data, {
            existingPassword: passwordCache[activeArchiveNode.path],
            renameMap: new Map([[targetKey, nextKey]]),
          });
          upsertNode({
            ...activeArchiveNode,
            data: rebuilt,
            size: rebuilt.length,
            packedSize: rebuilt.length,
            crc32: crc32Hex(rebuilt),
            modified: Date.now(),
          });
          await reloadOpenArchive(activeArchiveNode.path, rebuilt);
          flashNotice(`Renamed to ${nextName}`);
          return true;
        } catch (err) {
          setModal({
            type: 'notice',
            title: 'Rename Failed',
            message: err instanceof Error ? err.message : 'Unable to rename entry.',
          });
          return false;
        }
      }

      if (activeSource === 'native' && !location.archivePath && window.rjspDesktop?.renamePath) {
        try {
          await window.rjspDesktop.renamePath(targetKey, nextName);
          await refreshNativeDir(location.folderPath);
          flashNotice(`Renamed to ${nextName}`);
          return true;
        } catch (err) {
          setModal({
            type: 'notice',
            title: 'Rename Failed',
            message: err instanceof Error ? err.message : 'Unable to rename item on Windows disk.',
          });
          return false;
        }
      }

      const targetNode = nodeByPath.get(targetKey);
      if (targetNode) {
        const nextPath = joinWindowsPath(targetNode.parentPath, nextName);
        setNodes((prev) =>
          prev.map((n) => {
            if (n.path === targetNode.path) {
              return {
                ...n,
                id: `vfs:${nextPath}`,
                name: nextName,
                path: nextPath,
                type: getFileTypeLabel(nextName, n.isDirectory),
                isArchive: !n.isDirectory && isArchiveFilename(nextName),
              };
            }
            if (targetNode.isDirectory && n.path.startsWith(`${targetNode.path}\\`)) {
              const sub = n.path.slice(targetNode.path.length);
              const np = `${nextPath}${sub}`;
              return {
                ...n,
                id: `vfs:${np}`,
                path: np,
                parentPath: getParentWindowsPath(np),
              };
            }
            return n;
          })
        );
        flashNotice(`Renamed to ${nextName}`);
      }
      return true;
    },
    [activeArchiveNode, activeSource, flashNotice, location.archivePath, location.folderPath, nodeByPath, passwordCache, refreshNativeDir, reloadOpenArchive, upsertNode]
  );

  const startInlineRename = useCallback(
    (row?: BrowserRowItem) => {
      const target = row ?? (selectedRows.length === 1 ? selectedRows[0] : undefined);
      if (!target) return;
      if (location.archivePath && !canWriteCurrentArchive) {
        flashNotice('Renaming entries inside archives is supported for ZIP-family archives');
        return;
      }
      skipBlurCommitRef.current = false;
      setRenamingKeyPath(target.keyPath);
      setInlineRenameValue(target.name);
    },
    [canWriteCurrentArchive, flashNotice, location.archivePath, selectedRows]
  );

  const handleCancelInlineRename = useCallback(() => {
    skipBlurCommitRef.current = true;
    setRenamingKeyPath(null);
    setInlineRenameValue('');
  }, []);

  const handleCommitInlineRename = useCallback(async () => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    const targetKey = renamingKeyPath;
    if (!targetKey) return;
    const row = currentRows.find((r) => r.keyPath === targetKey);
    const currentName = row?.name ?? targetKey.split(/[\\/]/).pop() ?? '';
    const draft = inlineRenameValue;
    setRenamingKeyPath(null);
    setInlineRenameValue('');
    await performRename(targetKey, currentName, draft, Boolean(location.archivePath));
  }, [currentRows, inlineRenameValue, location.archivePath, performRename, renamingKeyPath]);

  const handleResetSampleWorkspace = useCallback(async () => {
    await clearPersistedWorkspace();
    const fresh = await buildInitialWorkspace();
    setNodes(fresh);
    setOpenArchiveInfo(null);
    navigate({ source: 'sample', folderPath: DEFAULT_FOLDER, archivePath: undefined, archiveSubPath: '' });
    setModal({ type: 'none' });
    flashNotice('Reset Sample Workspace to factory archives');
  }, [flashNotice, navigate]);

  // Rename dialog confirm fallback
  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modal.type !== 'rename') return;
    const ok = await performRename(modal.targetKey, modal.currentName, renameDraft, modal.insideArchive);
    if (ok) setModal({ type: 'none' });
  };

  // Full Windows & WinRAR keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (renamingKeyPath) return;
      if (modal.type !== 'none') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const keyLower = e.key.toLowerCase();

      if (e.ctrlKey && e.shiftKey && keyLower === 'n') {
        e.preventDefault();
        setNewFolderDraft('');
        setModal({ type: 'newFolder' });
      } else if (e.ctrlKey && keyLower === 'a') {
        e.preventDefault();
        setSelectedIds(new Set(currentRows.map((r) => r.id)));
      } else if (e.ctrlKey && keyLower === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      } else if (e.ctrlKey && keyLower === 'f') {
        e.preventDefault();
        setModal({ type: 'find' });
      } else if (e.ctrlKey && keyLower === 's') {
        e.preventDefault();
        setModal({ type: 'settings' });
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (activeSource === 'native' && !location.archivePath) {
          void refreshNativeDir(location.folderPath);
          flashNotice(`Refreshed ${location.folderPath}`);
        } else if (location.archivePath && activeArchiveNode?.data) {
          void reloadOpenArchive(location.archivePath, activeArchiveNode.data);
          flashNotice('Refreshed archive contents');
        } else {
          flashNotice('Refreshed listing');
        }
      } else if (e.key === 'F3') {
        e.preventDefault();
        setModal({ type: 'find' });
      } else if (e.key === 'F2' && selectedRows.length === 1) {
        e.preventDefault();
        startInlineRename(selectedRows[0]);
      } else if (e.key === 'Delete') {
        e.preventDefault();
        void handleDelete();
      } else if (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowUp')) {
        e.preventDefault();
        handleUp();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
      } else if (e.altKey && (e.key === 'Enter' || keyLower === 'i')) {
        e.preventDefault();
        void handleShowInfo();
      } else if (e.altKey && keyLower === 'a') {
        e.preventDefault();
        setModal({ type: 'add' });
      } else if (e.altKey && keyLower === 'e' && selectedArchivePath) {
        e.preventDefault();
        setModal({ type: 'extract', targetArchivePath: selectedArchivePath });
      } else if (e.altKey && keyLower === 't' && selectedArchivePath) {
        e.preventDefault();
        void handleTestArchive(selectedArchivePath);
      } else if (e.altKey && keyLower === 'v' && selectedRows.length > 0) {
        e.preventDefault();
        void handleViewRow();
      } else if (e.altKey && keyLower === 'r' && selectedArchivePath) {
        e.preventDefault();
        void handleRepair();
      } else if (e.altKey && keyLower === 'm' && selectedArchivePath) {
        e.preventDefault();
        void handleOpenComment();
      } else if (e.altKey && keyLower === 'b') {
        e.preventDefault();
        setModal({ type: 'benchmark' });
      } else if (e.altKey && keyLower === 'w') {
        e.preventDefault();
        setModal({ type: 'wizard' });
      } else if (e.altKey && keyLower === 'c' && selectedArchivePath) {
        e.preventDefault();
        setModal({ type: 'convert', targetArchivePath: selectedArchivePath });
      } else if (e.key === 'Escape') {
        setSelectedIds(new Set());
        setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Classic 6-menu WinRAR menu bar definitions
  const menus: MenuDefinition[] = [
    {
      id: 'file',
      label: 'File',
      items: [
        { id: 'f-open', label: 'Open archive / file...', shortcut: 'Ctrl+O', onClick: () => fileInputRef.current?.click() },
        { id: 'f-new-folder', label: 'New folder...', shortcut: 'Ctrl+Shift+N', onClick: () => { setNewFolderDraft(''); setModal({ type: 'newFolder' }); } },
        { id: 'f-sep1', separator: true },
        { id: 'f-sel-all', label: 'Select all', shortcut: 'Ctrl+A', onClick: () => setSelectedIds(new Set(currentRows.map((r) => r.id))) },
        { id: 'f-sel-none', label: 'Clear selection', shortcut: 'Esc', onClick: () => setSelectedIds(new Set()) },
        { id: 'f-sep2', separator: true },
        { id: 'f-download', label: 'Save selected to PC', disabled: selectedRows.length !== 1 || selectedRows[0]?.isDirectory, onClick: () => handleDownloadSelected() },
        { id: 'f-pw', label: 'Set archive password...', disabled: !selectedArchivePath || activeSource === 'native', onClick: handleOpenProtect },
        { id: 'f-sep3', separator: true },
        { id: 'f-close', label: 'Exit', shortcut: 'Alt+F4', onClick: () => (window.rjspDesktop ? window.rjspDesktop.close() : flashNotice('Use the desktop app window to exit')) },
      ],
    },
    {
      id: 'commands',
      label: 'Commands',
      items: [
        { id: 'c-add', label: 'Add files to archive...', shortcut: 'Alt+A', onClick: () => setModal({ type: 'add' }) },
        { id: 'c-ext', label: 'Extract to specified folder...', shortcut: 'Alt+E', disabled: !selectedArchivePath, onClick: () => selectedArchivePath && setModal({ type: 'extract', targetArchivePath: selectedArchivePath }) },
        { id: 'c-ext-here', label: 'Extract Here', disabled: !selectedArchivePath, onClick: () => selectedArchivePath && handleExtractArchive(selectedArchivePath, { destinationPath: location.folderPath, preserveFolders: true, overwrite: 'rename', selectedOnly: false, downloadToDisk: false }) },
        { id: 'c-test', label: 'Test archived files', shortcut: 'Alt+T', disabled: !selectedArchivePath, onClick: () => handleTestArchive() },
        { id: 'c-view', label: 'View file', shortcut: 'Alt+V', disabled: selectedRows.length === 0, onClick: () => handleViewRow() },
        { id: 'c-sep1', separator: true },
        { id: 'c-rename', label: 'Rename', shortcut: 'F2', disabled: selectedRows.length !== 1, onClick: () => startInlineRename() },
        { id: 'c-del', label: 'Delete', shortcut: 'Del', disabled: selectedRows.length === 0, onClick: handleDelete },
        { id: 'c-sep2', separator: true },
        { id: 'c-comment', label: 'Add / Edit archive comment...', shortcut: 'Alt+M', disabled: !selectedArchivePath || activeSource === 'native', onClick: () => handleOpenComment() },
        { id: 'c-protect', label: 'Protect archive (AES-256)...', disabled: !selectedArchivePath || activeSource === 'native', onClick: handleOpenProtect },
        { id: 'c-sfx', label: 'Convert archive to SFX...', disabled: !selectedArchivePath || activeSource === 'native', onClick: () => selectedArchivePath && setModal({ type: 'sfx', targetArchivePath: selectedArchivePath }) },
      ],
    },
    {
      id: 'tools',
      label: 'Tools',
      items: [
        { id: 't-wizard', label: 'Wizard...', shortcut: 'Alt+W', onClick: () => setModal({ type: 'wizard' }) },
        { id: 't-find', label: 'Find files...', shortcut: 'F3', onClick: () => setModal({ type: 'find' }) },
        { id: 't-sep1', separator: true },
        { id: 't-convert', label: 'Convert archives...', shortcut: 'Alt+C', disabled: !selectedArchivePath, onClick: () => selectedArchivePath && setModal({ type: 'convert', targetArchivePath: selectedArchivePath }) },
        { id: 't-repair', label: 'Repair archive', shortcut: 'Alt+R', disabled: !selectedArchivePath || activeSource === 'native', onClick: handleRepair },
        { id: 't-split', label: 'Split archive into volumes...', disabled: !selectedArchivePath || activeSource === 'native', onClick: () => selectedArchivePath && setModal({ type: 'split', targetArchivePath: selectedArchivePath }) },
        { id: 't-merge', label: 'Merge selected volume parts', disabled: activeSource === 'native', onClick: handleMergeVolumes },
        { id: 't-compare', label: 'Compare archives...', onClick: () => { setCompareDiff(null); setModal({ type: 'compare', leftPath: selectedArchivePath }); } },
        { id: 't-benchmark', label: 'Benchmark & Hardware Test...', shortcut: 'Alt+B', onClick: () => setModal({ type: 'benchmark' }) },
        { id: 't-sep2', separator: true },
        { id: 't-info', label: 'Show information & checksums', shortcut: 'Alt+I', onClick: () => handleShowInfo() },
        { id: 't-formats', label: 'Universal format compatibility...', onClick: () => setModal({ type: 'formats' }) },
        ...(!isNativeDesktop
          ? [{ id: 't-buildkit', label: `Download Windows Build Kit (v${APP_VERSION})...`, onClick: () => setModal({ type: 'buildkit' as const }) }]
          : []),
      ],
    },
    {
      id: 'favorites',
      label: 'Favorites',
      items: [
        { id: 'fav-add', label: 'Add current location to Favorites', onClick: handleAddFavorite },
        { id: 'fav-sep', separator: true },
        ...favorites.map((fav) => ({
          id: `fav-${fav.id}`,
          label: fav.label,
          onClick: () =>
            fav.kind === 'archive'
              ? openArchive(fav.path, undefined, fav.source ?? 'sample')
              : navigate({ source: fav.source ?? 'sample', folderPath: fav.path, archivePath: undefined, archiveSubPath: '' }),
        })),
      ],
    },
    {
      id: 'options',
      label: 'Options',
      items: [
        { id: 'o-settings', label: 'Settings & Windows Integration...', shortcut: 'Ctrl+S', onClick: () => setModal({ type: 'settings' }) },
        { id: 'o-reset-sample', label: 'Reset Sample Workspace...', onClick: handleResetSampleWorkspace },
        { id: 'o-sep1', separator: true },
        {
          id: 'o-tree',
          label: 'Folder tree panel',
          checked: prefs.showFolderTree,
          onClick: () => {
            const next = { ...prefs, showFolderTree: !prefs.showFolderTree };
            setPrefs(next);
            savePreferences(next);
          },
        },
        {
          id: 'o-grid',
          label: 'List row dividers',
          checked: prefs.showGridLines,
          onClick: () => {
            const next = { ...prefs, showGridLines: !prefs.showGridLines };
            setPrefs(next);
            savePreferences(next);
          },
        },
        {
          id: 'o-comment',
          label: 'Show archive comment pane',
          checked: showCommentPane,
          onClick: () => setShowCommentPane((v) => !v),
        },
        { id: 'o-sep2', separator: true },
        ...(['amber', 'steel', 'emerald', 'crimson', 'violet'] as const).map((preset) => ({
          id: `o-accent-${preset}`,
          label: `Accent: ${ACCENT_PRESETS[preset].label}`,
          checked: prefs.accent === preset,
          onClick: () => {
            const next = { ...prefs, accent: preset };
            setPrefs(next);
            savePreferences(next);
          },
        })),
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        { id: 'h-formats', label: 'Supported formats & codecs', onClick: () => setModal({ type: 'formats' }) },
        ...(!isNativeDesktop
          ? [{ id: 'h-buildkit', label: `Download Windows Build Kit (v${APP_VERSION})...`, onClick: () => setModal({ type: 'buildkit' as const }) }]
          : []),
        { id: 'h-sep', separator: true },
        { id: 'h-about', label: 'About RJSP Archive Manager...', onClick: () => setModal({ type: 'about' }) },
      ],
    },
  ];

  // Context menu items
  const contextItems: MenuEntry[] = useMemo(() => {
    const r = contextMenu?.row;
    if (!r) {
      return [
        { id: 'ctx-add', label: 'Add / Create Archive...', shortcut: 'Alt+A', onClick: () => setModal({ type: 'add' }) },
        { id: 'ctx-open-pc', label: 'Open file from computer...', shortcut: 'Ctrl+O', onClick: () => fileInputRef.current?.click() },
        { id: 'ctx-new-dir', label: 'New folder...', shortcut: 'Ctrl+Shift+N', onClick: () => { setNewFolderDraft(''); setModal({ type: 'newFolder' }); } },
        { id: 'ctx-sep', separator: true },
        { id: 'ctx-sel-all', label: 'Select all', shortcut: 'Ctrl+A', onClick: () => setSelectedIds(new Set(currentRows.map((x) => x.id))) },
      ];
    }
    const items: MenuEntry[] = [
      { id: 'ctx-open', label: r.isDirectory ? 'Open folder' : r.isArchive ? 'Open archive' : 'View file', onClick: () => handleOpenRow(r) },
    ];
    if (r.isArchive && !location.archivePath) {
      items.push(
        { id: 'ctx-ext-here', label: 'Extract Here', onClick: () => handleExtractArchive(r.keyPath, { destinationPath: location.folderPath, preserveFolders: true, overwrite: 'rename', selectedOnly: false, downloadToDisk: false }) },
        { id: 'ctx-ext-to', label: 'Extract to Folder...', shortcut: 'Alt+E', onClick: () => setModal({ type: 'extract', targetArchivePath: r.keyPath }) },
        { id: 'ctx-test', label: 'Test archive integrity', shortcut: 'Alt+T', onClick: () => handleTestArchive(r.keyPath) },
        { id: 'ctx-convert', label: 'Convert archive...', shortcut: 'Alt+C', onClick: () => setModal({ type: 'convert', targetArchivePath: r.keyPath }) }
      );
      if (activeSource === 'sample') {
        items.push({ id: 'ctx-split', label: 'Split into volumes...', onClick: () => setModal({ type: 'split', targetArchivePath: r.keyPath }) });
      }
    } else if (location.archivePath && !r.isDirectory) {
      items.push({
        id: 'ctx-ext-sel',
        label: 'Extract selected...',
        onClick: () => setModal({ type: 'extract', targetArchivePath: location.archivePath! }),
      });
    } else if (!location.archivePath && !r.isArchive) {
      items.push({ id: 'ctx-add-to', label: 'Add to Archive...', shortcut: 'Alt+A', onClick: () => setModal({ type: 'add' }) });
    }
    if (/\.part\d+$/i.test(r.name) && activeSource === 'sample') {
      items.push({ id: 'ctx-merge', label: 'Merge volume parts', onClick: handleMergeVolumes });
    }
    items.push(
      { id: 'ctx-sep1', separator: true },
      { id: 'ctx-dl', label: 'Download copy to PC', disabled: r.isDirectory, onClick: () => handleDownloadSelected(r) },
      { id: 'ctx-info', label: 'Properties & Checksums', shortcut: 'Alt+I', onClick: () => handleShowInfo(r.keyPath) },
      { id: 'ctx-rename', label: 'Rename', shortcut: 'F2', disabled: Boolean(location.archivePath && !canWriteCurrentArchive), onClick: () => startInlineRename(r) },
      { id: 'ctx-del', label: 'Delete', shortcut: 'Del', disabled: Boolean(location.archivePath && !canWriteCurrentArchive), onClick: handleDelete }
    );
    return items;
  }, [activeSource, canWriteCurrentArchive, contextMenu, currentRows, handleOpenRow, location, startInlineRename]);

  const titleText = activeArchiveDisplayName
    ? `${activeArchiveDisplayName} - ${APP_NAME} v${APP_VERSION}`
    : `${APP_NAME} v${APP_VERSION}`;

  const archiveList = useMemo(
    () => nodes.filter((n) => n.isArchive && n.data),
    [nodes]
  );

  return (
    <div className="flex flex-col w-full h-full bg-[var(--bg-window)] text-[var(--text-primary)] overflow-hidden">
      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importFileList(e.target.files);
          e.target.value = '';
        }}
      />

      <TitleBar
        title={titleText}
        onMinimizeNote={() => flashNotice('Native minimize is active in the Windows desktop app')}
        onCloseNote={() => flashNotice('Use the Windows desktop app window to exit')}
      />

      <MenuBar menus={menus} />

      <Toolbar
        insideArchive={Boolean(location.archivePath)}
        hasSelection={selectedRows.length > 0}
        selectedArchive={Boolean(selectedArchivePath)}
        canWriteCurrent={canWriteCurrentArchive}
        onAdd={() => (location.archivePath ? fileInputRef.current?.click() : setModal({ type: 'add' }))}
        onExtract={() =>
          selectedArchivePath &&
          setModal({ type: 'extract', targetArchivePath: selectedArchivePath })
        }
        onTest={() => handleTestArchive()}
        onView={() => handleViewRow()}
        onDelete={handleDelete}
        onFind={() => setModal({ type: 'find' })}
        onWizard={() => setModal({ type: 'wizard' })}
        onInfo={() => handleShowInfo()}
        onRepair={handleRepair}
        onComment={() => handleOpenComment()}
        onProtect={handleOpenProtect}
        onSfx={() =>
          selectedArchivePath && setModal({ type: 'sfx', targetArchivePath: selectedArchivePath })
        }
      />

      <AddressBar
        folderPath={location.folderPath}
        archivePath={location.archivePath}
        archiveSubPath={location.archiveSubPath}
        canBack={historyIdx > 0}
        canForward={historyIdx < history.length - 1}
        canUp={showParentRow}
        quickFilter={quickFilter}
        showFolderTree={prefs.showFolderTree}
        onBack={handleBack}
        onForward={handleForward}
        onUp={handleUp}
        onRefresh={() => {
          if (activeSource === 'native' && !location.archivePath) {
            void refreshNativeDir(location.folderPath);
            flashNotice(`Refreshed ${location.folderPath}`);
          } else if (location.archivePath && activeArchiveNode?.data) {
            void reloadOpenArchive(location.archivePath, activeArchiveNode.data);
            flashNotice('Refreshed archive contents');
          } else {
            flashNotice('Refreshed listing');
          }
        }}
        onNavigateFolder={(folderPath) => {
          setOpenArchiveInfo(null);
          navigate({ source: activeSource, folderPath, archivePath: undefined, archiveSubPath: '' });
        }}
        onNavigateArchiveSub={(sub) => navigate({ ...location, archiveSubPath: sub })}
        onQuickFilterChange={setQuickFilter}
        onToggleTree={() => {
          const next = { ...prefs, showFolderTree: !prefs.showFolderTree };
          setPrefs(next);
          savePreferences(next);
        }}
        onImportFiles={() => fileInputRef.current?.click()}
        onOpenBuildKit={isNativeDesktop ? undefined : () => setModal({ type: 'buildkit' })}
      />

      <main className="flex flex-1 min-h-0 overflow-hidden">
        {prefs.showFolderTree && (
          <FolderTree
            nodes={nodes}
            favorites={favorites}
            currentFolderPath={location.folderPath}
            currentArchivePath={location.archivePath}
            currentSource={activeSource}
            nativeDrives={nativeDrives}
            nativeQuickFolders={nativeQuickFolders}
            onSelectFolder={(path, src) => {
              setOpenArchiveInfo(null);
              navigate({ source: src, folderPath: path, archivePath: undefined, archiveSubPath: '' });
            }}
            onSelectArchive={(path, src) => openArchive(path, undefined, src)}
          />
        )}

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-muted)]">
            Initializing RJSP Archive Manager...
          </div>
        ) : (
          <FileBrowser
            rows={currentRows}
            showParentRow={showParentRow}
            selectedIds={selectedIds}
            sortColumn={sortColumn}
            sortDirection={sortDirection}
            showGridLines={prefs.showGridLines}
            emptyMessage={
              quickFilter
                ? `No items matching "${quickFilter}".`
                : 'This folder is empty. Drop files or archives here to get started.'
            }
            isDraggingOver={isDraggingOver}
            renamingKeyPath={renamingKeyPath}
            renameValue={inlineRenameValue}
            onRenameValueChange={setInlineRenameValue}
            onCommitInlineRename={handleCommitInlineRename}
            onCancelInlineRename={handleCancelInlineRename}
            onSort={handleSort}
            onSelect={(ids) => setSelectedIds(ids)}
            onOpenRow={handleOpenRow}
            onOpenParent={handleUp}
            onContextMenu={(e, row) => setContextMenu({ x: e.clientX, y: e.clientY, row })}
            onImportFiles={() => fileInputRef.current?.click()}
            onDragStateChange={setIsDraggingOver}
            onDropFiles={importFileList}
          />
        )}

        {/* Classic WinRAR right-hand Archive Comment Pane */}
        {location.archivePath && showCommentPane && openArchiveInfo?.comment && (
          <aside className="hidden lg:flex flex-col w-[clamp(200px,17vw,290px)] bg-[#212226] border-l border-[var(--border-subtle)] p-3 shrink-0 overflow-y-auto">
            <h3 className="text-[11.5px] font-semibold text-[var(--accent)] mb-2">
              Archive Comment
            </h3>
            <pre className="text-[11.5px] font-mono-tabular text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
              {openArchiveInfo.comment}
            </pre>
          </aside>
        )}
      </main>

      <StatusBar
        totalItems={currentRows.length}
        selectedCount={selectedRows.length}
        selectedBytes={totals.selectedBytes}
        totalSize={totals.totalSize}
        totalPackedSize={totals.totalPacked}
        archiveFormatLabel={openArchiveInfo?.format.spec.label}
        isEncrypted={openArchiveInfo?.encrypted}
        notice={statusNotice}
      />

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* ---------- Active Modals ---------- */}
      {modal.type === 'add' && (
        <AddArchiveDialog
          defaultName={
            selectedRows.length === 1
              ? `${selectedRows[0].name.replace(/\.[^.]+$/, '')}.${prefs.defaultFormat === 'tgz' ? 'tar.gz' : prefs.defaultFormat}`
              : `Archive.${prefs.defaultFormat === 'tgz' ? 'tar.gz' : prefs.defaultFormat}`
          }
          defaultFormat={prefs.defaultFormat}
          defaultLevel={prefs.defaultCompressionLevel}
          sourceCount={selectedRows.length || currentRows.filter((r) => !r.isArchive).length}
          isAddingToExisting={Boolean(location.archivePath)}
          isDesktop={isNativeDesktop}
          onClose={() => setModal({ type: 'none' })}
          onSubmit={handleCreateArchive}
        />
      )}

      {modal.type === 'extract' && (() => {
        const node = nodeByPath.get(modal.targetArchivePath);
        const arcName = node?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive';
        const stem = arcName.replace(/\.(tar\.gz|tar\.bz2|tar\.zst|tar\.xz|tzst|txz|tgz|zip|zipx|rar|7z|tar|gz|zst|xz|lz4|br)$/i, '');
        return (
          <ExtractDialog
            archiveName={arcName}
            defaultDestination={joinWindowsPath(location.folderPath, stem || 'Extracted')}
            selectedCount={location.archivePath === modal.targetArchivePath ? selectedRows.length : 0}
            defaultOverwrite={prefs.defaultOverwrite}
            isEncrypted={Boolean(node?.encrypted || (location.archivePath === modal.targetArchivePath && openArchiveInfo?.encrypted))}
            onClose={() => setModal({ type: 'none' })}
            onSubmit={(opts) => handleExtractArchive(modal.targetArchivePath, opts)}
          />
        );
      })()}

      {progress && (
        <ProgressDialog
          progress={progress}
          onTogglePause={() => {
            pauseOpRef.current = !pauseOpRef.current;
            setProgress((p) => (p ? { ...p, paused: pauseOpRef.current } : null));
          }}
          onCancel={() => {
            cancelOpRef.current = true;
          }}
        />
      )}

      {modal.type === 'password' && (
        <PasswordPromptDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive'}
          errorMessage={modal.errorMessage}
          onClose={() => setModal({ type: 'none' })}
          onSubmit={(pw) => {
            const { targetArchivePath, retryAction } = modal;
            setPasswordCache((prev) => ({ ...prev, [targetArchivePath]: pw }));
            setModal({ type: 'none' });
            if (retryAction === 'open') openArchive(targetArchivePath, pw);
            else if (retryAction === 'test') handleTestArchive(targetArchivePath, pw);
            else if (retryAction === 'extract') {
              handleExtractArchive(targetArchivePath, {
                destinationPath: joinWindowsPath(location.folderPath, 'Extracted'),
                preserveFolders: true,
                overwrite: 'rename',
                selectedOnly: false,
                downloadToDisk: false,
                password: pw,
              });
            }
          }}
        />
      )}

      {modal.type === 'comment' && (
        <CommentDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? 'Archive'}
          initialComment={modal.initialComment}
          canEdit={modal.canEdit}
          onClose={() => setModal({ type: 'none' })}
          onSave={async (comment) => {
            const node = nodeByPath.get(modal.targetArchivePath);
            setModal({ type: 'none' });
            if (!node?.data) return;
            try {
              const rebuilt = await rebuildZipArchive(node.name, node.data, {
                existingPassword: passwordCache[node.path],
                comment,
              });
              upsertNode({
                ...node,
                data: rebuilt,
                size: rebuilt.length,
                packedSize: rebuilt.length,
                crc32: crc32Hex(rebuilt),
                comment,
                modified: Date.now(),
              });
              if (location.archivePath === node.path) {
                await reloadOpenArchive(node.path, rebuilt);
              }
              flashNotice(`Saved comment inside ${node.name}`);
            } catch (err) {
              setModal({
                type: 'notice',
                title: 'Comment Update Failed',
                message: err instanceof Error ? err.message : 'Unable to save comment.',
              });
            }
          }}
        />
      )}

      {modal.type === 'protect' && (
        <ProtectDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? 'Archive'}
          currentlyEncrypted={modal.encrypted}
          onClose={() => setModal({ type: 'none' })}
          onApply={async (newPassword, encryptionType) => {
            const node = nodeByPath.get(modal.targetArchivePath);
            setModal({ type: 'none' });
            if (!node?.data) return;
            try {
              const rebuilt = await rebuildZipArchive(node.name, node.data, {
                existingPassword: passwordCache[node.path],
                newPassword,
                encryptionType,
              });
              upsertNode({
                ...node,
                data: rebuilt,
                size: rebuilt.length,
                packedSize: rebuilt.length,
                crc32: crc32Hex(rebuilt),
                encrypted: Boolean(newPassword),
                modified: Date.now(),
              });
              setPasswordCache((prev) => {
                const next = { ...prev };
                if (newPassword) next[node.path] = newPassword;
                else delete next[node.path];
                return next;
              });
              if (location.archivePath === node.path) {
                await reloadOpenArchive(node.path, rebuilt, newPassword);
              }
              flashNotice(
                newPassword
                  ? `Protected ${node.name} with ${encryptionType.toUpperCase()}`
                  : `Removed encryption from ${node.name}`
              );
            } catch (err) {
              if (err instanceof ArchivePasswordError) {
                setModal({
                  type: 'password',
                  targetArchivePath: node.path,
                  errorMessage: err.message,
                  retryAction: 'open',
                });
              } else {
                setModal({
                  type: 'notice',
                  title: 'Encryption Update Failed',
                  message: err instanceof Error ? err.message : 'Unable to update encryption.',
                });
              }
            }
          }}
        />
      )}

      {modal.type === 'sfx' && (
        <SfxDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? 'Archive'}
          onClose={() => setModal({ type: 'none' })}
          onBuild={(opts) => {
            const node = nodeByPath.get(modal.targetArchivePath);
            setModal({ type: 'none' });
            if (!node?.data) return;
            const sfx = buildSelfExtractingPackage(node.name, node.data, opts);
            const full = joinWindowsPath(node.parentPath, sfx.filename);
            upsertNode({
              id: `vfs:${full}`,
              name: sfx.filename,
              path: full,
              parentPath: node.parentPath,
              isDirectory: false,
              size: sfx.data.length,
              packedSize: sfx.data.length,
              type: 'SFX Self-Extracting HTML',
              modified: Date.now(),
              crc32: crc32Hex(sfx.data),
              isArchive: false,
              data: sfx.data,
            });
            triggerBrowserDownload(sfx.filename, sfx.data);
            flashNotice(`Built self-extracting package ${sfx.filename}`);
          }}
        />
      )}

      {modal.type === 'viewer' && (
        <FileViewerDialog
          filename={modal.filename}
          contentText={modal.contentText}
          imageUrl={modal.imageUrl}
          sizeBytes={modal.sizeBytes}
          crc32={modal.crc32}
          sha256={modal.sha256}
          onDownload={() => triggerBrowserDownload(modal.filename, modal.rawData)}
          onClose={() => {
            if (modal.imageUrl) URL.revokeObjectURL(modal.imageUrl);
            setModal({ type: 'none' });
          }}
        />
      )}

      {modal.type === 'test' && (
        <TestResultDialog result={modal.result} onClose={() => setModal({ type: 'none' })} />
      )}

      {modal.type === 'info' && (
        <InfoDialog
          info={modal.info}
          onCopy={(text) => {
            navigator.clipboard?.writeText(text).catch(() => {});
            flashNotice('Checksums copied to clipboard');
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'repair' && (
        <RepairDialog
          archiveName={modal.archiveName}
          report={modal.report}
          recoveredCount={modal.recoveredCount}
          repairedName={modal.repairedName}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'find' && (
        <FindDialog
          onSearch={handleFind}
          results={findResults}
          onOpenResult={(item) => {
            setModal({ type: 'none' });
            if (item.archivePath) {
              openArchive(item.archivePath);
            } else {
              navigate({ folderPath: item.folderPath, archivePath: undefined, archiveSubPath: '' });
            }
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'wizard' && (
        <WizardDialog
          hasArchive={Boolean(selectedArchivePath)}
          onCreate={() => setModal({ type: 'add' })}
          onUnpack={() =>
            selectedArchivePath &&
            setModal({ type: 'extract', targetArchivePath: selectedArchivePath })
          }
          onTest={() => handleTestArchive()}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'convert' && (
        <ConvertDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive'}
          isDesktop={isNativeDesktop}
          onClose={() => setModal({ type: 'none' })}
          onConvert={async (target: AnyTargetFormat, level) => {
            const targetPath = modal.targetArchivePath;
            const arcName = nodeByPath.get(targetPath)?.name ?? targetPath.split('\\').pop() ?? 'Archive';
            setModal({ type: 'none' });

            if (activeSource === 'native' && window.rjspDesktop?.convertArchiveNative) {
              try {
                const res = await window.rjspDesktop.convertArchiveNative({
                  sourceArchivePath: targetPath,
                  targetFormat: target,
                  compressionLevel: level,
                  password: passwordCache[targetPath],
                });
                await refreshNativeDir(location.folderPath);
                flashNotice(`Converted ${arcName} -> ${res.filename}`);
              } catch (err) {
                setModal({
                  type: 'notice',
                  title: 'Conversion Failed',
                  message: err instanceof Error ? err.message : 'Unable to convert archive.',
                });
              }
              return;
            }

            const node = nodeByPath.get(targetPath);
            if (!node?.data) return;
            try {
              const isSharedWebFormat = target === 'zip' || target === 'tgz' || target === 'tar' || target === 'gz';
              let outFilename: string;
              let outData: Uint8Array;

              if (!isSharedWebFormat) {
                if (!window.rjspDesktop?.convertBufferNative) {
                  throw new UnsupportedCodecError(
                    target.toUpperCase(),
                    `Converting to .${target} runs with the bundled Windows 7z/zstd/xz/lz4/brotli engine inside the desktop app.`
                  );
                }
                const converted = await window.rjspDesktop.convertBufferNative({
                  sourceFilename: node.name,
                  sourceBytes: node.data,
                  targetFormat: target,
                  compressionLevel: level,
                  password: passwordCache[node.path],
                });
                outFilename = converted.filename;
                outData = new Uint8Array(converted.data);
              } else {
                const out = await convertArchiveFormat(
                  node.name,
                  node.data,
                  target,
                  passwordCache[node.path],
                  level
                );
                outFilename = out.filename;
                outData = out.data;
              }

              const full = joinWindowsPath(node.parentPath, outFilename);
              upsertNode({
                id: `vfs:${full}`,
                name: outFilename,
                path: full,
                parentPath: node.parentPath,
                isDirectory: false,
                size: outData.length,
                packedSize: outData.length,
                type: getFileTypeLabel(outFilename, false),
                modified: Date.now(),
                crc32: crc32Hex(outData),
                isArchive: true,
                archiveFormat: target,
                data: outData,
              });
              flashNotice(`Converted ${node.name} -> ${outFilename}`);
            } catch (err) {
              setModal({
                type: 'notice',
                title: err instanceof UnsupportedCodecError ? `${err.formatLabel} — Desktop Codec Required` : 'Conversion Failed',
                message: err instanceof Error ? err.message : 'Unable to convert archive.',
              });
            }
          }}
        />
      )}

      {modal.type === 'split' && (() => {
        const node = nodeByPath.get(modal.targetArchivePath);
        return (
          <SplitDialog
            archiveName={node?.name ?? 'Archive'}
            archiveSize={node?.data?.length ?? 0}
            onClose={() => setModal({ type: 'none' })}
            onSplit={(partBytes) => {
              setModal({ type: 'none' });
              if (!node?.data) return;
              const parts = splitIntoVolumes(node.name, node.data, partBytes);
              for (const p of parts) {
                const full = joinWindowsPath(node.parentPath, p.name);
                upsertNode({
                  id: `vfs:${full}`,
                  name: p.name,
                  path: full,
                  parentPath: node.parentPath,
                  isDirectory: false,
                  size: p.data.length,
                  packedSize: p.data.length,
                  type: `Volume Part ${p.index}/${p.total}`,
                  modified: Date.now(),
                  crc32: crc32Hex(p.data),
                  isArchive: false,
                  isVolumePart: true,
                  volumeGroup: node.name,
                  volumeIndex: p.index,
                  volumeTotal: p.total,
                  data: p.data,
                });
              }
              flashNotice(`Split ${node.name} into ${parts.length} volumes`);
            }}
          />
        );
      })()}

      {modal.type === 'compare' && (
        <CompareDialog
          archives={archiveList}
          initialLeftPath={modal.leftPath}
          diff={compareDiff}
          onRunCompare={async (leftPath, rightPath) => {
            const lNode = nodeByPath.get(leftPath);
            const rNode = nodeByPath.get(rightPath);
            if (!lNode?.data || !rNode?.data) return;
            try {
              const [lInfo, rInfo] = await Promise.all([
                inspectArchive(lNode.name, lNode.data, passwordCache[lNode.path]),
                inspectArchive(rNode.name, rNode.data, passwordCache[rNode.path]),
              ]);
              setCompareDiff(compareArchiveEntries(lInfo.entries, rInfo.entries));
            } catch (err) {
              setModal({
                type: 'notice',
                title: 'Comparison Failed',
                message: err instanceof Error ? err.message : 'Unable to compare selected archives.',
              });
            }
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'benchmark' && (
        <BenchmarkDialog
          isDesktop={isNativeDesktop}
          codecStatus={codecStatus}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'formats' && (
        <FormatsMatrixDialog onClose={() => setModal({ type: 'none' })} />
      )}

      {modal.type === 'settings' && (
        <SettingsDialog
          prefs={prefs}
          onResetWorkspace={handleResetSampleWorkspace}
          onSave={(next) => {
            setPrefs(next);
            savePreferences(next);
            setModal({ type: 'none' });
            flashNotice('Settings saved');
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {!isNativeDesktop && modal.type === 'buildkit' && (
        <BuildKitDialog
          onCopy={(text) => {
            navigator.clipboard?.writeText(text).catch(() => {});
            flashNotice('SHA-256 checksum copied to clipboard');
          }}
          onDownloadNotice={(msg) => flashNotice(msg)}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'about' && (
        <AboutDialog
          onOpenBuildKit={isNativeDesktop ? undefined : () => setModal({ type: 'buildkit' })}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'rename' && (
        <ModalFrame
          title="Rename Item"
          subtitle={modal.currentName}
          widthClass="max-w-[400px]"
          onClose={() => setModal({ type: 'none' })}
          footer={
            <>
              <button
                type="button"
                onClick={() => setModal({ type: 'none' })}
                className="desktop-btn h-8 px-4 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="rename-form"
                className="desktop-btn h-8 px-4 rounded bg-[var(--accent)] text-[var(--accent-text)] font-semibold text-[12px]"
              >
                Rename
              </button>
            </>
          }
        >
          <form id="rename-form" onSubmit={handleConfirmRename}>
            <label htmlFor="rename-input" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              New name
            </label>
            <input
              id="rename-input"
              type="text"
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="w-full h-8 px-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] text-white focus:outline-none focus:border-[var(--accent)]"
            />
          </form>
        </ModalFrame>
      )}

      {modal.type === 'newFolder' && (
        <ModalFrame
          title="Create New Folder"
          subtitle={location.folderPath}
          widthClass="max-w-[400px]"
          onClose={() => setModal({ type: 'none' })}
          footer={
            <>
              <button
                type="button"
                onClick={() => setModal({ type: 'none' })}
                className="desktop-btn h-8 px-4 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="new-folder-form"
                className="desktop-btn h-8 px-4 rounded bg-[var(--accent)] text-[var(--accent-text)] font-semibold text-[12px]"
              >
                Create
              </button>
            </>
          }
        >
          <form
            id="new-folder-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const name = newFolderDraft.trim();
              if (!name) return;
              const full = joinWindowsPath(location.folderPath, name);
              if (activeSource === 'native' && window.rjspDesktop?.mkdir) {
                try {
                  await window.rjspDesktop.mkdir(full);
                  await refreshNativeDir(location.folderPath);
                  setModal({ type: 'none' });
                  flashNotice(`Created folder "${name}"`);
                } catch (err) {
                  setModal({
                    type: 'notice',
                    title: 'Create Folder Failed',
                    message: err instanceof Error ? err.message : 'Unable to create folder on disk.',
                  });
                }
                return;
              }
              upsertNode({
                id: `vfs:${full}`,
                name,
                path: full,
                parentPath: location.folderPath,
                isDirectory: true,
                size: 0,
                packedSize: 0,
                type: 'File folder',
                modified: Date.now(),
                crc32: '',
                isArchive: false,
              });
              setModal({ type: 'none' });
              flashNotice(`Created folder "${name}"`);
            }}
          >
            <label htmlFor="folder-name-input" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Folder name
            </label>
            <input
              id="folder-name-input"
              type="text"
              autoFocus
              value={newFolderDraft}
              onChange={(e) => setNewFolderDraft(e.target.value)}
              placeholder="New Archive Folder"
              className="w-full h-8 px-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] text-white focus:outline-none focus:border-[var(--accent)]"
            />
          </form>
        </ModalFrame>
      )}

      {modal.type === 'notice' && (
        <ModalFrame
          title={modal.title}
          widthClass="max-w-[460px]"
          onClose={() => setModal({ type: 'none' })}
          footer={
            <button
              type="button"
              onClick={() => setModal({ type: 'none' })}
              className="desktop-btn h-8 px-4 rounded bg-[var(--accent)] text-[var(--accent-text)] font-semibold text-[12px]"
            >
              OK
            </button>
          }
        >
          <p className="text-[12.5px] text-[var(--text-primary)] leading-relaxed">{modal.message}</p>
          {modal.detail && (
            <p className="text-[11.5px] text-[var(--text-muted)] mt-2.5 leading-relaxed">
              {modal.detail}
            </p>
          )}
        </ModalFrame>
      )}
    </div>
  );
}
