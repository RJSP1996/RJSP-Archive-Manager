import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Minus, X } from 'lucide-react';
import { StandaloneDialogProvider } from './ModalFrame';
import {
  AddArchiveDialog,
  ExtractDialog,
  PasswordPromptDialog,
} from './dialogs/ArchiveDialogs';
import { TestResultDialog } from './dialogs/InspectDialogs';
import { applyAccentPreset, loadPreferences } from '../engine/preferences';
import { formatDuration, getParentWindowsPath, joinWindowsPath } from '../utils/formatters';
import type {
  AnyTargetFormat,
  CreateArchiveOptions,
  ExtractOptions,
  LaunchIntent,
  TestArchiveResult,
} from '../types/archive';

type OpStage =
  | { kind: 'loading' }
  | { kind: 'extract-prompt'; archivePath: string; encrypted: boolean }
  | { kind: 'add-prompt'; sourcePaths: string[]; destFolder: string; defaultName: string }
  | {
      kind: 'running';
      title: string;
      subtitle: string;
      currentFile: string;
      percent: number;
      startedAt: number;
      itemCount: number;
      done?: boolean;
    }
  | {
      kind: 'password';
      archivePath: string;
      errorMessage?: string;
      retryMode: 'extract' | 'test';
      extractOpts?: ExtractOptions;
    }
  | { kind: 'test-result'; result: TestArchiveResult }
  | { kind: 'error'; title: string; message: string };

const KNOWN_ARCHIVE_SUFFIX =
  /\.(tar\.gz|tar\.bz2|tar\.xz|tar\.zst|tgz|tbz2|tbz|txz|tzst|zip|zipx|rar|7z|tar|gz|gzip|bz2|xz|zst|lz4|br|cab|iso|wim|arj|lzh|apk|jar|epub)$/i;

function getArchiveStem(name: string): string {
  const cleaned = (name.trim() || 'Archive').replace(/[<>:"/\\|?*]/g, '_');
  return cleaned.replace(KNOWN_ARCHIVE_SUFFIX, '') || cleaned;
}

function ensureTargetFilename(rawName: string, format: AnyTargetFormat): string {
  const cleaned = (rawName.trim() || 'Archive').replace(/[<>:"/\\|?*]/g, '_');
  const ext =
    format === 'tgz'
      ? 'tar.gz'
      : format === 'tzst'
        ? 'tar.zst'
        : format === 'txz'
          ? 'tar.xz'
          : format;
  const known = /\.(zip|tar\.gz|tgz|tar|gz|7z|tar\.zst|tzst|tar\.xz|txz|zst|xz|bz2|lz4|br)$/i;
  return known.test(cleaned) ? cleaned.replace(known, `.${ext}`) : `${cleaned}.${ext}`;
}

export default function OperationWindowApp() {
  const [prefs] = useState(() => loadPreferences());
  const [stage, setStage] = useState<OpStage>({ kind: 'loading' });
  const [elapsedMs, setElapsedMs] = useState(0);
  const cancelledRef = useRef(false);
  const closingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyAccentPreset(prefs.accent);
  }, [prefs.accent]);

  const closeWindow = useCallback(() => {
    if (closingTimerRef.current) {
      window.clearTimeout(closingTimerRef.current);
      closingTimerRef.current = null;
    }
    if (window.rjspDesktop?.closeOperationWindow) {
      window.rjspDesktop.closeOperationWindow();
    } else {
      window.rjspDesktop?.close?.();
    }
  }, []);

  const resizeWindow = useCallback(
    (width: number, height: number, awaitingAdd = false) => {
      void window.rjspDesktop?.resizeOperationWindow?.({ width, height, awaitingAdd });
    },
    []
  );

  // Elapsed timer tick only while operation is actively running
  useEffect(() => {
    if (stage.kind !== 'running' || stage.done) return;
    const startedAt = stage.startedAt;
    setElapsedMs(Math.max(0, Date.now() - startedAt));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAt));
    }, 400);
    return () => window.clearInterval(timer);
  }, [stage.kind, stage.kind === 'running' ? stage.startedAt : 0, stage.kind === 'running' ? stage.done : false]);

  // Listen to real native progress events routed to this operation window
  useEffect(() => {
    const unsub = window.rjspDesktop?.onNativeProgress?.((payload) => {
      setStage((prev) => {
        if (prev.kind !== 'running' || prev.done) return prev;
        const pct = Math.max(prev.percent, Math.min(100, payload.percent));
        return {
          ...prev,
          percent: pct,
          currentFile: payload.currentFile || prev.currentFile,
        };
      });
    });
    return () => unsub?.();
  }, []);

  const runNativeExtract = useCallback(
    async (archivePath: string, opts: ExtractOptions) => {
      const desktop = window.rjspDesktop;
      if (!desktop?.extractArchiveNative) return;
      cancelledRef.current = false;
      const arcName = archivePath.split(/[\\/]/).pop() ?? archivePath;
      resizeWindow(490, 296, false);
      setStage({
        kind: 'running',
        title: `Extracting ${arcName}`,
        subtitle: `Destination: ${opts.destinationPath}`,
        currentFile: arcName,
        percent: 2,
        startedAt: Date.now(),
        itemCount: 1,
      });

      try {
        await desktop.extractArchiveNative({
          archivePath,
          destDir: opts.destinationPath,
          preserveFolders: opts.preserveFolders,
          overwrite: opts.overwrite,
          password: opts.password,
        });
        if (cancelledRef.current) return;
        setStage((prev) =>
          prev.kind === 'running'
            ? { ...prev, percent: 100, currentFile: 'Extraction completed', done: true }
            : prev
        );
        closingTimerRef.current = window.setTimeout(closeWindow, 320);
      } catch (err) {
        if (cancelledRef.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to extract archive.';
        if (/password/i.test(msg)) {
          resizeWindow(430, 255, false);
          setStage({
            kind: 'password',
            archivePath,
            errorMessage: msg,
            retryMode: 'extract',
            extractOpts: opts,
          });
        } else {
          resizeWindow(460, 225, false);
          setStage({
            kind: 'error',
            title: 'Extraction Failed',
            message: msg,
          });
        }
      }
    },
    [closeWindow, resizeWindow]
  );

  const runNativeCreate = useCallback(
    async (
      sourcePaths: string[],
      destFolder: string,
      opts: CreateArchiveOptions
    ) => {
      const desktop = window.rjspDesktop;
      if (!desktop?.createArchiveNative) return;
      cancelledRef.current = false;
      const outName = ensureTargetFilename(opts.name, opts.format);
      const destArchivePath = joinWindowsPath(destFolder, outName);
      resizeWindow(490, 296, false);
      setStage({
        kind: 'running',
        title: `Creating ${outName}`,
        subtitle: `Folder: ${destFolder}`,
        currentFile: sourcePaths[0]?.split(/[\\/]/).pop() ?? outName,
        percent: 2,
        startedAt: Date.now(),
        itemCount: sourcePaths.length,
      });

      try {
        await desktop.createArchiveNative({
          sourcePaths,
          destArchivePath,
          format: opts.format,
          compressionLevel: opts.compressionLevel,
          password: opts.password,
          encryptionType: opts.encryptionType,
          solid: opts.solid,
          splitSizeBytes: opts.splitSizeBytes,
        });
        if (cancelledRef.current) return;
        setStage((prev) =>
          prev.kind === 'running'
            ? { ...prev, percent: 100, currentFile: 'Archive created', done: true }
            : prev
        );
        closingTimerRef.current = window.setTimeout(closeWindow, 320);
      } catch (err) {
        if (cancelledRef.current) return;
        resizeWindow(460, 225, false);
        setStage({
          kind: 'error',
          title: 'Compression Failed',
          message: err instanceof Error ? err.message : 'Unable to create archive.',
        });
      }
    },
    [closeWindow, resizeWindow]
  );

  const runNativeTest = useCallback(
    async (archivePath: string, password?: string) => {
      const desktop = window.rjspDesktop;
      if (!desktop?.testArchiveNative) return;
      cancelledRef.current = false;
      const arcName = archivePath.split(/[\\/]/).pop() ?? archivePath;
      resizeWindow(490, 296, false);
      setStage({
        kind: 'running',
        title: `Testing ${arcName}`,
        subtitle: 'Verifying archive checksums & structure...',
        currentFile: arcName,
        percent: 15,
        startedAt: Date.now(),
        itemCount: 1,
      });

      try {
        const result = await desktop.testArchiveNative(archivePath, password);
        if (cancelledRef.current) return;
        resizeWindow(680, 500, false);
        setStage({ kind: 'test-result', result });
      } catch (err) {
        if (cancelledRef.current) return;
        const msg = err instanceof Error ? err.message : 'Integrity test encountered an error.';
        if (/password/i.test(msg)) {
          resizeWindow(430, 255, false);
          setStage({
            kind: 'password',
            archivePath,
            errorMessage: msg,
            retryMode: 'test',
          });
        } else {
          resizeWindow(460, 225, false);
          setStage({
            kind: 'error',
            title: 'Test Failed',
            message: msg,
          });
        }
      }
    },
    [resizeWindow]
  );

  const handleOperationIntent = useCallback(
    (intent: LaunchIntent) => {
      const parentDir = getParentWindowsPath(intent.targetPath);

      if (intent.action === 'extract-here') {
        void runNativeExtract(intent.targetPath, {
          destinationPath: parentDir,
          preserveFolders: true,
          overwrite: 'rename',
          selectedOnly: false,
          downloadToDisk: false,
        });
        return;
      }

      if (intent.action === 'extract-folder') {
        const arcName = intent.targetPath.split(/[\\/]/).pop() ?? 'Extracted';
        const subfolder = joinWindowsPath(parentDir, getArchiveStem(arcName));
        void runNativeExtract(intent.targetPath, {
          destinationPath: subfolder,
          preserveFolders: true,
          overwrite: 'rename',
          selectedOnly: false,
          downloadToDisk: false,
        });
        return;
      }

      if (intent.action === 'extract-to') {
        resizeWindow(520, 470, false);
        setStage({
          kind: 'extract-prompt',
          archivePath: intent.targetPath,
          encrypted: false,
        });
        return;
      }

      if (intent.action === 'test') {
        void runNativeTest(intent.targetPath);
        return;
      }

      if (intent.action === 'add-quick' || intent.action === 'add-quick-7z') {
        const fmt = intent.action === 'add-quick-7z' ? '7z' : 'zip';
        const targets = (intent.targets?.length ? intent.targets : [intent.targetPath]).filter(
          (p) => Boolean(p) && !p.startsWith('--')
        );
        if (targets.length === 0) {
          closeWindow();
          return;
        }
        const firstName = targets[0].split(/[\\/]/).pop() ?? 'Archive';
        const stem =
          targets.length > 1
            ? 'Archive'
            : firstName.replace(/\.[^.]+$/, '') || firstName;
        const destFolder = getParentWindowsPath(targets[0]);
        if (!destFolder) {
          resizeWindow(460, 225, false);
          setStage({
            kind: 'error',
            title: 'Compression Failed',
            message: `Could not resolve parent folder for "${targets[0]}".`,
          });
          return;
        }
        void runNativeCreate(targets, destFolder, {
          name: ensureTargetFilename(stem, fmt),
          format: fmt,
          compressionLevel: prefs.defaultCompressionLevel,
          method: fmt === '7z' ? 'LZMA2' : 'Deflate',
          solid: fmt === '7z',
          preservePaths: true,
          preserveTimestamps: true,
        });
        return;
      }

      if (intent.action === 'add') {
        const incoming = (intent.targets?.length ? intent.targets : [intent.targetPath]).filter(
          (p) => Boolean(p) && !p.startsWith('--')
        );
        if (incoming.length === 0) {
          closeWindow();
          return;
        }
        setStage((prev) => {
          if (prev.kind === 'add-prompt') {
            return {
              ...prev,
              sourcePaths: Array.from(new Set([...prev.sourcePaths, ...incoming])),
            };
          }
          const firstName = incoming[0]?.split(/[\\/]/).pop() ?? 'Archive';
          const stem =
            incoming.length > 1 ? 'Archive' : firstName.replace(/\.[^.]+$/, '') || firstName;
          return {
            kind: 'add-prompt',
            sourcePaths: incoming,
            destFolder: getParentWindowsPath(incoming[0]),
            defaultName: ensureTargetFilename(stem, prefs.defaultFormat),
          };
        });
      }
    },
    [prefs.defaultCompressionLevel, prefs.defaultFormat, resizeWindow, runNativeCreate, runNativeExtract, runNativeTest]
  );

  // Fetch initial operation intent & subscribe to multi-select appends
  useEffect(() => {
    const unsub = window.rjspDesktop?.onOperationIntent?.((intent) => {
      handleOperationIntent(intent);
    });
    window.rjspDesktop
      ?.getOperationIntent?.()
      .then((intent) => {
        if (intent) handleOperationIntent(intent);
        else closeWindow();
      })
      .catch(() => closeWindow());
    return () => unsub?.();
  }, [closeWindow, handleOperationIntent]);

  const handleCancelRunning = useCallback(() => {
    cancelledRef.current = true;
    void window.rjspDesktop?.cancelNativeOp?.();
    closeWindow();
  }, [closeWindow]);

  if (stage.kind === 'add-prompt') {
    return (
      <StandaloneDialogProvider value={true}>
        <AddArchiveDialog
          defaultName={stage.defaultName}
          defaultFormat={prefs.defaultFormat}
          defaultLevel={prefs.defaultCompressionLevel}
          sourceCount={stage.sourcePaths.length}
          isAddingToExisting={false}
          isDesktop={true}
          onClose={closeWindow}
          onSubmit={(opts) => {
            void runNativeCreate(stage.sourcePaths, stage.destFolder, opts);
          }}
        />
      </StandaloneDialogProvider>
    );
  }

  if (stage.kind === 'extract-prompt') {
    const arcName = stage.archivePath.split(/[\\/]/).pop() ?? 'Archive';
    const destParent = getParentWindowsPath(stage.archivePath);
    return (
      <StandaloneDialogProvider value={true}>
        <ExtractDialog
          archiveName={arcName}
          defaultDestination={joinWindowsPath(destParent, getArchiveStem(arcName) || 'Extracted')}
          selectedCount={0}
          defaultOverwrite={prefs.defaultOverwrite}
          isEncrypted={stage.encrypted}
          onClose={closeWindow}
          onSubmit={(opts) => {
            void runNativeExtract(stage.archivePath, opts);
          }}
        />
      </StandaloneDialogProvider>
    );
  }

  if (stage.kind === 'password') {
    const arcName = stage.archivePath.split(/[\\/]/).pop() ?? 'Archive';
    return (
      <StandaloneDialogProvider value={true}>
        <PasswordPromptDialog
          archiveName={arcName}
          errorMessage={stage.errorMessage}
          onClose={closeWindow}
          onSubmit={(pw) => {
            if (stage.retryMode === 'test') {
              void runNativeTest(stage.archivePath, pw);
            } else {
              const prevOpts = stage.extractOpts ?? {
                destinationPath: getParentWindowsPath(stage.archivePath),
                preserveFolders: true,
                overwrite: 'rename',
                selectedOnly: false,
                downloadToDisk: false,
              };
              void runNativeExtract(stage.archivePath, { ...prevOpts, password: pw });
            }
          }}
        />
      </StandaloneDialogProvider>
    );
  }

  if (stage.kind === 'test-result') {
    return (
      <StandaloneDialogProvider value={true}>
        <TestResultDialog result={stage.result} onClose={closeWindow} />
      </StandaloneDialogProvider>
    );
  }

  if (stage.kind === 'error') {
    return (
      <div className="w-screen h-screen flex flex-col bg-[#25272c] border border-[var(--border-strong)] select-none">
        <header className="app-drag-region flex items-center justify-between gap-2 px-4 py-2.5 bg-[#1f2125] border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icons/icon-32.png" alt="" className="w-4 h-4 object-contain shrink-0" />
            <span className="text-[13px] font-semibold text-white truncate">{stage.title}</span>
          </div>
          <button
            type="button"
            onClick={closeWindow}
            aria-label="Close window"
            className="app-no-drag flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[#c42b1c] hover:text-white"
          >
            <X size={14} />
          </button>
        </header>
        <div className="flex-1 flex items-start gap-3 p-4 overflow-y-auto">
          <AlertCircle size={18} className="text-[#f08080] shrink-0 mt-0.5" />
          <p className="text-[12.5px] text-[var(--text-primary)] leading-relaxed break-words">
            {stage.message}
          </p>
        </div>
        <footer className="flex items-center justify-end px-4 py-2.5 bg-[#1f2125] border-t border-[var(--border-subtle)] shrink-0">
          <button
            type="button"
            onClick={closeWindow}
            className="desktop-btn h-8 px-4 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-[12px]"
          >
            Close
          </button>
        </footer>
      </div>
    );
  }

  // Compact standalone progress window matching ProgressDialog & WinRAR layout
  const title = stage.kind === 'running' ? stage.title : 'RJSP Archive Manager';
  const subtitle = stage.kind === 'running' ? stage.subtitle : 'Starting operation...';
  const percent = stage.kind === 'running' ? stage.percent : 0;
  const currentFile = stage.kind === 'running' ? stage.currentFile : 'Preparing codec...';
  const itemCount = stage.kind === 'running' ? stage.itemCount : 1;
  const done = stage.kind === 'running' && Boolean(stage.done);
  const etaMs =
    !done && percent >= 4 && percent < 100 && elapsedMs >= 250
      ? Math.round((elapsedMs * (100 - percent)) / percent)
      : 0;

  return (
    <div className="w-screen h-screen flex flex-col bg-[#25272c] border border-[var(--border-strong)] select-none">
      <header className="app-drag-region flex items-center justify-between gap-2 px-4 py-2.5 bg-[#1f2125] border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icons/icon-32.png"
            alt="RJSP Archive Manager"
            className="w-4 h-4 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h1 className="text-[13px] font-semibold text-white truncate">{title}</h1>
            <p className="text-[11px] text-[var(--text-muted)] truncate font-mono-tabular">{subtitle}</p>
          </div>
        </div>
        <div className="app-no-drag flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => window.rjspDesktop?.minimize?.()}
            aria-label="Minimize window"
            className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[#3a3d45] hover:text-white"
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            onClick={handleCancelRunning}
            aria-label="Cancel and close"
            className="desktop-btn flex items-center justify-center w-7 h-7 rounded text-[var(--text-secondary)] hover:bg-[#c42b1c] hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col justify-center px-4 py-3 space-y-3">
        <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] min-w-0">
          {done ? (
            <CheckCircle2 size={14} className="text-[#7fd4a6] shrink-0" />
          ) : (
            <Loader2 size={14} className="text-[var(--accent)] animate-spin shrink-0" />
          )}
          <span className="truncate font-mono-tabular">{currentFile}</span>
        </div>

        <div className="w-full h-3 rounded bg-[#18191d] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-150"
            style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12px] font-mono-tabular">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Progress</span>
            <span className="text-white">{Math.round(percent)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Items</span>
            <span className="text-white">
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Elapsed</span>
            <span className="text-white">{formatDuration(elapsedMs)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Remaining</span>
            <span className="text-white">
              {done ? 'Done' : etaMs > 0 ? formatDuration(etaMs) : 'Calculating...'}
            </span>
          </div>
          <div className="flex justify-between col-span-2">
            <span className="text-[var(--text-muted)]">Priority</span>
            <span className="text-white">Background (Low CPU)</span>
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-end gap-2 px-4 py-2.5 bg-[#1f2125] border-t border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => window.rjspDesktop?.minimize?.()}
          className="desktop-btn h-7 px-3.5 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px]"
        >
          Background
        </button>
        <button
          type="button"
          onClick={handleCancelRunning}
          className="desktop-btn h-7 px-3.5 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px]"
        >
          Cancel
        </button>
      </footer>
    </div>
  );
}
