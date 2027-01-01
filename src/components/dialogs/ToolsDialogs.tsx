import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Gauge, Loader2, Play, RotateCcw } from 'lucide-react';
import { ModalFrame } from '../ModalFrame';
import { FORMAT_REGISTRY } from '../../engine/formatRegistry';
import { ACCENT_PRESETS } from '../../engine/preferences';
import { runSharedEngineBenchmark, type BenchmarkPassResult } from '../../engine/benchmark';
import { formatBytes } from '../../utils/formatters';
import { APP_VERSION } from '../../version';
import type {
  AccentPreset,
  AnyTargetFormat,
  AppPreferences,
  CodecStatus,
  CompareDiffItem,
  NativeBenchmarkResult,
  VfsNode,
  WritableFormat,
} from '../../types/archive';

const inputCls =
  'w-full h-8 px-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] text-white focus:outline-none focus:border-[var(--accent)]';
const btnPrimary =
  'desktop-btn h-8 px-4 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-[12px] disabled:opacity-50';
const btnSecondary =
  'desktop-btn h-8 px-4 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px]';

/* ---------- Convert Archive (Shared + 7Z/ZST/XZ/LZ4/BZ2/BR) ---------- */
export function ConvertDialog({
  archiveName,
  isDesktop = false,
  onConvert,
  onClose,
}: {
  archiveName: string;
  isDesktop?: boolean;
  onConvert: (target: AnyTargetFormat, level: 0 | 1 | 3 | 5 | 7 | 9) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<AnyTargetFormat>(isDesktop ? '7z' : 'tgz');
  const [level, setLevel] = useState<0 | 1 | 3 | 5 | 7 | 9>(5);

  const isCodecTarget = !['zip', 'tgz', 'tar', 'gz'].includes(target);

  return (
    <ModalFrame
      title="Convert Archive Format"
      subtitle={archiveName}
      widthClass="max-w-[460px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={() => onConvert(target, level)} className={btnPrimary}>
            Convert Archive
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label htmlFor="conv-fmt" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
            Target format
          </label>
          <select
            id="conv-fmt"
            value={target}
            onChange={(e) => setTarget(e.target.value as AnyTargetFormat)}
            className={inputCls}
          >
            <optgroup label="Built-in Shared Engine (Web + Windows)">
              <option value="zip">ZIP Archive (.zip)</option>
              <option value="tgz">TAR.GZ Archive (.tar.gz)</option>
              <option value="tar">TAR Tape Archive (.tar)</option>
              <option value="gz">GZIP Single File (.gz)</option>
            </optgroup>
            <optgroup label="Bundled Windows Codecs (7z / zstd / xz / lz4 / brotli)">
              <option value="7z">7-Zip LZMA2 Solid (.7z)</option>
              <option value="tzst">Zstandard TAR Archive (.tar.zst)</option>
              <option value="zst">Zstandard Single Stream (.zst)</option>
              <option value="txz">XZ TAR Archive (.tar.xz)</option>
              <option value="xz">XZ Single Stream (.xz)</option>
              <option value="bz2">BZIP2 Single Stream (.bz2)</option>
              <option value="lz4">LZ4 Fast Stream (.lz4)</option>
              <option value="br">Brotli Compressed Stream (.br)</option>
            </optgroup>
          </select>
        </div>

        <div>
          <label htmlFor="conv-lvl" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
            Compression level
          </label>
          <select
            id="conv-lvl"
            value={level}
            disabled={target === 'tar'}
            onChange={(e) => setLevel(Number(e.target.value) as 0 | 1 | 3 | 5 | 7 | 9)}
            className={inputCls}
          >
            <option value={0}>Store (no compression)</option>
            <option value={1}>Fastest</option>
            <option value={3}>Fast</option>
            <option value={5}>Normal (recommended)</option>
            <option value={7}>Good</option>
            <option value={9}>Best / Ultra</option>
          </select>
        </div>

        <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
          {isCodecTarget
            ? isDesktop
              ? `Executes directly through bundled Windows codecs (${target === 'zst' || target === 'tzst' ? 'zstd.exe' : target === 'lz4' ? 'lz4.exe' : target === 'br' ? 'brotli.exe' : '7z.exe'}).`
              : `Converting to .${target} runs via bundled native codecs inside the Windows Desktop App.`
            : 'Re-packs all entries directly with full filename and timestamp preservation.'}
        </p>
      </div>
    </ModalFrame>
  );
}

/* ---------- Compression Benchmark & Hardware Test ---------- */
export function BenchmarkDialog({
  isDesktop = false,
  codecStatus,
  onClose,
}: {
  isDesktop?: boolean;
  codecStatus?: CodecStatus | null;
  onClose: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [workloadMb, setWorkloadMb] = useState<number>(2);
  const [level, setLevel] = useState<1 | 3 | 5 | 7 | 9>(5);
  const [sharedResult, setSharedResult] = useState<BenchmarkPassResult | null>(null);
  const [nativeResult, setNativeResult] = useState<NativeBenchmarkResult | null>(null);
  const [error, setError] = useState('');

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setError('');
    try {
      // Yield frame so spinner updates immediately
      await new Promise((r) => setTimeout(r, 20));
      const res = await runSharedEngineBenchmark({
        workloadBytes: workloadMb * 1024 * 1024,
        level,
      });
      setSharedResult(res);

      if (isDesktop && window.rjspDesktop?.runNativeBenchmark) {
        try {
          const nat = await window.rjspDesktop.runNativeBenchmark();
          setNativeResult(nat);
        } catch {
          // Optional native pass if user clicked cancel or 7z.exe absent
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed.');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    void handleRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ModalFrame
      title="Compression Benchmark & Hardware Test"
      subtitle="Measures real Deflate compression, decompression, CRC32/SHA-256 speed, and codec readiness"
      widthClass="max-w-[580px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Close
          </button>
          <button type="button" onClick={handleRun} disabled={running} className={btnPrimary}>
            <span className="inline-flex items-center gap-1.5">
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {running ? 'Running Test...' : 'Run Benchmark'}
            </span>
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="bench-size" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Test workload size
            </label>
            <select
              id="bench-size"
              value={workloadMb}
              disabled={running}
              onChange={(e) => setWorkloadMb(Number(e.target.value))}
              className={inputCls}
            >
              <option value={1}>1 MB (Quick)</option>
              <option value={2}>2 MB (Standard)</option>
              <option value={4}>4 MB (Extended)</option>
              <option value={8}>8 MB (Sustained)</option>
            </select>
          </div>
          <div>
            <label htmlFor="bench-lvl" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Compression preset
            </label>
            <select
              id="bench-lvl"
              value={level}
              disabled={running}
              onChange={(e) => setLevel(Number(e.target.value) as 1 | 3 | 5 | 7 | 9)}
              className={inputCls}
            >
              <option value={1}>Fastest (Level 1)</option>
              <option value={3}>Fast (Level 3)</option>
              <option value={5}>Normal (Level 5)</option>
              <option value={7}>Good (Level 7)</option>
              <option value={9}>Maximum (Level 9)</option>
            </select>
          </div>
        </div>

        {sharedResult && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" data-testid="benchmark-results">
            <div className="p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
              <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                <Gauge size={11} className="text-[var(--accent)]" />
                <span>Compress</span>
              </div>
              <div className="text-[15px] font-bold font-mono-tabular text-white mt-0.5">
                {sharedResult.compressMBps} MB/s
              </div>
              <div className="text-[10.5px] font-mono-tabular text-[var(--text-muted)]">
                {sharedResult.compressMs} ms
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
              <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                <Gauge size={11} className="text-[#7fd4a6]" />
                <span>Decompress</span>
              </div>
              <div className="text-[15px] font-bold font-mono-tabular text-white mt-0.5">
                {sharedResult.decompressMBps} MB/s
              </div>
              <div className="text-[10.5px] font-mono-tabular text-[var(--text-muted)]">
                {sharedResult.decompressMs} ms
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
              <div className="text-[10.5px] text-[var(--text-muted)]">Space Saved</div>
              <div className="text-[15px] font-bold font-mono-tabular text-[var(--accent)] mt-0.5">
                {sharedResult.ratioPercent}%
              </div>
              <div className="text-[10.5px] font-mono-tabular text-[var(--text-muted)]">
                {formatBytes(sharedResult.compressedBytes)}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
              <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                <Cpu size={11} />
                <span>Hardware</span>
              </div>
              <div className="text-[15px] font-bold font-mono-tabular text-white mt-0.5">
                {sharedResult.threads} Threads
              </div>
              <div className="text-[10.5px] font-mono-tabular text-[#7fd4a6]">
                {sharedResult.integrityVerified ? 'CRC32 Verified' : 'Mismatch'}
              </div>
            </div>
          </div>
        )}

        {nativeResult && (
          <div className="p-3 rounded bg-[#191d22] border border-[#3a4a5e] space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between text-white font-semibold">
              <span>Native Windows 7-Zip LZMA2 Benchmark</span>
              <span className="font-mono-tabular text-[var(--accent)]">{nativeResult.dictionary}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono-tabular text-[12px]">
              <div>
                Compressing: <strong className="text-white">{nativeResult.compressMips} MIPS</strong> (~{nativeResult.compressSpeedMbps} MB/s)
              </div>
              <div>
                Decompressing: <strong className="text-white">{nativeResult.decompressMips} MIPS</strong> (~{nativeResult.decompressSpeedMbps} MB/s)
              </div>
            </div>
          </div>
        )}

        <div className="p-3 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[11.5px] space-y-1.5">
          <div className="flex items-center gap-1.5 text-white font-semibold">
            <CheckCircle2 size={13} className="text-[#7fd4a6]" />
            <span>
              {isDesktop && codecStatus
                ? 'Active Windows Bundled Compression Engines'
                : 'Shared Engine & Desktop Codec Readiness'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-mono-tabular text-[11px]">
            {[
              ['7-Zip', isDesktop ? Boolean(codecStatus?.sevenZip) : true],
              ['Zstd', isDesktop ? Boolean(codecStatus?.zstd) : true],
              ['LZ4', isDesktop ? Boolean(codecStatus?.lz4) : true],
              ['XZ', isDesktop ? Boolean(codecStatus?.xz) : true],
              ['Brotli', isDesktop ? Boolean(codecStatus?.brotli) : true],
            ].map(([lbl, ready]) => (
              <div
                key={String(lbl)}
                className="flex items-center justify-between px-2 py-1 rounded bg-[#23252a] border border-[var(--border-subtle)]"
              >
                <span className="text-[var(--text-primary)]">{lbl}</span>
                <span className={ready ? 'text-[#7fd4a6]' : 'text-[var(--text-muted)]'}>
                  {isDesktop ? (ready ? 'OK' : 'N/A') : 'Kit'}
                </span>
              </div>
            ))}
          </div>
          {sharedResult && (
            <p className="text-[10.5px] font-mono-tabular text-[var(--text-muted)] truncate">
              SHA-256 round-trip: {sharedResult.sha256}
            </p>
          )}
        </div>

        {error && <p className="text-[12px] text-[#f08080]">{error}</p>}
      </div>
    </ModalFrame>
  );
}

/* ---------- Split / Merge Volumes ---------- */
export function SplitDialog({
  archiveName,
  archiveSize,
  onSplit,
  onClose,
}: {
  archiveName: string;
  archiveSize: number;
  onSplit: (partBytes: number) => void;
  onClose: () => void;
}) {
  const [sizeBytes, setSizeBytes] = useState(Math.max(512, Math.ceil(archiveSize / 2)));

  return (
    <ModalFrame
      title="Split Archive into Volumes"
      subtitle={`${archiveName} · ${formatBytes(archiveSize)}`}
      widthClass="max-w-[430px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={() => onSplit(sizeBytes)} className={btnPrimary}>
            Split Archive
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[12px] text-[var(--text-secondary)]">
          Splits the binary archive into sequential <span className="font-mono-tabular">.part1, .part2, ...</span> volumes that can be merged back losslessly.
        </p>
        <div>
          <label htmlFor="part-size" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
            Volume size (bytes)
          </label>
          <input
            id="part-size"
            type="number"
            min={64}
            value={sizeBytes}
            onChange={(e) => setSizeBytes(Math.max(64, Number(e.target.value) || 512))}
            className={`${inputCls} font-mono-tabular`}
          />
        </div>
        <p className="text-[11.5px] text-[var(--text-muted)] font-mono-tabular">
          Estimated parts: {Math.max(1, Math.ceil(archiveSize / Math.max(64, sizeBytes)))}
        </p>
      </div>
    </ModalFrame>
  );
}

/* ---------- Compare Archives ---------- */
export function CompareDialog({
  archives,
  initialLeftPath,
  diff,
  onRunCompare,
  onClose,
}: {
  archives: VfsNode[];
  initialLeftPath?: string;
  diff: CompareDiffItem[] | null;
  onRunCompare: (leftPath: string, rightPath: string) => void;
  onClose: () => void;
}) {
  const [left, setLeft] = useState(initialLeftPath ?? archives[0]?.path ?? '');
  const [right, setRight] = useState(
    archives.find((a) => a.path !== (initialLeftPath ?? archives[0]?.path))?.path ??
      archives[0]?.path ??
      ''
  );

  return (
    <ModalFrame
      title="Compare Archives"
      subtitle="Diff entries by filename, uncompressed size, and CRC32"
      widthClass="max-w-[700px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Close
          </button>
          <button
            type="button"
            disabled={!left || !right}
            onClick={() => onRunCompare(left, right)}
            className={btnPrimary}
          >
            Compare
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="cmp-left" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Left archive
            </label>
            <select id="cmp-left" value={left} onChange={(e) => setLeft(e.target.value)} className={inputCls}>
              {archives.map((a) => (
                <option key={a.path} value={a.path}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cmp-right" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Right archive
            </label>
            <select id="cmp-right" value={right} onChange={(e) => setRight(e.target.value)} className={inputCls}>
              {archives.map((a) => (
                <option key={a.path} value={a.path}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {diff && (
          <div className="rounded border border-[var(--border-subtle)] overflow-hidden">
            <div className="grid grid-cols-[1.8fr_90px_80px_80px] bg-[#1f2125] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
              <span>Entry</span>
              <span>Status</span>
              <span className="text-right">Left</span>
              <span className="text-right">Right</span>
            </div>
            <div className="max-h-[280px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50 font-mono-tabular text-[11.5px]">
              {diff.map((d) => (
                <div key={d.path} className="grid grid-cols-[1.8fr_90px_80px_80px] px-3 py-1.5">
                  <span className="truncate pr-2 text-white">{d.path}</span>
                  <span
                    className={
                      d.status === 'same'
                        ? 'text-[var(--text-muted)]'
                        : d.status === 'modified'
                        ? 'text-[var(--accent)]'
                        : d.status === 'only-left'
                        ? 'text-[#f08080]'
                        : 'text-[#7fd4a6]'
                    }
                  >
                    {d.status === 'same'
                      ? 'Identical'
                      : d.status === 'modified'
                      ? 'Modified'
                      : d.status === 'only-left'
                      ? 'Left only'
                      : 'Right only'}
                  </span>
                  <span className="text-right text-[var(--text-secondary)]">
                    {d.leftSize !== undefined ? formatBytes(d.leftSize) : '—'}
                  </span>
                  <span className="text-right text-[var(--text-secondary)]">
                    {d.rightSize !== undefined ? formatBytes(d.rightSize) : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

/* ---------- Format Compatibility Matrix ---------- */
export function FormatsMatrixDialog({ onClose }: { onClose: () => void }) {
  const [filter, setFilter] = useState<'all' | 'native' | 'codec'>('all');
  const list = FORMAT_REGISTRY.filter((f) => {
    if (filter === 'native') return f.engineMode === 'native-rw';
    if (filter === 'codec') return f.engineMode !== 'native-rw';
    return true;
  });

  return (
    <ModalFrame
      title="Universal Format Compatibility"
      subtitle={`${FORMAT_REGISTRY.length} archive, package, and disk-image formats registered`}
      widthClass="max-w-[780px]"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnPrimary}>
          Close
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-1 p-1 rounded bg-[#1b1c20] border border-[var(--border-subtle)] w-fit">
          {(
            [
              ['all', 'All Formats'],
              ['native', 'Built-in Shared Engine'],
              ['codec', 'Windows Codec / Inspect'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1 rounded text-[11.5px] font-medium transition-colors ${
                filter === id
                  ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="rounded border border-[var(--border-subtle)] overflow-hidden">
          <div className="grid grid-cols-[1.2fr_90px_100px_1.6fr] bg-[#1f2125] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
            <span>Format</span>
            <span>Ext</span>
            <span>Read / Write</span>
            <span>Engine Note</span>
          </div>
          <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50 text-[11.5px]">
            {list.map((f) => (
              <div key={f.id} className="grid grid-cols-[1.2fr_90px_100px_1.6fr] gap-2 px-3 py-2">
                <span className="font-medium text-white">{f.label}</span>
                <span className="font-mono-tabular text-[var(--text-muted)]">
                  {f.extensions.slice(0, 2).join(', ')}
                </span>
                <span className="text-[var(--text-secondary)]">
                  {f.engineMode === 'native-rw'
                    ? 'Full R/W'
                    : f.canRead
                    ? f.canWrite
                      ? 'Codec R/W'
                      : 'Read only'
                    : 'Inspect'}
                </span>
                <span className="text-[var(--text-muted)] leading-snug">{f.codecNote}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Options & Windows Integration ---------- */
export function SettingsDialog({
  prefs,
  isDesktop = false,
  onSave,
  onResetWorkspace,
  onSyncWindowsMenu,
  onClose,
}: {
  prefs: AppPreferences;
  isDesktop?: boolean;
  onSave: (next: AppPreferences) => void;
  onResetWorkspace?: () => void;
  onSyncWindowsMenu?: (items: AppPreferences['contextMenuItems']) => Promise<string | void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'appearance' | 'integration' | 'compression'>('appearance');
  const [draft, setDraft] = useState<AppPreferences>(prefs);
  const [syncingMenu, setSyncingMenu] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const toggleAssoc = (ext: string) => {
    setDraft((d) => ({
      ...d,
      fileAssociations: { ...d.fileAssociations, [ext]: !d.fileAssociations[ext] },
    }));
  };

  return (
    <ModalFrame
      title="Settings — RJSP Archive Manager"
      subtitle="Appearance, compression defaults, workspace persistence, and Windows 10/11 integration"
      widthClass="max-w-[600px]"
      onClose={onClose}
      footer={
        <>
          {onResetWorkspace && (
            <button
              type="button"
              onClick={onResetWorkspace}
              className={`${btnSecondary} mr-auto inline-flex items-center gap-1.5`}
            >
              <RotateCcw size={12} />
              Clear Workspace
            </button>
          )}
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={() => onSave(draft)} className={btnPrimary}>
            Save Settings
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-1 p-1 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
          {(
            [
              ['appearance', 'Appearance'],
              ['compression', 'Compression'],
              ['integration', 'Windows Integration'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 h-7 rounded text-[12px] font-medium transition-colors ${
                tab === id
                  ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {tab === 'appearance' && (
          <div className="space-y-4">
            <div>
              <span className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2">
                Accent color (dark charcoal theme)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(ACCENT_PRESETS) as AccentPreset[]).map((key) => {
                  const p = ACCENT_PRESETS[key];
                  const active = draft.accent === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, accent: key }))}
                      className={`desktop-btn flex flex-col items-center gap-1.5 p-2 rounded border text-[11px] ${
                        active
                          ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-white'
                          : 'bg-[#1c1e22] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full"
                        style={{ backgroundColor: p.accent }}
                      />
                      <span className="truncate max-w-full">{p.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2 text-[12px] text-[var(--text-secondary)]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showFolderTree}
                  onChange={(e) => setDraft((d) => ({ ...d, showFolderTree: e.target.checked }))}
                  className="accent-[var(--accent)]"
                />
                Show folder tree panel on startup
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showGridLines}
                  onChange={(e) => setDraft((d) => ({ ...d, showGridLines: e.target.checked }))}
                  className="accent-[var(--accent)]"
                />
                Show subtle row divider lines in file list
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.rememberWindowState}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, rememberWindowState: e.target.checked }))
                  }
                  className="accent-[var(--accent)]"
                />
                Remember window size and monitor position (Windows app)
              </label>
            </div>
          </div>
        )}

        {tab === 'compression' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="def-fmt" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
                Default archive format
              </label>
              <select
                id="def-fmt"
                value={draft.defaultFormat}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, defaultFormat: e.target.value as WritableFormat }))
                }
                className={inputCls}
              >
                <option value="zip">ZIP (.zip)</option>
                <option value="tgz">TAR.GZ (.tar.gz)</option>
                <option value="tar">TAR (.tar)</option>
                <option value="gz">GZIP (.gz)</option>
              </select>
            </div>
            <div>
              <label htmlFor="def-lvl" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
                Default compression level
              </label>
              <select
                id="def-lvl"
                value={draft.defaultCompressionLevel}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    defaultCompressionLevel: Number(e.target.value) as 0 | 1 | 3 | 5 | 7 | 9,
                  }))
                }
                className={inputCls}
              >
                <option value={0}>Store</option>
                <option value={1}>Fastest</option>
                <option value={3}>Fast</option>
                <option value={5}>Normal</option>
                <option value={7}>Good</option>
                <option value={9}>Best</option>
              </select>
            </div>
          </div>
        )}

        {tab === 'integration' && (
          <div className="space-y-4">
            <div>
              <span className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2">
                Associate RJSP Archive Manager with
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono-tabular text-[11.5px]">
                {Object.entries(draft.fileAssociations).map(([ext, enabled]) => (
                  <label
                    key={ext}
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleAssoc(ext)}
                      className="accent-[var(--accent)]"
                    />
                    <span>.{ext}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <span className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2">
                Windows 10 / 11 Explorer cascading context menu (WinRAR-style)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px] text-[var(--text-secondary)]">
                {(
                  [
                    ['extractHere', 'Extract Here'],
                    ['extractToFolder', 'Extract files... / Extract to subfolder\\'],
                    ['addToArchive', 'Add to archive... (.zip / .7z)'],
                    ['openWithManager', 'Open with RJSP Archive Manager'],
                    ['sendToMenu', 'Send To menu shortcut'],
                    ['win11ClassicMenu', 'Win11: Show immediately (classic menu)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.contextMenuItems[key])}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          contextMenuItems: {
                            ...d.contextMenuItems,
                            [key]: e.target.checked,
                          },
                        }))
                      }
                      className="accent-[var(--accent)]"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className="mt-3 p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Applies to files, folders, folder backgrounds, and applications (.exe) in Windows Explorer. On Windows 11 default mode, items appear under &ldquo;Show more options&rdquo; unless the classic menu option above is enabled.
                </span>
                {isDesktop && onSyncWindowsMenu && (
                  <button
                    type="button"
                    disabled={syncingMenu}
                    onClick={async () => {
                      setSyncingMenu(true);
                      setSyncStatus(null);
                      try {
                        const msg = await onSyncWindowsMenu(draft.contextMenuItems);
                        setSyncStatus({
                          text: msg || 'Windows Explorer context menu updated.',
                          isError: false,
                        });
                      } catch (err) {
                        const raw = err instanceof Error ? err.message : 'Unable to update registry.';
                        const clean = raw
                          .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
                          .replace(/#< CLIXML[\s\S]*$/i, '')
                          .replace(/-EncodedCommand\s+[A-Za-z0-9+/=]+/gi, '')
                          .trim();
                        setSyncStatus({
                          text: clean || 'Unable to update Windows Explorer registry.',
                          isError: true,
                        });
                      } finally {
                        setSyncingMenu(false);
                      }
                    }}
                    className={`${btnSecondary} shrink-0`}
                  >
                    {syncingMenu ? 'Applying...' : 'Apply to Explorer Now'}
                  </button>
                )}
              </div>
              {syncStatus && (
                <p
                  className={`mt-1.5 text-[11px] ${
                    syncStatus.isError ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {syncStatus.text}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

/* ---------- About & Desktop Build Kit ---------- */
export function AboutDialog({
  onOpenBuildKit,
  onClose,
}: {
  onOpenBuildKit?: () => void;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="About RJSP Archive Manager"
      subtitle={`Version ${APP_VERSION} · Shared Web & Native Windows Edition`}
      widthClass="max-w-[520px]"
      onClose={onClose}
      footer={
        <>
          {onOpenBuildKit && (
            <button type="button" onClick={onOpenBuildKit} className={btnSecondary}>
              Download Build Kit (.zip / .bat)
            </button>
          )}
          <button type="button" onClick={onClose} className={btnPrimary}>
            Close
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <img
            src="/icons/icon-128.png"
            alt="RJSP Archive Manager"
            className="w-16 h-16 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div>
            <h3 className="text-[16px] font-bold text-white">RJSP Archive Manager</h3>
            <p className="text-[12.5px] text-[var(--accent)] font-medium">
              Made by RJSP (Rodney Jan S. Parian)
            </p>
            <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
              WinRAR-style universal archive manager · Build {APP_VERSION} (x64)
            </p>
          </div>
        </div>

        <div className="p-3 rounded bg-[#1b1c20] border border-[var(--border-subtle)] space-y-1.5 text-[12px] text-[var(--text-secondary)]">
          <p className="font-semibold text-white">Windows Desktop Build Kit (/desktop/)</p>
          <p>
            Includes full source code, pre-compiled <span className="font-mono-tabular">dist/</span> UI, Electron main/preload/nativeEngine wrapper, real Windows drives &amp; 11 pre-bundled x64 compression binaries/DLLs (7-Zip, zstd, LZ4, XZ, Brotli), multi-resolution Windows icon (<span className="font-mono-tabular">icon.ico</span>: 16–256 px), NSIS installer config, and automated scripts.
          </p>
          <p className="text-[11.5px] text-[var(--text-muted)]">
            Independent application inspired by classic Windows archive workflows. Uses zero proprietary WinRAR code, trademarks, or assets.
          </p>
        </div>
      </div>
    </ModalFrame>
  );
}
