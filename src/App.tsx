import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Download,
  Eye,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Info,
  Layers,
  PackagePlus,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { MenuBar, type MenuDefinition, type MenuEntry } from './components/MenuBar';
import { Toolbar } from './components/Toolbar';
import { AddressBar } from './components/AddressBar';
import { TabBar } from './components/TabBar';
import { FolderTree } from './components/FolderTree';
import { FileBrowser, type BrowserRowItem } from './components/FileBrowser';
import { ContextMenu } from './components/ContextMenu';
import { StatusBar } from './components/StatusBar';
import { ModalFrame } from './components/ModalFrame';
import type { ArchiveInfoPayload } from './components/dialogs/InspectDialogs';

const AddArchiveDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.AddArchiveDialog }))
);
const CommentDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.CommentDialog }))
);
const ExtractDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.ExtractDialog }))
);
const PasswordPromptDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.PasswordPromptDialog }))
);
const ProgressDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.ProgressDialog }))
);
const ProtectDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.ProtectDialog }))
);
const SfxDialog = lazy(() =>
  import('./components/dialogs/ArchiveDialogs').then((m) => ({ default: m.SfxDialog }))
);
const FileViewerDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.FileViewerDialog }))
);
const FindDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.FindDialog }))
);
const InfoDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.InfoDialog }))
);
const RepairDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.RepairDialog }))
);
const TestResultDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.TestResultDialog }))
);
const WizardDialog = lazy(() =>
  import('./components/dialogs/InspectDialogs').then((m) => ({ default: m.WizardDialog }))
);
const AboutDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.AboutDialog }))
);
const BenchmarkDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.BenchmarkDialog }))
);
const CompareDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.CompareDialog }))
);
const ConvertDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.ConvertDialog }))
);
const FormatsMatrixDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.FormatsMatrixDialog }))
);
const SettingsDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.SettingsDialog }))
);
const SplitDialog = lazy(() =>
  import('./components/dialogs/ToolsDialogs').then((m) => ({ default: m.SplitDialog }))
);
const BuildKitDialog = lazy(() =>
  import('./components/dialogs/BuildKitDialog').then((m) => ({ default: m.BuildKitDialog }))
);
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
import {
  buildEmptyWorkspace,
  buildInitialWorkspace,
  DEFAULT_FOLDER,
} from './engine/sampleWorkspace';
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
import {
  cloneWorkspaceTab,
  closeTabFromList,
  createWorkspaceTab,
  cycleTabId,
  getTabLocation,
  type WorkspaceTab,
} from './utils/workspaceTabs';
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
  LaunchIntent,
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
  | {
      type: 'password';
      targetArchivePath: string;
      errorMessage?: string;
      retryAction: 'open' | 'extract' | 'test' | 'comment' | 'protect' | 'view' | 'download';
      sourceOverride?: 'sample' | 'native';
      targetTabId?: string;
      extractOpts?: ExtractOptions;
      retryRow?: BrowserRowItem;
    }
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
  | { type: 'split'; targetArchivePath: string; archiveSize?: number }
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

  const [leftTabs, setLeftTabs] = useState<WorkspaceTab[]>(() => [
    createWorkspaceTab('tab-1', {
      source: 'sample',
      folderPath: DEFAULT_FOLDER,
      archivePath: undefined,
      archiveSubPath: '',
    }),
  ]);
  const [activeLeftTabId, setActiveLeftTabId] = useState('tab-1');
  const [dualPaneEnabled, setDualPaneEnabled] = useState(false);
  const [activePane, setActivePane] = useState<'left' | 'right'>('left');
  const [rightTab, setRightTab] = useState<WorkspaceTab>(() =>
    createWorkspaceTab('pane-right', {
      source: 'sample',
      folderPath: 'C:\\Users\\RJSP\\Downloads',
      archivePath: undefined,
      archiveSubPath: '',
    })
  );
  const nextTabCounterRef = useRef(2);

  const leftActiveTab = useMemo(
    () => leftTabs.find((t) => t.id === activeLeftTabId) ?? leftTabs[0],
    [leftTabs, activeLeftTabId]
  );
  const activeTab = activePane === 'right' && dualPaneEnabled ? rightTab : leftActiveTab;
  const history = activeTab.history;
  const historyIdx = activeTab.historyIdx;
  const location = getTabLocation(activeTab);
  const activeSource: 'sample' | 'native' = location.source ?? activeTab.source;
  const openArchiveInfo = activeTab.openArchiveInfo;
  const leftSelectedIds = useMemo(() => new Set(leftActiveTab.selectedIds), [leftActiveTab.selectedIds]);
  const rightSelectedIds = useMemo(() => new Set(rightTab.selectedIds), [rightTab.selectedIds]);
  const selectedIds = activePane === 'right' && dualPaneEnabled ? rightSelectedIds : leftSelectedIds;
  const quickFilter = activeTab.quickFilter;

  const [nativeDrives, setNativeDrives] = useState<NativeDriveInfo[]>([]);
  const [nativeQuickFolders, setNativeQuickFolders] = useState<NativeQuickFolder[]>([]);
  const [codecStatus, setCodecStatus] = useState<CodecStatus | null>(null);

  const [renamingKeyPath, setRenamingKeyPath] = useState<string | null>(null);
  const [inlineRenameValue, setInlineRenameValue] = useState('');

  const [passwordCache, setPasswordCache] = useState<Record<string, string>>({});
  const [sortColumn, setSortColumn] = useState<SortColumn>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);
  const [pendingAddPaths, setPendingAddPaths] = useState<string[] | null>(null);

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
  const nativeOpStartRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const workspaceReadyRef = useRef(false);
  const skipPersistRef = useRef(true);
  const skipBlurCommitRef = useRef(false);
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const launchIntentHandlerRef = useRef<(intent: LaunchIntent) => void>(() => {});

  const updateTabById = useCallback((tabId: string, updater: (prev: WorkspaceTab) => WorkspaceTab) => {
    if (tabId === 'pane-right') {
      setRightTab((prev) => updater(prev));
      return;
    }
    setLeftTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const updateActiveTab = useCallback(
    (updater: (prev: WorkspaceTab) => WorkspaceTab) => {
      updateTabById(activeTab.id, updater);
    },
    [activeTab.id, updateTabById]
  );

  const setOpenArchiveInfo = useCallback(
    (info: ArchiveInspectResult | null, targetTabId?: string) => {
      updateTabById(targetTabId ?? activeTab.id, (tab) => ({ ...tab, openArchiveInfo: info }));
    },
    [activeTab.id, updateTabById]
  );

  const setSelectedIds = useCallback(
    (next: Set<string>, targetTabId?: string) => {
      updateTabById(targetTabId ?? activeTab.id, (tab) => ({ ...tab, selectedIds: [...next] }));
    },
    [activeTab.id, updateTabById]
  );

  const setQuickFilter = useCallback(
    (val: string) => {
      updateActiveTab((tab) => ({ ...tab, quickFilter: val }));
    },
    [updateActiveTab]
  );

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4000);
  }, []);

  // Apply customizable dark grey accent preset immediately
  useEffect(() => {
    applyAccentPreset(prefs.accent);
  }, [prefs.accent]);

  // Load persisted IndexedDB workspace or start with a clean empty workspace on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await loadPersistedWorkspace();
        const initialNodes = saved && saved.length > 0 ? saved : buildEmptyWorkspace();
        if (!active) return;
        setNodes(initialNodes);
        workspaceReadyRef.current = true;
        setTimeout(() => {
          skipPersistRef.current = false;
        }, 500);
      } catch {
        if (active) {
          setNodes(buildEmptyWorkspace());
          workspaceReadyRef.current = true;
          setTimeout(() => {
            skipPersistRef.current = false;
          }, 500);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace changes automatically to IndexedDB during browser idle time
  useEffect(() => {
    if (!workspaceReadyRef.current || skipPersistRef.current || nodes.length === 0) return;
    let idleId: number | null = null;
    const timer = window.setTimeout(() => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(() => {
          void savePersistedWorkspace(nodes);
        }, { timeout: 1500 });
      } else {
        void savePersistedWorkspace(nodes);
      }
    }, 900);
    return () => {
      window.clearTimeout(timer);
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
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

  const refreshNativeDir = useCallback(
    async (dirPath: string, targetTabId?: string, preselectName?: string) => {
      if (!window.rjspDesktop?.readDir) return;
      const tid = targetTabId ?? activeTab.id;
      try {
        const list = await window.rjspDesktop.readDir(dirPath);
        updateTabById(tid, (tab) => {
          const matched = preselectName
            ? list.find((item) => item.name.toLowerCase() === preselectName.toLowerCase())
            : undefined;
          return {
            ...tab,
            nativeDirItems: list,
            selectedIds: matched ? [matched.id] : tab.selectedIds,
          };
        });
      } catch (err) {
        flashNotice(err instanceof Error ? err.message : `Unable to open ${dirPath}`);
      }
    },
    [activeTab.id, flashNotice, updateTabById]
  );

  // Sync left active tab native directory when browsing real Windows folders
  const leftLocation = getTabLocation(leftActiveTab);
  const leftSource = leftLocation.source ?? leftActiveTab.source;
  useEffect(() => {
    if (leftSource === 'native' && !leftLocation.archivePath) {
      void refreshNativeDir(leftLocation.folderPath, leftActiveTab.id);
    }
  }, [leftActiveTab.id, leftLocation.archivePath, leftLocation.folderPath, leftSource, refreshNativeDir]);

  // Sync right pane native directory when Dual Pane is enabled
  const rightLocation = getTabLocation(rightTab);
  const rightSource = rightLocation.source ?? rightTab.source;
  useEffect(() => {
    if (dualPaneEnabled && rightSource === 'native' && !rightLocation.archivePath) {
      void refreshNativeDir(rightLocation.folderPath, rightTab.id);
    }
  }, [dualPaneEnabled, refreshNativeDir, rightLocation.archivePath, rightLocation.folderPath, rightSource, rightTab.id]);

  // Subscribe to live 7-Zip/native progress events & Windows Explorer launch intents
  useEffect(() => {
    if (!isNativeDesktop) return;
    const unsubProgress = window.rjspDesktop?.onNativeProgress?.((payload) => {
      setProgress((prev) => {
        if (!prev) return prev;
        const pct = Math.max(prev.percent, Math.min(100, payload.percent));
        const started = nativeOpStartRef.current || performance.now();
        const elapsedMs = Math.max(1, performance.now() - started);
        const etaMs =
          pct >= 4 && pct < 100 && elapsedMs >= 250
            ? Math.round((elapsedMs * (100 - pct)) / pct)
            : 0;
        const fileName = payload.currentFile || prev.currentFile;
        return {
          ...prev,
          percent: pct,
          elapsedMs,
          etaMs,
          currentFile: fileName,
          statusText:
            payload.stage === 'create'
              ? `Compressing: ${fileName}`
              : `Extracting: ${fileName}`,
        };
      });
    });

    const unsubIntent = window.rjspDesktop?.onLaunchIntent?.((intent) => {
      launchIntentHandlerRef.current(intent);
    });

    window.rjspDesktop?.getLaunchIntent?.().then((intent) => {
      if (intent) {
        launchIntentHandlerRef.current(intent);
      }
    }).catch(() => {});

    return () => {
      unsubProgress?.();
      unsubIntent?.();
    };
  }, [isNativeDesktop]);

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
    (next: ActiveLocation, targetTabId?: string) => {
      const tid = targetTabId ?? activeTab.id;
      updateTabById(tid, (tab) => {
        const src = next.source ?? tab.source;
        const normalized: ActiveLocation = {
          ...next,
          source: src,
        };
        const sliced = tab.history.slice(0, tab.historyIdx + 1);
        sliced.push(normalized);
        return {
          ...tab,
          source: src,
          history: sliced,
          historyIdx: sliced.length - 1,
          openArchiveInfo: normalized.archivePath ? tab.openArchiveInfo : null,
          selectedIds: [],
          quickFilter: '',
        };
      });
      setRenamingKeyPath(null);
    },
    [activeTab.id, updateTabById]
  );

  const upsertNodes = useCallback((newNodes: VfsNode[]) => {
    if (newNodes.length === 0) return;
    setNodes((prev) => {
      const copy = [...prev];
      const indexMap = new Map<string, number>();
      for (let i = 0; i < copy.length; i++) {
        indexMap.set(copy[i].path.toLowerCase(), i);
      }
      for (const node of newNodes) {
        const key = node.path.toLowerCase();
        const existingIdx = indexMap.get(key);
        if (existingIdx !== undefined) {
          copy[existingIdx] = node;
        } else {
          indexMap.set(key, copy.length);
          copy.push(node);
        }
      }
      return copy;
    });
  }, []);

  const upsertNode = useCallback((newNode: VfsNode) => {
    upsertNodes([newNode]);
  }, [upsertNodes]);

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
    async (
      archivePath: string,
      pwOverride?: string,
      sourceOverride?: 'sample' | 'native',
      targetTabId?: string
    ): Promise<boolean> => {
      const tid = targetTabId ?? activeTab.id;
      const src = sourceOverride ?? activeSource;
      const pw = pwOverride ?? passwordCache[archivePath];

      if (src === 'native') {
        if (!window.rjspDesktop?.inspectArchiveNative) return false;
        try {
          const nativeRes = await window.rjspDesktop.inspectArchiveNative(archivePath, pw, {
            requirePassword: true,
          });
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
          setOpenArchiveInfo(info, tid);
          if (pwOverride) {
            setPasswordCache((prev) => ({ ...prev, [archivePath]: pwOverride }));
          }
          navigate(
            {
              source: 'native',
              folderPath: getParentWindowsPath(archivePath),
              archivePath,
              archiveSubPath: '',
            },
            tid
          );
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to inspect native archive.';
          if (/password/i.test(msg)) {
            setModal({
              type: 'password',
              targetArchivePath: archivePath,
              errorMessage: pw ? msg : undefined,
              retryAction: 'open',
              sourceOverride: 'native',
              targetTabId: tid,
            });
          } else {
            setModal({
              type: 'notice',
              title: 'Cannot Open Archive',
              message: msg,
            });
          }
          return false;
        }
      }

      const node = nodeByPath.get(archivePath);
      if (!node || !node.data) return false;
      try {
        const info = await inspectArchive(node.name, node.data, pw, { requirePassword: true });
        setOpenArchiveInfo(info, tid);
        if (pwOverride) {
          setPasswordCache((prev) => ({ ...prev, [archivePath]: pwOverride }));
        }
        navigate(
          {
            source: 'sample',
            folderPath: node.parentPath,
            archivePath: node.path,
            archiveSubPath: '',
          },
          tid
        );
        setPrefs((prev) => {
          const updated: AppPreferences = {
            ...prev,
            recentPaths: [node.path, ...prev.recentPaths.filter((p) => p !== node.path)].slice(0, 8),
          };
          savePreferences(updated);
          return updated;
        });
        return true;
      } catch (err) {
        if (err instanceof UnsupportedCodecError && window.rjspDesktop?.inspectBufferNative) {
          try {
            const nativeRes = await window.rjspDesktop.inspectBufferNative(node.name, node.data, pw, {
              requirePassword: true,
            });
            const det = detectArchiveFormat(node.name, node.data);
            setOpenArchiveInfo(
              {
                format: det,
                entries: nativeRes.entries,
                comment: nativeRes.comment || '',
                encrypted: Boolean(nativeRes.encrypted),
                filenamesHidden: Boolean(nativeRes.filenamesHidden),
                totalSize: nativeRes.totalSize,
                totalPackedSize: nativeRes.totalPackedSize,
                solid: Boolean(nativeRes.solid),
                methodSummary: nativeRes.methodSummary || det.spec.label,
              },
              tid
            );
            if (pwOverride) {
              setPasswordCache((prev) => ({ ...prev, [archivePath]: pwOverride }));
            }
            navigate(
              {
                source: 'sample',
                folderPath: node.parentPath,
                archivePath: node.path,
                archiveSubPath: '',
              },
              tid
            );
            return true;
          } catch (nativeErr) {
            const nativeMsg = nativeErr instanceof Error ? nativeErr.message : String(nativeErr || '');
            if (/password/i.test(nativeMsg)) {
              setModal({
                type: 'password',
                targetArchivePath: archivePath,
                errorMessage: pw ? nativeMsg : undefined,
                retryAction: 'open',
                sourceOverride: 'sample',
                targetTabId: tid,
              });
              return false;
            }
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
            errorMessage: err.code === 'INVALID_PASSWORD' || pw ? err.message : undefined,
            retryAction: 'open',
            sourceOverride: 'sample',
            targetTabId: tid,
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Cannot Open Archive',
            message: err instanceof Error ? err.message : 'The archive appears damaged or unsupported.',
          });
        }
        return false;
      }
    },
    [activeSource, activeTab.id, navigate, nodeByPath, passwordCache, setOpenArchiveInfo]
  );

  // Refresh open archive metadata if user modified its bytes
  const reloadOpenArchive = useCallback(
    async (archivePath: string, bytes: Uint8Array, pw?: string, targetTabId?: string) => {
      const node = nodeByPath.get(archivePath);
      const name = node?.name ?? archivePath.split('\\').pop() ?? 'Archive.zip';
      const info = await inspectArchive(name, bytes, pw ?? passwordCache[archivePath]);
      setOpenArchiveInfo(info, targetTabId);
    },
    [nodeByPath, passwordCache, setOpenArchiveInfo]
  );

  // Compute sorted/filtered rows for any tab (supports Left Tabs + Right Dual-Pane)
  const buildTabRows = useCallback(
    (tab: WorkspaceTab): BrowserRowItem[] => {
      const loc = getTabLocation(tab);
      const src = loc.source ?? tab.source;
      let raw: BrowserRowItem[] = [];
      if (loc.archivePath && tab.openArchiveInfo) {
        const entries = listDirectChildren(tab.openArchiveInfo.entries, loc.archiveSubPath);
        raw = entries.map((e) => ({
          id: e.id || `entry:${e.path}`,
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
      } else if (src === 'native') {
        raw = tab.nativeDirItems.map((n) => ({
          id: n.id || `disk:${n.path}`,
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
        const folderLower = loc.folderPath.replace(/\\+$/, '').toLowerCase();
        raw = nodes
          .filter((n) => n.parentPath.replace(/\\+$/, '').toLowerCase() === folderLower)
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

      const q = tab.quickFilter.trim().toLowerCase();
      const filtered = q
        ? raw.filter((r) => r.name.toLowerCase().includes(q) || r.type.toLowerCase().includes(q))
        : raw;
      return sortRows(filtered, sortColumn, sortDirection);
    },
    [nodes, sortColumn, sortDirection]
  );

  const leftCurrentRows = useMemo(() => buildTabRows(leftActiveTab), [buildTabRows, leftActiveTab]);
  const rightCurrentRows = useMemo(
    () => (dualPaneEnabled ? buildTabRows(rightTab) : []),
    [buildTabRows, dualPaneEnabled, rightTab]
  );
  const currentRows = activePane === 'right' && dualPaneEnabled ? rightCurrentRows : leftCurrentRows;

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

  const handleUpForTab = useCallback(
    (tab: WorkspaceTab) => {
      const loc = getTabLocation(tab);
      if (loc.archivePath) {
        if (loc.archiveSubPath) {
          const parts = loc.archiveSubPath.split('/').filter(Boolean);
          parts.pop();
          navigate({ ...loc, archiveSubPath: parts.join('/') }, tab.id);
        } else {
          setOpenArchiveInfo(null, tab.id);
          navigate(
            { source: loc.source ?? tab.source, folderPath: loc.folderPath, archivePath: undefined, archiveSubPath: '' },
            tab.id
          );
        }
        return;
      }
      const parent = getParentWindowsPath(loc.folderPath);
      if (parent !== loc.folderPath) {
        navigate({ source: loc.source ?? tab.source, folderPath: parent, archivePath: undefined, archiveSubPath: '' }, tab.id);
      }
    },
    [navigate, setOpenArchiveInfo]
  );

  const handleUp = useCallback(() => handleUpForTab(activeTab), [activeTab, handleUpForTab]);

  const handleBack = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    const target = history[nextIdx];
    updateActiveTab((tab) => ({
      ...tab,
      historyIdx: nextIdx,
      source: target.source ?? tab.source,
      selectedIds: [],
      openArchiveInfo: target.archivePath ? tab.openArchiveInfo : null,
    }));
  };

  const handleForward = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    const target = history[nextIdx];
    const targetTabId = activeTab.id;
    updateActiveTab((tab) => ({
      ...tab,
      historyIdx: nextIdx,
      source: target.source ?? tab.source,
      selectedIds: [],
      openArchiveInfo: target.archivePath ? tab.openArchiveInfo : null,
    }));
    if (target.archivePath) {
      if (target.source === 'native' && window.rjspDesktop?.inspectArchiveNative) {
        window.rjspDesktop
          .inspectArchiveNative(target.archivePath, passwordCache[target.archivePath], {
            requirePassword: true,
          })
          .then((nativeRes) => {
            const det = detectArchiveFormat(target.archivePath!);
            setOpenArchiveInfo(
              {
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
              },
              targetTabId
            );
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : '';
            if (/password/i.test(msg)) {
              setModal({
                type: 'password',
                targetArchivePath: target.archivePath!,
                errorMessage: passwordCache[target.archivePath!] ? msg : undefined,
                retryAction: 'open',
                sourceOverride: 'native',
                targetTabId,
              });
            }
          });
        return;
      }
      const node = nodeByPath.get(target.archivePath);
      if (node?.data) {
        inspectArchive(node.name, node.data, passwordCache[node.path], { requirePassword: true })
          .then((info) => setOpenArchiveInfo(info, targetTabId))
          .catch((err) => {
            if (err instanceof ArchivePasswordError) {
              setModal({
                type: 'password',
                targetArchivePath: target.archivePath!,
                errorMessage: err.code === 'INVALID_PASSWORD' ? err.message : undefined,
                retryAction: 'open',
                sourceOverride: 'sample',
                targetTabId,
              });
            }
          });
      }
    }
  };

  // Real file viewer (inside archive or loose VFS file)
  const handleViewRow = useCallback(
    async (row?: BrowserRowItem, pwOverride?: string): Promise<boolean> => {
      const target = row ?? selectedRows[0];
      if (!target) return false;
      if (target.isDirectory) {
        if (location.archivePath) {
          navigate({ ...location, archiveSubPath: target.keyPath });
        } else {
          navigate({ folderPath: target.keyPath, archivePath: undefined, archiveSubPath: '' });
        }
        return true;
      }

      const pw = pwOverride ?? (location.archivePath ? passwordCache[location.archivePath] : undefined);
      try {
        let data: Uint8Array;
        if (location.archivePath) {
          if (activeSource === 'native' && window.rjspDesktop?.extractEntryBytesNative) {
            const rawBuf = await window.rjspDesktop.extractEntryBytesNative(
              location.archivePath,
              target.keyPath,
              pw
            );
            data = new Uint8Array(rawBuf);
          } else if (activeArchiveNode?.data) {
            data = await extractArchiveEntry(
              activeArchiveNode.name,
              activeArchiveNode.data,
              target.keyPath,
              pw
            );
          } else {
            return false;
          }
        } else if (activeSource === 'native' && window.rjspDesktop?.readFileBytes) {
          const rawBuf = await window.rjspDesktop.readFileBytes(target.keyPath);
          data = new Uint8Array(rawBuf);
        } else {
          const node = nodeByPath.get(target.keyPath);
          if (!node?.data) return false;
          data = node.data;
        }

        if (pwOverride && location.archivePath) {
          setPasswordCache((prev) => ({ ...prev, [location.archivePath!]: pwOverride }));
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
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to read file contents.';
        if (
          location.archivePath &&
          (err instanceof ArchivePasswordError || /password/i.test(msg))
        ) {
          setModal({
            type: 'password',
            targetArchivePath: location.archivePath,
            errorMessage: pw ? msg : undefined,
            retryAction: 'view',
            sourceOverride: activeSource,
            retryRow: target,
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Cannot Preview File',
            message: msg,
          });
        }
        return false;
      }
    },
    [activeArchiveNode, activeSource, location, navigate, nodeByPath, passwordCache, selectedRows]
  );

  const handleOpenRow = useCallback(
    (row: BrowserRowItem, targetTab?: WorkspaceTab) => {
      const tab = targetTab ?? activeTab;
      const loc = getTabLocation(tab);
      const src = loc.source ?? tab.source;
      if (row.isDirectory) {
        if (loc.archivePath) {
          navigate({ ...loc, archiveSubPath: row.keyPath }, tab.id);
        } else {
          navigate({ source: src, folderPath: row.keyPath, archivePath: undefined, archiveSubPath: '' }, tab.id);
        }
        return;
      }
      if (!loc.archivePath && row.isArchive) {
        void openArchive(row.keyPath, undefined, src, tab.id);
        return;
      }
      void handleViewRow(row);
    },
    [activeTab, handleViewRow, navigate, openArchive]
  );

  // Import real local files via picker or drag & drop (into active pane or dropped target pane)
  const importFileList = useCallback(
    async (files: FileList | File[], targetTabOverride?: WorkspaceTab) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const targetTab = targetTabOverride ?? activeTab;
      const targetLoc = getTabLocation(targetTab);
      const targetSrc = targetLoc.source ?? targetTab.source;
      const targetArchive =
        targetSrc === 'sample' && targetLoc.archivePath ? nodeByPath.get(targetLoc.archivePath) : undefined;
      const targetCanWrite = targetArchive
        ? ['zip', 'zipx', 'jar', 'apk', 'epub', 'war', 'ear'].includes(
            detectArchiveFormat(targetArchive.name, targetArchive.data).spec.id
          )
        : false;

      // If inside a writable archive, add dropped files straight into it
      if (targetLoc.archivePath && targetArchive?.data && targetCanWrite) {
        const added: ArchiveInputFile[] = [];
        for (const f of list) {
          const buf = new Uint8Array(await f.arrayBuffer());
          const entryPath = targetLoc.archiveSubPath
            ? `${targetLoc.archiveSubPath}/${f.name}`
            : f.name;
          added.push({ path: entryPath, data: buf, modified: f.lastModified });
        }
        try {
          const rebuilt = await rebuildZipArchive(targetArchive.name, targetArchive.data, {
            existingPassword: passwordCache[targetArchive.path],
            addFiles: added,
          });
          upsertNode({
            ...targetArchive,
            data: rebuilt,
            size: rebuilt.length,
            packedSize: rebuilt.length,
            crc32: crc32Hex(rebuilt),
            modified: Date.now(),
          });
          await reloadOpenArchive(targetArchive.path, rebuilt, undefined, targetTab.id);
          flashNotice(`Added ${added.length} file${added.length === 1 ? '' : 's'} to ${targetArchive.name}`);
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
      if (targetSrc === 'native' && !targetLoc.archivePath && window.rjspDesktop?.writeFileBytes) {
        let openedSingleArchive: string | null = null;
        try {
          for (const f of list) {
            const buf = new Uint8Array(await f.arrayBuffer());
            const targetPath = joinWindowsPath(targetLoc.folderPath, f.name);
            await window.rjspDesktop.writeFileBytes(targetPath, buf);
            if (list.length === 1 && isArchiveFilename(f.name)) openedSingleArchive = targetPath;
          }
          await refreshNativeDir(targetLoc.folderPath, targetTab.id);
          flashNotice(`Copied ${list.length} item${list.length === 1 ? '' : 's'} to ${targetLoc.folderPath}`);
          if (openedSingleArchive) {
            setTimeout(() => void openArchive(openedSingleArchive!, undefined, 'native', targetTab.id), 60);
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

      // Otherwise import into current virtual Windows folder in one batched state update
      let openedSingleArchive: string | null = null;
      const importedNodes: VfsNode[] = [];
      let lastYieldAt = performance.now();
      for (const f of list) {
        const buf = new Uint8Array(await f.arrayBuffer());
        const isArc = isArchiveFilename(f.name);
        const det = isArc ? detectArchiveFormat(f.name, buf) : undefined;
        const targetPath = joinWindowsPath(targetLoc.folderPath, f.name);
        importedNodes.push({
          id: `vfs:${targetPath}`,
          name: f.name,
          path: targetPath,
          parentPath: targetLoc.folderPath,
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
        if (performance.now() - lastYieldAt > 16) {
          lastYieldAt = performance.now();
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      upsertNodes(importedNodes);
      flashNotice(`Imported ${list.length} item${list.length === 1 ? '' : 's'}`);
      if (openedSingleArchive) {
        setTimeout(() => void openArchive(openedSingleArchive!, undefined, 'sample', targetTab.id), 60);
      }
    },
    [
      activeTab,
      flashNotice,
      nodeByPath,
      openArchive,
      passwordCache,
      refreshNativeDir,
      reloadOpenArchive,
      upsertNode,
      upsertNodes,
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

  const getArchiveStem = (name: string): string => {
    const cleaned = (name.trim() || 'Archive').replace(/[<>:"/\\|?*]/g, '_');
    const knownSuffix = /\.(tar\.gz|tar\.bz2|tar\.xz|tar\.zst|tgz|tbz2|tbz|txz|tzst|zip|zipx|rar|7z|tar|gz|gzip|bz2|xz|zst|lz4|br|cab|iso|wim|arj|lzh|apk|jar|epub)$/i;
    const stripped = cleaned.replace(knownSuffix, '');
    return stripped || cleaned;
  };

  // Create archive handler (shared JS engine + native 7z/zstd/xz codecs)
  const ensureTargetFilename = (rawName: string, format: AnyTargetFormat): string => {
    const cleaned = (rawName.trim() || 'Archive').replace(/[<>:"/\\|?*]/g, '_');
    const ext = format === 'tgz' ? 'tar.gz' : format === 'tzst' ? 'tar.zst' : format === 'txz' ? 'tar.xz' : format;
    const knownSuffix = /\.(zip|tar\.gz|tgz|tar|gz|7z|tar\.zst|tzst|tar\.xz|txz|zst|xz|bz2|lz4|br)$/i;
    return knownSuffix.test(cleaned)
      ? cleaned.replace(knownSuffix, `.${ext}`)
      : `${cleaned}.${ext}`;
  };

  const handleQuickCompress = async (
    rowOrPaths: BrowserRowItem | string[],
    format: 'zip' | '7z',
    sourceOverride?: 'sample' | 'native'
  ) => {
    const isArray = Array.isArray(rowOrPaths);
    const src = sourceOverride ?? activeSource;
    const rawName = isArray
      ? rowOrPaths.length === 1
        ? rowOrPaths[0].split(/[\\/]/).pop() ?? 'Archive'
        : 'Archive'
      : rowOrPaths.name;
    const stem = isArray && rowOrPaths.length > 1
      ? 'Archive'
      : !isArray && rowOrPaths.isDirectory
        ? rawName
        : rawName.replace(/\.[^.]+$/, '') || rawName;
    const outName = ensureTargetFilename(stem, format);

    if (src === 'native' && window.rjspDesktop?.createArchiveNative) {
      const sourcePaths = isArray
        ? rowOrPaths
        : selectedRows.length > 1 && selectedRows.some((s) => s.keyPath === rowOrPaths.keyPath)
          ? selectedRows.map((s) => s.keyPath)
          : [rowOrPaths.keyPath];
      const destFolder = isArray ? getParentWindowsPath(sourcePaths[0]) : location.folderPath;
      const destArchivePath = joinWindowsPath(destFolder, outName);
      nativeOpStartRef.current = performance.now();
      setProgress({
        operation: `Creating ${outName}`,
        currentFile: sourcePaths[0].split(/[\\/]/).pop() ?? outName,
        processedFiles: 0,
        totalFiles: sourcePaths.length,
        processedBytes: 0,
        totalBytes: 1,
        percent: 5,
        speedBytesPerSec: 0,
        elapsedMs: 1,
        etaMs: 0,
        paused: false,
        statusText: `Compressing to ${outName}...`,
      });
      try {
        const res = await window.rjspDesktop.createArchiveNative({
          sourcePaths,
          destArchivePath,
          format,
          compressionLevel: prefs.defaultCompressionLevel,
          solid: format === '7z',
        });
        setProgress(null);
        await refreshNativeDir(destFolder);
        flashNotice(`Created ${outName} via ${res.engine}`);
      } catch (err) {
        setProgress(null);
        setModal({
          type: 'notice',
          title: 'Quick Compress Failed',
          message: err instanceof Error ? err.message : 'Unable to create archive.',
        });
      }
      return;
    }

    await handleCreateArchive({
      name: stem,
      format,
      method: format === '7z' ? 'LZMA2' : 'Deflate',
      compressionLevel: prefs.defaultCompressionLevel,
      solid: format === '7z',
      encryptionType: 'aes-256',
      preservePaths: true,
      preserveTimestamps: true,
    });
  };

  const handleCreateArchive = async (opts: CreateArchiveOptions) => {
    const launchTargets = pendingAddPaths;
    setPendingAddPaths(null);
    setModal({ type: 'none' });

    const useNative =
      (activeSource === 'native' || (launchTargets && launchTargets.length > 0)) &&
      Boolean(window.rjspDesktop?.createArchiveNative);

    if (useNative && window.rjspDesktop?.createArchiveNative) {
      const queue = selectedRows.length > 0 ? selectedRows : currentRows.filter((r) => !r.isArchive);
      const sourcePaths =
        launchTargets && launchTargets.length > 0 ? launchTargets : queue.map((r) => r.keyPath);
      if (sourcePaths.length === 0) {
        setModal({
          type: 'notice',
          title: 'Select Files to Archive',
          message: 'Select at least one file or folder in the current Windows directory first.',
        });
        return;
      }
      const targetFilename = ensureTargetFilename(opts.name, opts.format);
      const destFolder =
        launchTargets && launchTargets.length > 0
          ? getParentWindowsPath(launchTargets[0])
          : location.folderPath;
      const destArchivePath = joinWindowsPath(destFolder, targetFilename);
      nativeOpStartRef.current = performance.now();
      setProgress({
        operation: `Creating ${targetFilename}`,
        currentFile: sourcePaths[0].split('\\').pop() ?? targetFilename,
        processedFiles: 0,
        totalFiles: sourcePaths.length,
        processedBytes: 0,
        totalBytes: 1,
        percent: 5,
        speedBytesPerSec: 0,
        elapsedMs: 1,
        etaMs: 0,
        paused: false,
        statusText: `Compressing to ${targetFilename}...`,
      });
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
        setProgress(null);
        await refreshNativeDir(destFolder);
        if (opts.password) {
          setPasswordCache((prev) => ({ ...prev, [destArchivePath]: opts.password! }));
        }
        flashNotice(`Created ${targetFilename} via ${res.engine}`);
      } catch (err) {
        setProgress(null);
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
        const now = Date.now();
        upsertNodes(
          parts.map((p) => {
            const full = joinWindowsPath(location.folderPath, p.name);
            return {
              id: `vfs:${full}`,
              name: p.name,
              path: full,
              parentPath: location.folderPath,
              isDirectory: false,
              size: p.data.length,
              packedSize: p.data.length,
              type: `Volume Part ${p.index}/${p.total}`,
              modified: now,
              crc32: crc32Hex(p.data),
              isArchive: false,
              isVolumePart: true,
              volumeGroup: built.filename,
              volumeIndex: p.index,
              volumeTotal: p.total,
              data: p.data,
            };
          })
        );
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
  const handleExtractArchive = async (
    targetArchivePath: string,
    opts: ExtractOptions,
    sourceOverride?: 'sample' | 'native'
  ) => {
    setModal({ type: 'none' });
    const src = sourceOverride ?? activeSource;
    const pw = opts.password ?? passwordCache[targetArchivePath];
    const selectedPaths =
      opts.selectedOnly && location.archivePath === targetArchivePath && selectedRows.length > 0
        ? new Set(selectedRows.map((r) => r.keyPath))
        : undefined;

    if (src === 'native' && window.rjspDesktop?.extractArchiveNative) {
      const archiveName = targetArchivePath.split('\\').pop() ?? targetArchivePath;
      nativeOpStartRef.current = performance.now();
      setProgress({
        operation: `Extracting ${archiveName}`,
        currentFile: archiveName,
        processedFiles: 0,
        totalFiles: selectedPaths?.size ?? 1,
        processedBytes: 0,
        totalBytes: 1,
        percent: 4,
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
            errorMessage: pw ? msg : undefined,
            retryAction: 'extract',
            sourceOverride: 'native',
            extractOpts: opts,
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
      const existingPathsSet = new Set(nodes.map((n) => n.path.toLowerCase()));
      const folderNodesToCreate: VfsNode[] = [];
      const queueMissingFolders = (folderPath: string) => {
        const clean = folderPath.replace(/\//g, '\\').replace(/\\+$/, '');
        const parts = clean.split('\\').filter(Boolean);
        if (parts.length <= 1) return;
        let parent = `${parts[0]}\\`;
        for (let i = 1; i < parts.length; i++) {
          const cur = i === 1 ? `${parent}${parts[1]}` : `${parent}\\${parts[i]}`;
          const lower = cur.toLowerCase();
          if (!existingPathsSet.has(lower)) {
            existingPathsSet.add(lower);
            folderNodesToCreate.push({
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
          }
          parent = cur;
        }
      };

      queueMissingFolders(destRoot);

      const totalBytes = files.reduce((s, f) => s + f.data.length, 0) || 1;
      let processedBytes = 0;
      let lastProgressAt = 0;
      let lastYieldAt = performance.now();
      const extractedNodes: VfsNode[] = [];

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

        const now = performance.now();
        if (i === files.length - 1 || now - lastProgressAt >= 50) {
          lastProgressAt = now;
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
        }

        const relWindows = opts.preserveFolders
          ? f.path.replace(/\//g, '\\')
          : f.path.split('/').pop() ?? f.path;
        const targetFull = joinWindowsPath(destRoot, relWindows);
        const parentDir = getParentWindowsPath(targetFull);
        queueMissingFolders(parentDir);

        if (f.isDirectory) {
          queueMissingFolders(targetFull);
        } else {
          let finalName = targetFull.split('\\').pop() ?? f.path;
          let finalPath = targetFull;
          const exists = existingPathsSet.has(targetFull.toLowerCase());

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

          existingPathsSet.add(finalPath.toLowerCase());
          extractedNodes.push({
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

        // Yield gently to keep UI 100% responsive without arbitrary 45ms per-file lag
        if (performance.now() - lastYieldAt > 16) {
          lastYieldAt = performance.now();
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (folderNodesToCreate.length > 0 || extractedNodes.length > 0) {
        upsertNodes([...folderNodesToCreate, ...extractedNodes]);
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
      const errMsg = err instanceof Error ? err.message : 'Unable to extract archive.';
      if (err instanceof ArchivePasswordError || /password/i.test(errMsg)) {
        setModal({
          type: 'password',
          targetArchivePath,
          errorMessage: pw ? errMsg : undefined,
          retryAction: 'extract',
          sourceOverride: 'sample',
          extractOpts: opts,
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
          message: errMsg,
        });
      }
    }
  };

  // Integrity test handler
  const handleTestArchive = async (
    targetArchivePath?: string,
    pwOverride?: string,
    sourceOverride?: 'sample' | 'native'
  ) => {
    const path = targetArchivePath ?? selectedArchivePath;
    if (!path) return;
    const src = sourceOverride ?? activeSource;
    const pw = pwOverride ?? passwordCache[path];

    if (src === 'native' && window.rjspDesktop?.testArchiveNative) {
      try {
        const res = await window.rjspDesktop.testArchiveNative(path, pw);
        if (pwOverride) {
          setPasswordCache((prev) => ({ ...prev, [path]: pwOverride }));
        }
        setModal({ type: 'test', result: res });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Integrity test encountered an error.';
        if (/password/i.test(msg)) {
          setModal({
            type: 'password',
            targetArchivePath: path,
            errorMessage: pw ? msg : undefined,
            retryAction: 'test',
            sourceOverride: 'native',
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
      const res = await testArchiveIntegrity(node.name, node.data, pw);
      if (pwOverride && res.files.every((f) => f.status !== 'encrypted')) {
        setPasswordCache((prev) => ({ ...prev, [path]: pwOverride }));
      }
      if (res.files.some((f) => f.status === 'encrypted')) {
        setModal({
          type: 'password',
          targetArchivePath: path,
          errorMessage: pw ? 'Incorrect password for this encrypted archive.' : undefined,
          retryAction: 'test',
          sourceOverride: 'sample',
        });
        return;
      }
      setModal({ type: 'test', result: res });
    } catch (err) {
      if (err instanceof ArchivePasswordError) {
        setModal({
          type: 'password',
          targetArchivePath: path,
          errorMessage: pw ? err.message : undefined,
          retryAction: 'test',
          sourceOverride: 'sample',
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

  // Open Protect / Encryption dialog (supports Sample ZIP + Native ZIP/ZIPX/7Z)
  const handleOpenProtect = () => {
    const path = selectedArchivePath;
    if (!path) return;
    if (activeSource === 'native') {
      const name = path.split(/[\\/]/).pop() ?? path;
      const det = detectArchiveFormat(name);
      if (!['zip', 'zipx', '7z'].includes(det.spec.id)) {
        setModal({
          type: 'notice',
          title: 'Encryption Not Available',
          message: `${det.spec.label} does not support in-place encryption updates. Convert to .7Z or .ZIP first to protect with AES-256.`,
        });
        return;
      }
      const enc = Boolean(location.archivePath === path && openArchiveInfo?.encrypted);
      setModal({ type: 'protect', targetArchivePath: path, encrypted: enc });
      return;
    }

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

  // Merge selected .part volumes (Sample VFS + Native Windows disk)
  const handleMergeVolumes = async () => {
    if (activeSource === 'native' && window.rjspDesktop?.mergeVolumesNative) {
      const partPaths = selectedRows
        .filter((r) => /\.part\d+$/i.test(r.name))
        .map((r) => r.keyPath);
      if (partPaths.length < 2) {
        setModal({
          type: 'notice',
          title: 'Select Volume Parts',
          message: 'Select two or more .part1 / .part2 files to merge back into a single archive.',
        });
        return;
      }
      try {
        const res = await window.rjspDesktop.mergeVolumesNative({ partPaths });
        await refreshNativeDir(location.folderPath);
        flashNotice(`Merged ${partPaths.length} volumes into ${res.filename}`);
      } catch (err) {
        setModal({
          type: 'notice',
          title: 'Merge Failed',
          message: err instanceof Error ? err.message : 'Unable to merge selected volume parts.',
        });
      }
      return;
    }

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
  const handleDownloadSelected = async (row?: BrowserRowItem, pwOverride?: string): Promise<boolean> => {
    const target = row ?? selectedRows[0];
    if (!target || target.isDirectory) return false;
    if (location.archivePath) {
      const pw = pwOverride ?? passwordCache[location.archivePath];
      try {
        let bytes: Uint8Array | undefined;
        if (activeSource === 'native' && window.rjspDesktop?.extractEntryBytesNative) {
          const raw = await window.rjspDesktop.extractEntryBytesNative(
            location.archivePath,
            target.keyPath,
            pw
          );
          bytes = new Uint8Array(raw);
        } else if (activeArchiveNode?.data) {
          bytes = await extractArchiveEntry(
            activeArchiveNode.name,
            activeArchiveNode.data,
            target.keyPath,
            pw
          );
        }
        if (bytes) {
          if (pwOverride) {
            setPasswordCache((prev) => ({ ...prev, [location.archivePath!]: pwOverride }));
          }
          triggerBrowserDownload(target.name, bytes);
          flashNotice(`Downloaded ${target.name}`);
          return true;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to decrypt entry.';
        if (err instanceof ArchivePasswordError || /password/i.test(msg)) {
          setModal({
            type: 'password',
            targetArchivePath: location.archivePath,
            errorMessage: pw ? msg : undefined,
            retryAction: 'download',
            sourceOverride: activeSource,
            retryRow: target,
          });
        } else {
          setModal({
            type: 'notice',
            title: 'Download Failed',
            message: msg,
          });
        }
      }
      return false;
    }
    if (activeSource === 'native' && window.rjspDesktop?.readFileBytes) {
      try {
        const raw = await window.rjspDesktop.readFileBytes(target.keyPath);
        triggerBrowserDownload(target.name, new Uint8Array(raw));
        flashNotice(`Downloaded ${target.name}`);
        return true;
      } catch {
        flashNotice(`Unable to read ${target.name}`);
      }
      return false;
    }
    const node = nodeByPath.get(target.keyPath);
    if (node?.data) {
      triggerBrowserDownload(node.name, node.data);
      flashNotice(`Downloaded ${node.name}`);
      return true;
    }
    return false;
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
    const fresh = buildEmptyWorkspace();
    setNodes(fresh);
    setOpenArchiveInfo(null);
    navigate({ source: 'sample', folderPath: DEFAULT_FOLDER, archivePath: undefined, archiveSubPath: '' });
    setModal({ type: 'none' });
    flashNotice('Cleared workspace to empty state');
  }, [flashNotice, navigate, setOpenArchiveInfo]);

  const handleLoadSampleWorkspace = useCallback(async () => {
    await clearPersistedWorkspace();
    const sample = await buildInitialWorkspace();
    setNodes(sample);
    setOpenArchiveInfo(null);
    navigate({ source: 'sample', folderPath: DEFAULT_FOLDER, archivePath: undefined, archiveSubPath: '' });
    setModal({ type: 'none' });
    flashNotice('Loaded sample demo archives');
  }, [flashNotice, navigate, setOpenArchiveInfo]);

  // Rename dialog confirm fallback
  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modal.type !== 'rename') return;
    const ok = await performRename(modal.targetKey, modal.currentName, renameDraft, modal.insideArchive);
    if (ok) setModal({ type: 'none' });
  };

  // Multi-Tab & Dual-Pane actions
  const handleNewTab = useCallback(() => {
    const newId = `tab-${nextTabCounterRef.current++}`;
    const cloned = cloneWorkspaceTab(leftActiveTab, newId);
    setLeftTabs((prev) => [...prev, cloned]);
    setActiveLeftTabId(newId);
    setActivePane('left');
  }, [leftActiveTab]);

  const handleCloseTab = useCallback(
    (closingId: string) => {
      if (leftTabs.length <= 1) return;
      const res = closeTabFromList(leftTabs, activeLeftTabId, closingId);
      setLeftTabs(res.tabs);
      setActiveLeftTabId(res.activeTabId);
    },
    [activeLeftTabId, leftTabs]
  );

  const handleToggleDualPane = useCallback(() => {
    setDualPaneEnabled((prev) => {
      const next = !prev;
      if (!next) setActivePane('left');
      return next;
    });
  }, []);

  const handleSwapPanes = useCallback(() => {
    if (!dualPaneEnabled) return;
    const prevLeft = leftActiveTab;
    const prevRight = rightTab;
    setLeftTabs((prev) =>
      prev.map((t) =>
        t.id === prevLeft.id
          ? {
              ...prevRight,
              id: prevLeft.id,
            }
          : t
      )
    );
    setRightTab({
      ...prevLeft,
      id: 'pane-right',
    });
    flashNotice('Swapped Left and Right panes');
  }, [dualPaneEnabled, flashNotice, leftActiveTab, rightTab]);

  const oppositeTab = activePane === 'right' ? leftActiveTab : rightTab;
  const oppositeLocation = getTabLocation(oppositeTab);
  const canCopyCrossPane =
    dualPaneEnabled &&
    selectedRows.length > 0 &&
    !location.archivePath &&
    !oppositeLocation.archivePath &&
    selectedRows.some((r) => !r.isDirectory || ((location.source ?? activeTab.source) === 'sample' && (oppositeLocation.source ?? oppositeTab.source) === 'sample'));

  const handleCopyToOtherPane = useCallback(async () => {
    if (!dualPaneEnabled) return;
    const destTab = activePane === 'right' ? leftActiveTab : rightTab;
    const destLoc = getTabLocation(destTab);
    const destSrc = destLoc.source ?? destTab.source;
    if (destLoc.archivePath) {
      flashNotice('Open a destination folder in the opposite pane to copy files');
      return;
    }
    if (location.archivePath) {
      flashNotice('Use Extract To to unpack files out of an open archive');
      return;
    }

    let copiedCount = 0;
    const copyVfsRecursive = (srcNode: VfsNode, destParent: string) => {
      const newPath = joinWindowsPath(destParent, srcNode.name);
      if (srcNode.isDirectory) {
        ensureFolderPath(newPath);
        const children = nodes.filter(
          (n) => n.parentPath.replace(/\\+$/, '').toLowerCase() === srcNode.path.replace(/\\+$/, '').toLowerCase()
        );
        for (const ch of children) copyVfsRecursive(ch, newPath);
      } else {
        upsertNode({
          ...srcNode,
          id: `vfs:${newPath}`,
          path: newPath,
          parentPath: destParent,
          modified: Date.now(),
        });
      }
    };

    try {
      for (const r of selectedRows) {
        if (activeSource === 'sample') {
          const srcNode = nodeByPath.get(r.keyPath);
          if (!srcNode) continue;
          if (destSrc === 'sample') {
            copyVfsRecursive(srcNode, destLoc.folderPath);
            copiedCount++;
          } else if (!srcNode.isDirectory && srcNode.data && window.rjspDesktop?.writeFileBytes) {
            await window.rjspDesktop.writeFileBytes(joinWindowsPath(destLoc.folderPath, srcNode.name), srcNode.data);
            copiedCount++;
          }
        } else if (activeSource === 'native' && !r.isDirectory && window.rjspDesktop?.readFileBytes) {
          const raw = await window.rjspDesktop.readFileBytes(r.keyPath);
          const bytes = new Uint8Array(raw);
          if (destSrc === 'native' && window.rjspDesktop.writeFileBytes) {
            await window.rjspDesktop.writeFileBytes(joinWindowsPath(destLoc.folderPath, r.name), bytes);
            copiedCount++;
          } else if (destSrc === 'sample') {
            const targetPath = joinWindowsPath(destLoc.folderPath, r.name);
            const isArc = isArchiveFilename(r.name);
            upsertNode({
              id: `vfs:${targetPath}`,
              name: r.name,
              path: targetPath,
              parentPath: destLoc.folderPath,
              isDirectory: false,
              size: bytes.length,
              packedSize: bytes.length,
              type: getFileTypeLabel(r.name, false),
              modified: Date.now(),
              crc32: crc32Hex(bytes),
              isArchive: isArc,
              archiveFormat: isArc ? detectArchiveFormat(r.name, bytes).spec.id : undefined,
              data: bytes,
            });
            copiedCount++;
          }
        }
      }
      if (destSrc === 'native') {
        await refreshNativeDir(destLoc.folderPath, destTab.id);
      }
      flashNotice(
        copiedCount > 0
          ? `Copied ${copiedCount} item${copiedCount === 1 ? '' : 's'} to ${destLoc.folderPath}`
          : 'No compatible files selected to copy'
      );
    } catch (err) {
      setModal({
        type: 'notice',
        title: 'Copy Failed',
        message: err instanceof Error ? err.message : 'Unable to copy selected items across panes.',
      });
    }
  }, [
    activePane,
    activeSource,
    dualPaneEnabled,
    ensureFolderPath,
    flashNotice,
    leftActiveTab,
    location.archivePath,
    nodeByPath,
    nodes,
    refreshNativeDir,
    rightTab,
    selectedRows,
    upsertNode,
  ]);

  // Windows Explorer launch & context-menu flag dispatcher
  launchIntentHandlerRef.current = (intent: LaunchIntent) => {
    setActivePane('left');
    const targetTid = leftActiveTab.id;
    const parentDir = getParentWindowsPath(intent.targetPath);

    if (intent.action === 'open-archive') {
      void openArchive(intent.targetPath, undefined, 'native', targetTid);
      return;
    }
    if (intent.action === 'open-folder') {
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: intent.targetPath, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      void refreshNativeDir(intent.targetPath, targetTid, intent.selectedFile);
      return;
    }
    if (intent.action === 'extract-here') {
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      void handleExtractArchive(
        intent.targetPath,
        {
          destinationPath: parentDir,
          preserveFolders: true,
          overwrite: 'rename',
          selectedOnly: false,
          downloadToDisk: false,
        },
        'native'
      );
      return;
    }
    if (intent.action === 'extract-folder') {
      const archiveFilename = intent.targetPath.split(/[\\/]/).pop() ?? 'Extracted';
      const subfolder = joinWindowsPath(parentDir, getArchiveStem(archiveFilename));
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      void handleExtractArchive(
        intent.targetPath,
        {
          destinationPath: subfolder,
          preserveFolders: true,
          overwrite: 'rename',
          selectedOnly: false,
          downloadToDisk: false,
        },
        'native'
      );
      return;
    }
    if (intent.action === 'extract-to') {
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      setModal({ type: 'extract', targetArchivePath: intent.targetPath });
      return;
    }
    if (intent.action === 'test') {
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      void handleTestArchive(intent.targetPath, undefined, 'native');
      return;
    }
    if (intent.action === 'add-quick' || intent.action === 'add-quick-7z') {
      const fmt = intent.action === 'add-quick-7z' ? '7z' : 'zip';
      const targets = intent.targets?.length ? intent.targets : [intent.targetPath];
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      void handleQuickCompress(targets, fmt, 'native');
      return;
    }
    if (intent.action === 'add') {
      const incoming = intent.targets?.length ? intent.targets : [intent.targetPath];
      setOpenArchiveInfo(null, targetTid);
      navigate(
        { source: 'native', folderPath: parentDir, archivePath: undefined, archiveSubPath: '' },
        targetTid
      );
      setPendingAddPaths((prev) => {
        if (modal.type === 'add' && prev && prev.length > 0) {
          return Array.from(new Set([...prev, ...incoming]));
        }
        return incoming;
      });
      setModal({ type: 'add' });
    }
  };

  // Full Windows & WinRAR keyboard shortcuts
  useEffect(() => {
    keyHandlerRef.current = (e: KeyboardEvent) => {
      if (renamingKeyPath) return;
      if (modal.type !== 'none') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const keyLower = e.key.toLowerCase();

      if (e.ctrlKey && e.shiftKey && keyLower === 'n') {
        e.preventDefault();
        setNewFolderDraft('');
        setModal({ type: 'newFolder' });
      } else if (e.ctrlKey && keyLower === 't') {
        e.preventDefault();
        handleNewTab();
      } else if (e.ctrlKey && keyLower === 'w') {
        e.preventDefault();
        handleCloseTab(activeLeftTabId);
      } else if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        setActiveLeftTabId((cur) => cycleTabId(leftTabs, cur, e.shiftKey ? -1 : 1));
        setActivePane('left');
      } else if (e.ctrlKey && keyLower === 'u') {
        e.preventDefault();
        handleToggleDualPane();
      } else if (e.key === 'F6' && dualPaneEnabled) {
        e.preventDefault();
        setActivePane((p) => (p === 'left' ? 'right' : 'left'));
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
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
        { id: 'f-pw', label: 'Set archive password...', disabled: !selectedArchivePath, onClick: handleOpenProtect },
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
        { id: 'c-protect', label: 'Protect archive (AES-256)...', disabled: !selectedArchivePath, onClick: handleOpenProtect },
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
        { id: 't-split', label: 'Split archive into volumes...', disabled: !selectedArchivePath, onClick: () => {
          if (!selectedArchivePath) return;
          const rowSize = currentRows.find((row) => row.keyPath === selectedArchivePath)?.size ?? openArchiveInfo?.totalPackedSize;
          setModal({ type: 'split', targetArchivePath: selectedArchivePath, archiveSize: rowSize });
        } },
        { id: 't-merge', label: 'Merge selected volume parts', onClick: handleMergeVolumes },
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
        { id: 'o-clear-ws', label: 'Clear Workspace (Empty)...', onClick: handleResetSampleWorkspace },
        { id: 'o-load-sample', label: 'Load Sample Archives...', onClick: handleLoadSampleWorkspace },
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

  // WinRAR-style context menu items (for folders, files, applications, and archives)
  const contextItems: MenuEntry[] = useMemo(() => {
    const r = contextMenu?.row;
    if (!r) {
      return [
        { id: 'ctx-add', label: 'Add / Create Archive...', shortcut: 'Alt+A', primary: true, icon: <PackagePlus size={14} className="text-[var(--accent)]" />, onClick: () => setModal({ type: 'add' }) },
        { id: 'ctx-open-pc', label: 'Open file from computer...', shortcut: 'Ctrl+O', icon: <FolderOpen size={14} />, onClick: () => fileInputRef.current?.click() },
        { id: 'ctx-new-dir', label: 'New folder...', shortcut: 'Ctrl+Shift+N', icon: <FolderPlus size={14} />, onClick: () => { setNewFolderDraft(''); setModal({ type: 'newFolder' }); } },
        { id: 'ctx-sep', separator: true },
        { id: 'ctx-sel-all', label: 'Select all', shortcut: 'Ctrl+A', onClick: () => setSelectedIds(new Set(currentRows.map((x) => x.id))) },
      ];
    }

    const isApp = !r.isDirectory && /\.(exe|msi|bat|cmd|ps1|com)$/i.test(r.name);
    const stem = r.isDirectory ? r.name : getArchiveStem(r.name);
    const openLabel = r.isDirectory
      ? 'Open folder'
      : r.isArchive
        ? 'Open archive'
        : isApp
          ? 'Inspect / View binary'
          : 'View file';
    const items: MenuEntry[] = [
      {
        id: 'ctx-open',
        label: openLabel,
        primary: true,
        icon: r.isDirectory ? <FolderOpen size={14} className="text-[#e3b35c]" /> : r.isArchive ? <Archive size={14} className="text-[var(--accent)]" /> : <Eye size={14} />,
        onClick: () => handleOpenRow(r),
      },
    ];

    if (r.isArchive && !location.archivePath) {
      const subfolderDest = joinWindowsPath(location.folderPath, stem);
      items.push(
        { id: 'ctx-sep-ext', separator: true },
        { id: 'ctx-ext-to', label: 'Extract files...', shortcut: 'Alt+E', icon: <FolderOutput size={14} className="text-[var(--accent)]" />, onClick: () => setModal({ type: 'extract', targetArchivePath: r.keyPath }) },
        { id: 'ctx-ext-here', label: 'Extract Here', icon: <FolderOutput size={14} />, onClick: () => handleExtractArchive(r.keyPath, { destinationPath: location.folderPath, preserveFolders: true, overwrite: 'rename', selectedOnly: false, downloadToDisk: false }) },
        { id: 'ctx-ext-folder', label: `Extract to "${stem}\\"`, icon: <FolderOpen size={14} />, onClick: () => handleExtractArchive(r.keyPath, { destinationPath: subfolderDest, preserveFolders: true, overwrite: 'rename', selectedOnly: false, downloadToDisk: false }) },
        { id: 'ctx-sep-tools', separator: true },
        { id: 'ctx-test', label: 'Test archive', shortcut: 'Alt+T', icon: <ShieldCheck size={14} className="text-[#6cb88f]" />, onClick: () => handleTestArchive(r.keyPath) },
        { id: 'ctx-add-to', label: 'Add to archive...', shortcut: 'Alt+A', icon: <PackagePlus size={14} />, onClick: () => setModal({ type: 'add' }) },
        { id: 'ctx-convert', label: 'Convert archive...', shortcut: 'Alt+C', icon: <ArrowRightLeft size={14} />, onClick: () => setModal({ type: 'convert', targetArchivePath: r.keyPath }) },
        { id: 'ctx-split', label: 'Split into volumes...', icon: <Layers size={14} />, onClick: () => setModal({ type: 'split', targetArchivePath: r.keyPath, archiveSize: r.size }) }
      );
    } else if (location.archivePath) {
      items.push(
        { id: 'ctx-sep-arc', separator: true },
        {
          id: 'ctx-ext-sel',
          label: 'Extract selected...',
          shortcut: 'Alt+E',
          icon: <FolderOutput size={14} className="text-[var(--accent)]" />,
          onClick: () => setModal({ type: 'extract', targetArchivePath: location.archivePath! }),
        }
      );
    } else {
      const quickBase = selectedRows.length > 1 ? 'Archive' : stem;
      items.push(
        { id: 'ctx-sep-add', separator: true },
        { id: 'ctx-add-to', label: 'Add to archive...', shortcut: 'Alt+A', icon: <PackagePlus size={14} className="text-[var(--accent)]" />, onClick: () => setModal({ type: 'add' }) },
        { id: 'ctx-add-zip', label: `Add to "${quickBase}.zip"`, icon: <Archive size={14} className="text-[var(--accent)]" />, onClick: () => void handleQuickCompress(r, 'zip') },
        { id: 'ctx-add-7z', label: `Add to "${quickBase}.7z"`, icon: <Archive size={14} />, onClick: () => void handleQuickCompress(r, '7z') }
      );
    }

    if (/\.part\d+$/i.test(r.name)) {
      items.push({ id: 'ctx-merge', label: 'Merge volume parts', icon: <Layers size={14} />, onClick: handleMergeVolumes });
    }
    items.push(
      { id: 'ctx-sep1', separator: true },
      { id: 'ctx-dl', label: 'Download copy to PC', disabled: r.isDirectory, icon: <Download size={14} />, onClick: () => handleDownloadSelected(r) },
      { id: 'ctx-info', label: 'Properties & Checksums', shortcut: 'Alt+I', icon: <Info size={14} />, onClick: () => handleShowInfo(r.keyPath) },
      { id: 'ctx-rename', label: 'Rename', shortcut: 'F2', disabled: Boolean(location.archivePath && !canWriteCurrentArchive), icon: <Pencil size={14} />, onClick: () => startInlineRename(r) },
      { id: 'ctx-del', label: 'Delete', shortcut: 'Del', disabled: Boolean(location.archivePath && !canWriteCurrentArchive), icon: <Trash2 size={14} className="text-[#e07a7d]" />, onClick: handleDelete }
    );
    return items;
  }, [canWriteCurrentArchive, contextMenu, currentRows, handleOpenRow, location, selectedRows.length, startInlineRename]);

  const titleText = activeArchiveDisplayName
    ? `${activeArchiveDisplayName} - ${APP_NAME} v${APP_VERSION}`
    : `${APP_NAME} v${APP_VERSION}`;

  const archiveList = useMemo(
    () => nodes.filter((n) => n.isArchive && n.data),
    [nodes]
  );

  const handleSelectBrowser = useCallback((ids: Set<string>) => setSelectedIds(ids), [setSelectedIds]);
  const handleSelectLeftBrowser = useCallback(
    (ids: Set<string>) => {
      setActivePane('left');
      setSelectedIds(ids, leftActiveTab.id);
    },
    [leftActiveTab.id, setSelectedIds]
  );
  const handleSelectRightBrowser = useCallback(
    (ids: Set<string>) => {
      setActivePane('right');
      setSelectedIds(ids, rightTab.id);
    },
    [rightTab.id, setSelectedIds]
  );
  const handleOpenLeftRow = useCallback(
    (row: BrowserRowItem) => {
      setActivePane('left');
      handleOpenRow(row, leftActiveTab);
    },
    [handleOpenRow, leftActiveTab]
  );
  const handleOpenRightRow = useCallback(
    (row: BrowserRowItem) => {
      setActivePane('right');
      handleOpenRow(row, rightTab);
    },
    [handleOpenRow, rightTab]
  );
  const handleOpenLeftParent = useCallback(() => {
    setActivePane('left');
    handleUpForTab(leftActiveTab);
  }, [handleUpForTab, leftActiveTab]);
  const handleOpenRightParent = useCallback(() => {
    setActivePane('right');
    handleUpForTab(rightTab);
  }, [handleUpForTab, rightTab]);
  const handleContextBrowser = useCallback(
    (e: React.MouseEvent, row?: BrowserRowItem) => setContextMenu({ x: e.clientX, y: e.clientY, row }),
    []
  );
  const handleContextLeftBrowser = useCallback((e: React.MouseEvent, row?: BrowserRowItem) => {
    setActivePane('left');
    setContextMenu({ x: e.clientX, y: e.clientY, row });
  }, []);
  const handleContextRightBrowser = useCallback((e: React.MouseEvent, row?: BrowserRowItem) => {
    setActivePane('right');
    setContextMenu({ x: e.clientX, y: e.clientY, row });
  }, []);
  const handleImportBrowser = useCallback(() => fileInputRef.current?.click(), []);
  const handleImportLeftBrowser = useCallback(() => {
    setActivePane('left');
    fileInputRef.current?.click();
  }, []);
  const handleImportRightBrowser = useCallback(() => {
    setActivePane('right');
    fileInputRef.current?.click();
  }, []);
  const handleDropLeftFiles = useCallback(
    (files: FileList) => {
      setActivePane('left');
      void importFileList(files, leftActiveTab);
    },
    [importFileList, leftActiveTab]
  );
  const handleDropRightFiles = useCallback(
    (files: FileList) => {
      setActivePane('right');
      void importFileList(files, rightTab);
    },
    [importFileList, rightTab]
  );
  const handleSelectTreeFolder = useCallback(
    (path: string, src?: 'sample' | 'native') => {
      setOpenArchiveInfo(null);
      navigate({ source: src, folderPath: path, archivePath: undefined, archiveSubPath: '' });
    },
    [navigate, setOpenArchiveInfo]
  );
  const handleSelectTreeArchive = useCallback(
    (path: string, src?: 'sample' | 'native') => {
      void openArchive(path, undefined, src);
    },
    [openArchive]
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

      <TabBar
        tabs={leftTabs}
        activeTabId={leftActiveTab.id}
        dualPaneEnabled={dualPaneEnabled}
        activePane={activePane}
        canCopyCrossPane={canCopyCrossPane}
        onSelectTab={(tid) => {
          setActiveLeftTabId(tid);
          setActivePane('left');
        }}
        onNewTab={handleNewTab}
        onCloseTab={handleCloseTab}
        onToggleDualPane={handleToggleDualPane}
        onSwapPanes={handleSwapPanes}
        onCopyToOtherPane={handleCopyToOtherPane}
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
            onSelectFolder={handleSelectTreeFolder}
            onSelectArchive={handleSelectTreeArchive}
          />
        )}

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-muted)]">
            Initializing RJSP Archive Manager...
          </div>
        ) : dualPaneEnabled ? (
          <div className="flex flex-1 min-w-0 min-h-0 overflow-hidden" data-testid="dual-pane-container">
            {/* Left Pane */}
            <section
              aria-label="Left pane"
              onMouseDown={() => setActivePane('left')}
              className={`flex flex-1 flex-col min-w-0 min-h-0 border-r border-[var(--border-subtle)] ${
                activePane === 'left' ? 'ring-1 ring-inset ring-[var(--accent)]/55' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 h-7 px-2.5 bg-[#202227] border-b border-[var(--border-subtle)] text-[11px] shrink-0">
                <span className={`font-semibold shrink-0 ${activePane === 'left' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>
                  Left Pane
                </span>
                <span className="truncate font-mono-tabular text-[var(--text-secondary)]">
                  {leftLocation.archivePath ?? leftLocation.folderPath}
                </span>
              </div>
              <FileBrowser
                rows={leftCurrentRows}
                showParentRow={Boolean(leftLocation.archivePath || leftLocation.folderPath.replace(/\\+$/, '').length > 2)}
                selectedIds={leftSelectedIds}
                sortColumn={sortColumn}
                sortDirection={sortDirection}
                showGridLines={prefs.showGridLines}
                emptyMessage={
                  leftActiveTab.quickFilter
                    ? `No items matching "${leftActiveTab.quickFilter}".`
                    : 'This folder is empty. Drop files or archives here to get started.'
                }
                isDraggingOver={isDraggingOver}
                renamingKeyPath={activePane === 'left' ? renamingKeyPath : null}
                renameValue={inlineRenameValue}
                onRenameValueChange={setInlineRenameValue}
                onCommitInlineRename={handleCommitInlineRename}
                onCancelInlineRename={handleCancelInlineRename}
                onSort={handleSort}
                onSelect={handleSelectLeftBrowser}
                onOpenRow={handleOpenLeftRow}
                onOpenParent={handleOpenLeftParent}
                onContextMenu={handleContextLeftBrowser}
                onImportFiles={handleImportLeftBrowser}
                onDragStateChange={setIsDraggingOver}
                onDropFiles={handleDropLeftFiles}
              />
            </section>

            {/* Right Pane */}
            <section
              aria-label="Right pane"
              onMouseDown={() => setActivePane('right')}
              className={`flex flex-1 flex-col min-w-0 min-h-0 ${
                activePane === 'right' ? 'ring-1 ring-inset ring-[var(--accent)]/55' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 h-7 px-2.5 bg-[#202227] border-b border-[var(--border-subtle)] text-[11px] shrink-0">
                <span className={`font-semibold shrink-0 ${activePane === 'right' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>
                  Right Pane
                </span>
                <span className="truncate font-mono-tabular text-[var(--text-secondary)]">
                  {rightLocation.archivePath ?? rightLocation.folderPath}
                </span>
              </div>
              <FileBrowser
                rows={rightCurrentRows}
                showParentRow={Boolean(rightLocation.archivePath || rightLocation.folderPath.replace(/\\+$/, '').length > 2)}
                selectedIds={rightSelectedIds}
                sortColumn={sortColumn}
                sortDirection={sortDirection}
                showGridLines={prefs.showGridLines}
                emptyMessage={
                  rightTab.quickFilter
                    ? `No items matching "${rightTab.quickFilter}".`
                    : 'This folder is empty. Drop files or copy from Left Pane.'
                }
                isDraggingOver={isDraggingRight}
                renamingKeyPath={activePane === 'right' ? renamingKeyPath : null}
                renameValue={inlineRenameValue}
                onRenameValueChange={setInlineRenameValue}
                onCommitInlineRename={handleCommitInlineRename}
                onCancelInlineRename={handleCancelInlineRename}
                onSort={handleSort}
                onSelect={handleSelectRightBrowser}
                onOpenRow={handleOpenRightRow}
                onOpenParent={handleOpenRightParent}
                onContextMenu={handleContextRightBrowser}
                onImportFiles={handleImportRightBrowser}
                onDragStateChange={setIsDraggingRight}
                onDropFiles={handleDropRightFiles}
              />
            </section>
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
            onSelect={handleSelectBrowser}
            onOpenRow={handleOpenRow}
            onOpenParent={handleUp}
            onContextMenu={handleContextBrowser}
            onImportFiles={handleImportBrowser}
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
      <Suspense fallback={null}>
      {modal.type === 'add' && (
        <AddArchiveDialog
          defaultName={
            pendingAddPaths && pendingAddPaths.length === 1
              ? `${pendingAddPaths[0].split('\\').pop()?.replace(/\.[^.]+$/, '') ?? 'Archive'}.${prefs.defaultFormat === 'tgz' ? 'tar.gz' : prefs.defaultFormat}`
              : selectedRows.length === 1
              ? `${selectedRows[0].name.replace(/\.[^.]+$/, '')}.${prefs.defaultFormat === 'tgz' ? 'tar.gz' : prefs.defaultFormat}`
              : `Archive.${prefs.defaultFormat === 'tgz' ? 'tar.gz' : prefs.defaultFormat}`
          }
          defaultFormat={prefs.defaultFormat}
          defaultLevel={prefs.defaultCompressionLevel}
          sourceCount={pendingAddPaths ? pendingAddPaths.length : (selectedRows.length || currentRows.filter((r) => !r.isArchive).length)}
          isAddingToExisting={Boolean(location.archivePath)}
          isDesktop={isNativeDesktop}
          onClose={() => {
            setPendingAddPaths(null);
            setModal({ type: 'none' });
          }}
          onSubmit={handleCreateArchive}
        />
      )}

      {modal.type === 'extract' && (() => {
        const node = nodeByPath.get(modal.targetArchivePath);
        const arcName = node?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive';
        const stem = arcName.replace(/\.(tar\.gz|tar\.bz2|tar\.zst|tar\.xz|tzst|txz|tgz|zip|zipx|rar|7z|tar|gz|zst|xz|lz4|br)$/i, '');
        const baseDestFolder = activeSource === 'native' ? getParentWindowsPath(modal.targetArchivePath) : location.folderPath;
        return (
          <ExtractDialog
            archiveName={arcName}
            defaultDestination={joinWindowsPath(baseDestFolder, stem || 'Extracted')}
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
            if (isNativeDesktop) {
              void window.rjspDesktop?.cancelNativeOp?.();
              setProgress(null);
              flashNotice('Operation cancelled');
            }
          }}
        />
      )}

      {modal.type === 'password' && (
        <PasswordPromptDialog
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? modal.targetArchivePath.split(/[\\/]/).pop() ?? 'Archive'}
          errorMessage={modal.errorMessage}
          actionLabel={
            modal.retryAction === 'extract'
              ? 'extract'
              : modal.retryAction === 'test'
                ? 'test'
                : modal.retryAction === 'open'
                  ? 'open'
                  : 'access'
          }
          onClose={() => setModal({ type: 'none' })}
          onSubmit={async (pw) => {
            const { targetArchivePath, retryAction, sourceOverride, targetTabId, extractOpts, retryRow } = modal;
            if (retryAction === 'open') {
              const ok = await openArchive(targetArchivePath, pw, sourceOverride, targetTabId);
              if (ok) {
                setModal((cur) => (cur.type === 'password' ? { type: 'none' } : cur));
              }
            } else if (retryAction === 'test') {
              setModal({ type: 'none' });
              await handleTestArchive(targetArchivePath, pw, sourceOverride);
            } else if (retryAction === 'view' && retryRow) {
              const ok = await handleViewRow(retryRow, pw);
              if (ok) {
                // handleViewRow already set modal to 'viewer'
              }
            } else if (retryAction === 'download' && retryRow) {
              const ok = await handleDownloadSelected(retryRow, pw);
              if (ok) {
                setModal((cur) => (cur.type === 'password' ? { type: 'none' } : cur));
              }
            } else if (retryAction === 'extract') {
              const fallbackOpts: ExtractOptions = extractOpts ?? {
                destinationPath: joinWindowsPath(
                  sourceOverride === 'native' ? getParentWindowsPath(targetArchivePath) : location.folderPath,
                  'Extracted'
                ),
                preserveFolders: true,
                overwrite: 'rename',
                selectedOnly: false,
                downloadToDisk: false,
              };
              await handleExtractArchive(
                targetArchivePath,
                { ...fallbackOpts, password: pw },
                sourceOverride
              );
            } else if (retryAction === 'comment') {
              await handleOpenComment(pw);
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
          archiveName={nodeByPath.get(modal.targetArchivePath)?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive'}
          currentlyEncrypted={modal.encrypted}
          onClose={() => setModal({ type: 'none' })}
          onApply={async (newPassword, encryptionType) => {
            const targetPath = modal.targetArchivePath;
            const arcName = nodeByPath.get(targetPath)?.name ?? targetPath.split('\\').pop() ?? 'Archive';
            setModal({ type: 'none' });

            if (activeSource === 'native' && window.rjspDesktop?.protectArchiveNative) {
              try {
                const res = await window.rjspDesktop.protectArchiveNative({
                  archivePath: targetPath,
                  existingPassword: passwordCache[targetPath],
                  newPassword,
                  encryptionType,
                });
                setPasswordCache((prev) => {
                  const next = { ...prev };
                  if (newPassword) next[targetPath] = newPassword;
                  else delete next[targetPath];
                  return next;
                });
                if (location.archivePath === targetPath) {
                  await openArchive(targetPath, newPassword || undefined, 'native');
                } else {
                  await refreshNativeDir(location.folderPath);
                }
                flashNotice(
                  res.encrypted
                    ? `Protected ${arcName} with ${res.encryptionType.toUpperCase()}`
                    : `Updated protection on ${arcName}`
                );
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Unable to update encryption on disk.';
                if (/password/i.test(msg)) {
                  setModal({
                    type: 'password',
                    targetArchivePath: targetPath,
                    errorMessage: msg,
                    retryAction: 'open',
                  });
                } else {
                  setModal({
                    type: 'notice',
                    title: 'Encryption Update Failed',
                    message: msg,
                  });
                }
              }
              return;
            }

            const node = nodeByPath.get(targetPath);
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
        const arcName = node?.name ?? modal.targetArchivePath.split('\\').pop() ?? 'Archive';
        const arcSize =
          node?.data?.length ??
          modal.archiveSize ??
          currentRows.find((r) => r.keyPath === modal.targetArchivePath)?.size ??
          openArchiveInfo?.totalPackedSize ??
          1024 * 1024;
        return (
          <SplitDialog
            archiveName={arcName}
            archiveSize={arcSize}
            onClose={() => setModal({ type: 'none' })}
            onSplit={async (partBytes) => {
              const targetPath = modal.targetArchivePath;
              setModal({ type: 'none' });
              if (activeSource === 'native' && window.rjspDesktop?.splitArchiveNative) {
                try {
                  const res = await window.rjspDesktop.splitArchiveNative({
                    sourcePath: targetPath,
                    partBytes,
                  });
                  await refreshNativeDir(location.folderPath);
                  flashNotice(`Split ${res.baseName} into ${res.partCount} volumes`);
                } catch (err) {
                  setModal({
                    type: 'notice',
                    title: 'Split Failed',
                    message: err instanceof Error ? err.message : 'Unable to split archive on Windows disk.',
                  });
                }
                return;
              }

              if (!node?.data) return;
              const parts = splitIntoVolumes(node.name, node.data, partBytes);
              const now = Date.now();
              upsertNodes(
                parts.map((p) => {
                  const full = joinWindowsPath(node.parentPath, p.name);
                  return {
                    id: `vfs:${full}`,
                    name: p.name,
                    path: full,
                    parentPath: node.parentPath,
                    isDirectory: false,
                    size: p.data.length,
                    packedSize: p.data.length,
                    type: `Volume Part ${p.index}/${p.total}`,
                    modified: now,
                    crc32: crc32Hex(p.data),
                    isArchive: false,
                    isVolumePart: true,
                    volumeGroup: node.name,
                    volumeIndex: p.index,
                    volumeTotal: p.total,
                    data: p.data,
                  };
                })
              );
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
          isDesktop={isNativeDesktop}
          onResetWorkspace={handleResetSampleWorkspace}
          onSyncWindowsMenu={async (menuItems) => {
            if (!window.rjspDesktop?.syncWindowsContextMenu) return undefined;
            const res = await window.rjspDesktop.syncWindowsContextMenu(menuItems);
            flashNotice(res.message);
            return res.message;
          }}
          onSave={async (next) => {
            setPrefs(next);
            savePreferences(next);
            setModal({ type: 'none' });
            if (isNativeDesktop && window.rjspDesktop?.syncWindowsContextMenu) {
              try {
                const res = await window.rjspDesktop.syncWindowsContextMenu(next.contextMenuItems);
                flashNotice(res.message || 'Settings & Explorer context menu saved');
                return;
              } catch (err) {
                const raw = err instanceof Error ? err.message : String(err || '');
                const clean = raw
                  .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
                  .replace(/#< CLIXML[\s\S]*$/i, '')
                  .trim();
                flashNotice(
                  clean
                    ? `Settings saved, but Explorer sync failed: ${clean}`
                    : 'Settings saved, but Explorer registry sync failed.'
                );
                return;
              }
            }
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
      </Suspense>
    </div>
  );
}
