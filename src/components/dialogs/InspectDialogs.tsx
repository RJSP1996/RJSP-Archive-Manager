import { useState } from 'react';
import { CheckCircle2, AlertTriangle, Copy, Download, Search } from 'lucide-react';
import { ModalFrame } from '../ModalFrame';
import { FileTypeIcon } from '../FileTypeIcon';
import { formatBytes, formatBytesExact, formatRatio } from '../../utils/formatters';
import type {
  SearchFilter,
  SearchResultItem,
  TestArchiveResult,
} from '../../types/archive';

const inputCls =
  'w-full h-8 px-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] text-white placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]';
const btnPrimary =
  'desktop-btn h-8 px-4 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-[12px]';
const btnSecondary =
  'desktop-btn h-8 px-4 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px]';

/* ---------- File Viewer ---------- */
export function FileViewerDialog({
  filename,
  contentText,
  imageUrl,
  sizeBytes,
  crc32,
  sha256,
  onDownload,
  onClose,
}: {
  filename: string;
  contentText?: string;
  imageUrl?: string;
  sizeBytes: number;
  crc32: string;
  sha256: string;
  onDownload: () => void;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title={`View — ${filename}`}
      subtitle={`${formatBytes(sizeBytes)} · CRC32 ${crc32}`}
      widthClass="max-w-[740px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onDownload} className={btnSecondary}>
            <span className="inline-flex items-center gap-1.5">
              <Download size={13} />
              Download File
            </span>
          </button>
          <button type="button" onClick={onClose} className={btnPrimary}>
            Close
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {imageUrl ? (
          <div className="flex items-center justify-center p-6 rounded bg-[#1a1b1f] border border-[var(--border-subtle)]">
            <img
              src={imageUrl}
              alt={filename}
              className="max-h-[420px] max-w-full object-contain rounded"
            />
          </div>
        ) : contentText !== undefined ? (
          <pre className="p-3 rounded bg-[#18191d] border border-[var(--border-subtle)] text-[12px] font-mono-tabular text-[#dfe3eb] overflow-auto max-h-[440px] whitespace-pre-wrap break-words leading-relaxed">
            {contentText || '(empty file)'}
          </pre>
        ) : (
          <div className="p-8 text-center rounded bg-[#18191d] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            Binary file preview unavailable. Use Download File to save a local copy.
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-[var(--text-muted)]">
          <span>SHA-256: {sha256}</span>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Test Integrity Results ---------- */
export function TestResultDialog({
  result,
  onClose,
}: {
  result: TestArchiveResult;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="Archive Integrity Test Results"
      subtitle={`${result.archiveName} · ${result.formatLabel}`}
      widthClass="max-w-[680px]"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnPrimary}>
          Close
        </button>
      }
    >
      <div className="space-y-3">
        <div
          className={`flex items-center gap-2.5 p-3 rounded-md border ${
            result.errorCount === 0
              ? 'bg-[#1b2b23] border-[#2e5a44] text-[#9be0bb]'
              : 'bg-[#2f1e1f] border-[#663638] text-[#f2a0a0]'
          }`}
        >
          {result.errorCount === 0 ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <div>
            <p className="font-semibold text-[12.5px]">{result.summary}</p>
            <p className="text-[11px] opacity-80 font-mono-tabular">
              Tested {result.testedCount} files in {result.durationMs} ms
            </p>
          </div>
        </div>

        <div className="rounded border border-[var(--border-subtle)] overflow-hidden">
          <div className="grid grid-cols-[1.6fr_90px_90px_1fr] bg-[#1f2125] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
            <span>File</span>
            <span>CRC32</span>
            <span>Status</span>
            <span>SHA-256</span>
          </div>
          <div className="max-h-[300px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
            {result.files.map((f) => (
              <div
                key={f.path}
                className="grid grid-cols-[1.6fr_90px_90px_1fr] items-center px-3 py-1.5 text-[11.5px] font-mono-tabular"
              >
                <span className="truncate pr-2 text-[var(--text-primary)]">{f.path}</span>
                <span className="text-[var(--text-muted)]">{f.actualCrc32}</span>
                <span
                  className={
                    f.status === 'ok'
                      ? 'text-[#7fd4a6]'
                      : f.status === 'encrypted'
                      ? 'text-[var(--accent)]'
                      : 'text-[#f08080]'
                  }
                >
                  {f.status.toUpperCase()}
                </span>
                <span className="truncate text-[var(--text-muted)]" title={f.sha256}>
                  {f.sha256}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Info & Checksums ---------- */
export interface ArchiveInfoPayload {
  name: string;
  path: string;
  formatLabel: string;
  signatureDetail: string;
  codecNote: string;
  totalFiles: number;
  totalFolders: number;
  uncompressedSize: number;
  packedSize: number;
  methodSummary: string;
  encrypted: boolean;
  solid: boolean;
  comment: string;
  crc32: string;
  crc64: string;
  sha256: string;
}

export function InfoDialog({
  info,
  onCopy,
  onClose,
}: {
  info: ArchiveInfoPayload;
  onCopy: (text: string) => void;
  onClose: () => void;
}) {
  const rows: Array<[string, string]> = [
    ['Archive name', info.name],
    ['Location', info.path],
    ['Format', info.formatLabel],
    ['Signature check', info.signatureDetail],
    ['Files / Folders', `${info.totalFiles} files, ${info.totalFolders} folders`],
    ['Original size', `${formatBytes(info.uncompressedSize)} (${formatBytesExact(info.uncompressedSize)} bytes)`],
    ['Packed size', `${formatBytes(info.packedSize)} (${formatBytesExact(info.packedSize)} bytes)`],
    ['Space saved', formatRatio(info.uncompressedSize, info.packedSize)],
    ['Compression', info.methodSummary],
    ['Encryption', info.encrypted ? 'Password protected' : 'None'],
    ['Solid archive', info.solid ? 'Yes' : 'No'],
  ];

  return (
    <ModalFrame
      title="Archive Information & Checksums"
      subtitle={info.name}
      widthClass="max-w-[580px]"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={() => onCopy(`CRC32: ${info.crc32}\nCRC64: ${info.crc64}\nSHA-256: ${info.sha256}`)}
            className={btnSecondary}
          >
            <span className="inline-flex items-center gap-1.5">
              <Copy size={13} />
              Copy Checksums
            </span>
          </button>
          <button type="button" onClick={onClose} className={btnPrimary}>
            Close
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]/60">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[140px_1fr] px-3 py-1.5 text-[12px]">
              <span className="text-[var(--text-muted)]">{k}</span>
              <span className="text-[var(--text-primary)] font-mono-tabular break-all">{v}</span>
            </div>
          ))}
        </div>

        <div className="p-3 rounded bg-[#1b1c20] border border-[var(--border-subtle)] space-y-1.5 font-mono-tabular text-[11.5px]">
          <div className="flex gap-3">
            <span className="w-16 text-[var(--text-muted)] shrink-0">CRC32</span>
            <span className="text-white break-all">{info.crc32}</span>
          </div>
          <div className="flex gap-3">
            <span className="w-16 text-[var(--text-muted)] shrink-0">CRC64</span>
            <span className="text-white break-all">{info.crc64}</span>
          </div>
          <div className="flex gap-3">
            <span className="w-16 text-[var(--text-muted)] shrink-0">SHA-256</span>
            <span className="text-white break-all">{info.sha256}</span>
          </div>
        </div>

        <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">{info.codecNote}</p>
      </div>
    </ModalFrame>
  );
}

/* ---------- Repair Result ---------- */
export function RepairDialog({
  archiveName,
  report,
  recoveredCount,
  repairedName,
  onClose,
}: {
  archiveName: string;
  report: string[];
  recoveredCount: number;
  repairedName: string;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="Archive Repair Complete"
      subtitle={archiveName}
      widthClass="max-w-[500px]"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnPrimary}>
          Done
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[#8fe0b5] font-medium">
          <CheckCircle2 size={17} />
          <span>
            Saved repaired archive as <span className="font-mono-tabular">{repairedName}</span> ({recoveredCount} files)
          </span>
        </div>
        <div className="p-3 rounded bg-[#18191d] border border-[var(--border-subtle)] space-y-1 font-mono-tabular text-[11.5px] text-[var(--text-secondary)]">
          {report.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Find / Search ---------- */
export function FindDialog({
  onSearch,
  results,
  onOpenResult,
  onClose,
}: {
  onSearch: (filter: SearchFilter) => void;
  results: SearchResultItem[];
  onOpenResult: (item: SearchResultItem) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [extension, setExtension] = useState('');
  const [minKb, setMinKb] = useState('');
  const [modifiedAfter, setModifiedAfter] = useState('');
  const [searchInsideArchives, setSearchInsideArchives] = useState(true);
  const [includeNestedFolders, setIncludeNestedFolders] = useState(true);

  const runSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch({
      query: query.trim(),
      extension: extension.trim().replace(/^\./, ''),
      minSizeBytes: minKb ? Number(minKb) * 1024 : null,
      maxSizeBytes: null,
      modifiedAfter,
      searchInsideArchives,
      includeNestedFolders,
    });
  };

  return (
    <ModalFrame
      title="Find Files & Archive Entries"
      subtitle="Search across folders and inside readable archives"
      widthClass="max-w-[680px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Close
          </button>
          <button type="submit" form="find-form" className={btnPrimary}>
            <span className="inline-flex items-center gap-1.5">
              <Search size={13} />
              Find Now
            </span>
          </button>
        </>
      }
    >
      <form id="find-form" onSubmit={runSearch} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label htmlFor="find-q" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Filename contains
            </label>
            <input
              id="find-q"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. manifest, README, backup"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="find-ext" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Extension
            </label>
            <input
              id="find-ext"
              type="text"
              value={extension}
              onChange={(e) => setExtension(e.target.value)}
              placeholder="json, md, zip"
              className={inputCls}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="find-min" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Minimum size (KB)
            </label>
            <input
              id="find-min"
              type="number"
              min="0"
              value={minKb}
              onChange={(e) => setMinKb(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="find-date" className="block text-[11.5px] text-[var(--text-secondary)] mb-1">
              Modified after
            </label>
            <input
              id="find-date"
              type="date"
              value={modifiedAfter}
              onChange={(e) => setModifiedAfter(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-[12px] text-[var(--text-secondary)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={searchInsideArchives}
              onChange={(e) => setSearchInsideArchives(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Search inside archives
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeNestedFolders}
              onChange={(e) => setIncludeNestedFolders(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Include nested subfolders
          </label>
        </div>
      </form>

      <div className="mt-4 rounded border border-[var(--border-subtle)] overflow-hidden">
        <div className="grid grid-cols-[1.5fr_1.4fr_80px] bg-[#1f2125] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
          <span>Name</span>
          <span>Location</span>
          <span className="text-right">Size</span>
        </div>
        <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] text-[var(--text-muted)]">
              Enter search criteria and click Find Now.
            </div>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenResult(r)}
                className="grid grid-cols-[1.5fr_1.4fr_80px] w-full items-center px-3 py-1.5 text-left text-[12px] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <span className="flex items-center gap-2 truncate pr-2">
                  <FileTypeIcon name={r.name} isDirectory={r.isDirectory} isArchive={Boolean(r.archivePath && !r.entryPath)} size={14} />
                  <span className="truncate text-white">{r.name}</span>
                </span>
                <span className="truncate text-[11px] text-[var(--text-muted)] pr-2">
                  {r.locationLabel}
                </span>
                <span className="text-right font-mono-tabular text-[11.5px] text-[var(--text-secondary)]">
                  {r.isDirectory ? '—' : formatBytes(r.size)}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Wizard ---------- */
export function WizardDialog({
  hasArchive,
  onUnpack,
  onCreate,
  onTest,
  onClose,
}: {
  hasArchive: boolean;
  onUnpack: () => void;
  onCreate: () => void;
  onTest: () => void;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="Archive Wizard"
      subtitle="Choose a common operation to get started"
      widthClass="max-w-[460px]"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnSecondary}>
          Cancel
        </button>
      }
    >
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onCreate}
          className="desktop-btn w-full text-left p-3.5 rounded-md bg-[#1e2024] border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-colors"
        >
          <p className="font-semibold text-white">Create a new archive</p>
          <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">
            Compress selected files into ZIP, TAR, TAR.GZ, or GZIP with optional AES-256 encryption.
          </p>
        </button>
        <button
          type="button"
          disabled={!hasArchive}
          onClick={onUnpack}
          className="desktop-btn w-full text-left p-3.5 rounded-md bg-[#1e2024] border border-[var(--border-subtle)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors"
        >
          <p className="font-semibold text-white">Unpack an archive</p>
          <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">
            Extract the open or selected archive while preserving folder structure.
          </p>
        </button>
        <button
          type="button"
          disabled={!hasArchive}
          onClick={onTest}
          className="desktop-btn w-full text-left p-3.5 rounded-md bg-[#1e2024] border border-[var(--border-subtle)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors"
        >
          <p className="font-semibold text-white">Verify archive integrity</p>
          <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">
            Run CRC32 and SHA-256 checks across all files inside the archive.
          </p>
        </button>
      </div>
    </ModalFrame>
  );
}
