import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, FolderOpen, Loader2, Lock, Pause, Play } from 'lucide-react';
import { ModalFrame } from '../ModalFrame';
import { formatBytes, formatDuration } from '../../utils/formatters';
import type {
  AnyTargetFormat,
  CreateArchiveOptions,
  ExtractOptions,
  OverwritePolicy,
  ProgressSnapshot,
  WritableFormat,
} from '../../types/archive';

const inputCls =
  'w-full h-8 px-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] text-white placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors';
const labelCls = 'block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1';
const btnPrimary =
  'desktop-btn h-8 px-4 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-[12px] disabled:opacity-40';
const btnSecondary =
  'desktop-btn h-8 px-4 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px]';

const FORMAT_EXT_MAP: Record<AnyTargetFormat, string> = {
  zip: '.zip',
  tar: '.tar',
  tgz: '.tar.gz',
  gz: '.gz',
  '7z': '.7z',
  zst: '.zst',
  tzst: '.tar.zst',
  xz: '.xz',
  txz: '.tar.xz',
  bz2: '.bz2',
  lz4: '.lz4',
  br: '.br',
};

/* ---------- Add / Create Archive ---------- */
export function AddArchiveDialog({
  defaultName,
  defaultFormat,
  defaultLevel,
  sourceCount,
  isAddingToExisting,
  isDesktop = false,
  onClose,
  onSubmit,
}: {
  defaultName: string;
  defaultFormat: WritableFormat;
  defaultLevel: 0 | 1 | 3 | 5 | 7 | 9;
  sourceCount: number;
  isAddingToExisting: boolean;
  isDesktop?: boolean;
  onClose: () => void;
  onSubmit: (opts: CreateArchiveOptions) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [format, setFormat] = useState<AnyTargetFormat>(defaultFormat);
  const [level, setLevel] = useState<0 | 1 | 3 | 5 | 7 | 9>(defaultLevel);
  const [method, setMethod] = useState<'Deflate' | 'Store' | 'Gzip' | 'Tar' | 'LZMA2' | 'Zstandard'>('Deflate');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [encType, setEncType] = useState<'aes-256' | 'zipcrypto'>('aes-256');
  const [splitPreset, setSplitPreset] = useState<string>('0');
  const [solid, setSolid] = useState(false);
  const [dictSize, setDictSize] = useState('32 MB');
  const [preservePaths, setPreservePaths] = useState(true);
  const [preserveTimestamps, setPreserveTimestamps] = useState(true);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  const selectFormat = (nextFmt: AnyTargetFormat) => {
    setFormat(nextFmt);
    const stem = name.replace(/\.(tar\.gz|tar\.bz2|tar\.xz|tar\.zst|tgz|tzst|txz|zipx|zip|7z|tar|gz|zst|xz|bz2|lz4|br)$/i, '');
    setName(`${stem || 'Archive'}${FORMAT_EXT_MAP[nextFmt]}`);
    if (nextFmt === '7z' || nextFmt === 'xz' || nextFmt === 'txz') {
      setMethod('LZMA2');
      setSolid(true);
    } else if (nextFmt === 'zst' || nextFmt === 'tzst') {
      setMethod('Zstandard');
    } else if (nextFmt === 'tar') {
      setMethod('Tar');
    } else if (nextFmt === 'gz') {
      setMethod('Gzip');
    } else {
      setMethod('Deflate');
    }
  };

  const handleOk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter an archive filename.');
      return;
    }
    if (password && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    const supportsPw = format === 'zip' || format === '7z';
    onSubmit({
      name: name.trim(),
      format,
      compressionLevel: method === 'Store' ? 0 : level,
      method: format === 'tar' ? 'Tar' : format === 'gz' ? 'Gzip' : method,
      password: supportsPw && password ? password : undefined,
      encryptionType: encType,
      comment: format === 'zip' ? comment : undefined,
      solid,
      dictionarySize: dictSize,
      splitSizeBytes: Number(splitPreset) || 0,
      preservePaths,
      preserveTimestamps,
    });
  };

  const quickFormats: Array<{ id: AnyTargetFormat; label: string; desktopOnly?: boolean }> = [
    { id: 'zip', label: 'ZIP' },
    { id: 'tar', label: 'TAR' },
    { id: 'tgz', label: 'TAR.GZ' },
    { id: 'gz', label: 'GZIP' },
    { id: '7z', label: '7Z', desktopOnly: true },
    { id: 'tzst', label: 'TAR.ZST', desktopOnly: true },
    { id: 'xz', label: 'XZ', desktopOnly: true },
    { id: 'zst', label: 'ZST', desktopOnly: true },
  ];

  return (
    <ModalFrame
      title={isAddingToExisting ? 'Add Files to Current Archive' : 'Archive Name and Parameters'}
      subtitle={
        sourceCount > 0
          ? `${sourceCount} item${sourceCount === 1 ? '' : 's'} queued for archiving`
          : 'Creates a new real binary archive in the current folder'
      }
      widthClass="max-w-[580px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" form="add-archive-form" className={btnPrimary}>
            {isAddingToExisting ? 'Add Files' : 'Create Archive'}
          </button>
        </>
      }
    >
      <form id="add-archive-form" onSubmit={handleOk} className="space-y-4">
        <div>
          <label htmlFor="arc-name" className={labelCls}>
            Archive name
          </label>
          <input
            id="arc-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${inputCls} font-mono-tabular`}
            placeholder="My_Archive.zip"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className={labelCls}>Archive format</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded bg-[#1b1c20] border border-[var(--border-subtle)]">
              {quickFormats.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => selectFormat(fmt.id)}
                  title={
                    fmt.desktopOnly && !isDesktop
                      ? 'Uses bundled Windows codecs in Desktop App'
                      : fmt.label
                  }
                  className={`h-7 rounded text-[11px] font-semibold transition-colors ${
                    format === fmt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              {isDesktop
                ? 'Bundled Windows codecs active: 7z.exe, zstd.exe, xz.exe, lz4.exe, brotli.exe.'
                : 'ZIP/TAR/TAR.GZ/GZ run in-browser; 7Z/ZST/XZ execute via bundled codecs in Desktop App.'}
            </p>
          </div>

          <div>
            <label htmlFor="comp-level" className={labelCls}>
              Compression level
            </label>
            <select
              id="comp-level"
              value={level}
              onChange={(e) => setLevel(Number(e.target.value) as 0 | 1 | 3 | 5 | 7 | 9)}
              disabled={format === 'tar'}
              className={inputCls}
            >
              <option value={0}>Store (no compression)</option>
              <option value={1}>Fastest</option>
              <option value={3}>Fast</option>
              <option value={5}>Normal (recommended)</option>
              <option value={7}>Good</option>
              <option value={9}>Best (smallest)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="comp-method" className={labelCls}>
              Method
            </label>
            <select
              id="comp-method"
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as 'Deflate' | 'Store' | 'Gzip' | 'Tar' | 'LZMA2' | 'Zstandard')
              }
              disabled={format === 'tar' || format === 'gz'}
              className={inputCls}
            >
              <option value="Deflate">Deflate</option>
              <option value="Store">Store</option>
              <option value="LZMA2">LZMA2 (7Z/XZ)</option>
              <option value="Zstandard">Zstandard (ZST)</option>
            </select>
          </div>
          <div>
            <label htmlFor="dict-size" className={labelCls}>
              Dictionary size
            </label>
            <select
              id="dict-size"
              value={dictSize}
              onChange={(e) => setDictSize(e.target.value)}
              className={inputCls}
            >
              <option value="32 KB">32 KB (Deflate)</option>
              <option value="16 MB">16 MB (Desktop 7Z)</option>
              <option value="32 MB">32 MB (Desktop 7Z)</option>
              <option value="64 MB">64 MB (Desktop 7Z)</option>
            </select>
          </div>
          <div>
            <label htmlFor="split-size" className={labelCls}>
              Split to volumes
            </label>
            <select
              id="split-size"
              value={splitPreset}
              onChange={(e) => setSplitPreset(e.target.value)}
              className={inputCls}
            >
              <option value="0">Single file</option>
              <option value="1024">1 KB (test split)</option>
              <option value="1048576">1 MB parts</option>
              <option value="10485760">10 MB parts</option>
              <option value="104857600">100 MB parts</option>
            </select>
          </div>
        </div>

        {(format === 'zip' || format === '7z') && (
          <div className="p-3 rounded-md bg-[#1e2024] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-white">Encryption (optional)</span>
              <select
                value={encType}
                onChange={(e) => setEncType(e.target.value as 'aes-256' | 'zipcrypto')}
                aria-label="Encryption type"
                className="h-6 px-2 rounded bg-[#27292e] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)]"
              >
                <option value="aes-256">AES-256 (recommended)</option>
                <option value="zipcrypto">ZipCrypto (legacy)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password..."
                  aria-label="Archive password"
                  className={`${inputCls} pr-8`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2 top-2 text-[var(--text-muted)] hover:text-white"
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <input
                type={showPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password..."
                aria-label="Confirm archive password"
                className={inputCls}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={preservePaths}
              onChange={(e) => setPreservePaths(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Preserve paths
          </label>
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={preserveTimestamps}
              onChange={(e) => setPreserveTimestamps(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Preserve timestamps
          </label>
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={solid}
              onChange={(e) => setSolid(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Solid mode (TAR.GZ)
          </label>
        </div>

        {format === 'zip' && (
          <div>
            <label htmlFor="arc-comment" className={labelCls}>
              Archive comment (optional)
            </label>
            <textarea
              id="arc-comment"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full p-2 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12px] text-white focus:outline-none focus:border-[var(--accent)]"
              placeholder="Notes saved inside the archive header..."
            />
          </div>
        )}

        {error && <p className="text-[12px] text-[#f08080]">{error}</p>}
      </form>
    </ModalFrame>
  );
}

/* ---------- Extract To ---------- */
export function ExtractDialog({
  archiveName,
  defaultDestination,
  selectedCount,
  defaultOverwrite,
  isEncrypted,
  onClose,
  onSubmit,
}: {
  archiveName: string;
  defaultDestination: string;
  selectedCount: number;
  defaultOverwrite: OverwritePolicy;
  isEncrypted: boolean;
  onClose: () => void;
  onSubmit: (opts: ExtractOptions) => void;
}) {
  const [dest, setDest] = useState(defaultDestination);
  const [preserveFolders, setPreserveFolders] = useState(true);
  const [overwrite, setOverwrite] = useState<OverwritePolicy>(defaultOverwrite);
  const [selectedOnly, setSelectedOnly] = useState(selectedCount > 0);
  const [downloadToDisk, setDownloadToDisk] = useState(false);
  const [password, setPassword] = useState('');

  const handleBrowse = async () => {
    const picked = await window.rjspDesktop?.selectFolder();
    if (picked) setDest(picked);
  };

  return (
    <ModalFrame
      title="Extraction Path and Options"
      subtitle={archiveName}
      widthClass="max-w-[500px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onSubmit({
                destinationPath: dest.trim() || defaultDestination,
                preserveFolders,
                overwrite,
                selectedOnly,
                downloadToDisk,
                password: password || undefined,
              })
            }
            className={btnPrimary}
          >
            Extract
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="ext-dest" className={labelCls}>
            Destination path
          </label>
          <div className="flex gap-2">
            <input
              id="ext-dest"
              type="text"
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              className={`${inputCls} font-mono-tabular`}
            />
            {window.rjspDesktop && (
              <button type="button" onClick={handleBrowse} className={btnSecondary}>
                <FolderOpen size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className={labelCls}>Overwrite mode</span>
            <div className="space-y-1.5 text-[12px] text-[var(--text-secondary)]">
              {(
                [
                  ['ask', 'Ask before overwriting'],
                  ['overwrite', 'Overwrite existing files'],
                  ['skip', 'Skip existing files'],
                  ['rename', 'Auto-rename extracted files'],
                ] as Array<[OverwritePolicy, string]>
              ).map(([val, lbl]) => (
                <label key={val} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="overwrite"
                    checked={overwrite === val}
                    onChange={() => setOverwrite(val)}
                    className="accent-[var(--accent)]"
                  />
                  {lbl}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-[12px] text-[var(--text-secondary)]">
            <span className={labelCls}>Options</span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={preserveFolders}
                onChange={(e) => setPreserveFolders(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Preserve folder structure
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedOnly}
                disabled={selectedCount === 0}
                onChange={(e) => setSelectedOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Extract selected only ({selectedCount})
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={downloadToDisk}
                onChange={(e) => setDownloadToDisk(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Also download extracted bundle
            </label>
          </div>
        </div>

        {isEncrypted && (
          <div>
            <label htmlFor="ext-pw" className={labelCls}>
              Archive password
            </label>
            <input
              id="ext-pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password to decrypt..."
              className={inputCls}
            />
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

/* ---------- Operation Progress ---------- */
export function ProgressDialog({
  progress,
  onTogglePause,
  onCancel,
}: {
  progress: ProgressSnapshot;
  onTogglePause: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalFrame
      title={progress.operation}
      subtitle={progress.statusText}
      widthClass="max-w-[480px]"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onTogglePause} className={btnSecondary}>
            <span className="inline-flex items-center gap-1.5">
              {progress.paused ? <Play size={12} /> : <Pause size={12} />}
              {progress.paused ? 'Resume' : 'Pause'}
            </span>
          </button>
          <button type="button" onClick={onCancel} className={btnSecondary}>
            Cancel
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="text-[12px] text-[var(--text-secondary)] truncate font-mono-tabular">
          {progress.currentFile || 'Preparing...'}
        </div>

        <div className="w-full h-3 rounded bg-[#18191d] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-150"
            style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12px] font-mono-tabular">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Progress</span>
            <span className="text-white">{Math.round(progress.percent)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Files</span>
            <span className="text-white">
              {progress.processedFiles} / {progress.totalFiles}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Elapsed</span>
            <span className="text-white">{formatDuration(progress.elapsedMs)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Remaining</span>
            <span className="text-white">{formatDuration(progress.etaMs)}</span>
          </div>
          <div className="flex justify-between col-span-2">
            <span className="text-[var(--text-muted)]">Speed</span>
            <span className="text-white">{formatBytes(progress.speedBytesPerSec)}/s</span>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------- Password Prompt ---------- */
export function PasswordPromptDialog({
  archiveName,
  errorMessage,
  actionLabel = 'access',
  onClose,
  onSubmit,
}: {
  archiveName: string;
  errorMessage?: string;
  actionLabel?: 'open' | 'extract' | 'test' | 'access';
  onClose: () => void;
  onSubmit: (password: string) => Promise<void> | void;
}) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [localError, setLocalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalError('');
    if (errorMessage) {
      setSubmitting(false);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [errorMessage]);

  const handleKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!pw) {
      setLocalError('Please enter the archive password.');
      inputRef.current?.focus();
      return;
    }
    setLocalError('');
    setSubmitting(true);
    try {
      await onSubmit(pw);
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || errorMessage;
  const actionVerb =
    actionLabel === 'extract'
      ? 'extract encrypted files from'
      : actionLabel === 'test'
        ? 'verify encrypted contents of'
        : 'unlock and view the contents of';

  return (
    <ModalFrame
      title="Enter Password"
      subtitle={`Encrypted archive: ${archiveName}`}
      widthClass="max-w-[420px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" form="pw-form" disabled={submitting} className={btnPrimary}>
            <span className="inline-flex items-center gap-1.5">
              {submitting && <Loader2 size={12} className="animate-spin" />}
              {submitting ? 'Unlocking...' : 'Unlock'}
            </span>
          </button>
        </>
      }
    >
      <form id="pw-form" onSubmit={handleFormSubmit} className="space-y-3">
        <div className="flex items-start gap-2.5 p-2.5 rounded-md bg-[#1e2024] border border-[var(--border-subtle)]">
          <div className="flex items-center justify-center w-8 h-8 rounded bg-[#27292e] border border-[var(--border-subtle)] text-[var(--accent)] shrink-0">
            <Lock size={15} />
          </div>
          <div className="min-w-0">
            <p className="text-[12px] text-[var(--text-primary)] leading-snug">
              Enter the password to {actionVerb}{' '}
              <span className="font-semibold text-white font-mono-tabular break-all">{archiveName}</span>.
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Passwords are case-sensitive and kept only for this session.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="archive-unlock-pw" className={labelCls}>
            Password
          </label>
          <div className="relative">
            <input
              ref={inputRef}
              id="archive-unlock-pw"
              type={show ? 'text' : 'password'}
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
                if (localError) setLocalError('');
              }}
              onKeyDown={handleKeyState}
              onKeyUp={handleKeyState}
              autoFocus
              disabled={submitting}
              placeholder="Enter archive password..."
              aria-label="Decryption password"
              className={`${inputCls} pr-9`}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-2 text-[var(--text-muted)] hover:text-white"
            >
              {show ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {capsLockOn && (
          <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--accent)]">
            <AlertTriangle size={12} className="shrink-0" />
            Caps Lock is turned on.
          </p>
        )}

        {displayError && (
          <p className="text-[12px] text-[#f08080]" role="alert">
            {displayError}
          </p>
        )}
      </form>
    </ModalFrame>
  );
}

/* ---------- Comment Editor ---------- */
export function CommentDialog({
  archiveName,
  initialComment,
  canEdit,
  onClose,
  onSave,
}: {
  archiveName: string;
  initialComment: string;
  canEdit: boolean;
  onClose: () => void;
  onSave: (comment: string) => void;
}) {
  const [text, setText] = useState(initialComment);
  return (
    <ModalFrame
      title="Archive Comment"
      subtitle={archiveName}
      widthClass="max-w-[500px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {canEdit ? 'Cancel' : 'Close'}
          </button>
          {canEdit && (
            <button type="button" onClick={() => onSave(text)} className={btnPrimary}>
              Save Comment
            </button>
          )}
        </>
      }
    >
      <textarea
        rows={8}
        readOnly={!canEdit}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Enter a description or notes stored inside this archive..."
        className="w-full p-2.5 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12.5px] font-mono-tabular text-white focus:outline-none focus:border-[var(--accent)]"
      />
      {!canEdit && (
        <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
          Comments are writable on ZIP-family archives.
        </p>
      )}
    </ModalFrame>
  );
}

/* ---------- Protect / Set Password ---------- */
export function ProtectDialog({
  archiveName,
  currentlyEncrypted,
  onClose,
  onApply,
}: {
  archiveName: string;
  currentlyEncrypted: boolean;
  onClose: () => void;
  onApply: (newPassword: string, encryptionType: 'aes-256' | 'zipcrypto') => void;
}) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [encType, setEncType] = useState<'aes-256' | 'zipcrypto'>('aes-256');
  const [error, setError] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    onApply(pw, encType);
  };

  return (
    <ModalFrame
      title="Protect Archive with Encryption"
      subtitle={archiveName}
      widthClass="max-w-[430px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" form="protect-form" className={btnPrimary}>
            Apply Encryption
          </button>
        </>
      }
    >
      <form id="protect-form" onSubmit={handleSave} className="space-y-3">
        <div>
          <label htmlFor="prot-type" className={labelCls}>
            Encryption cipher
          </label>
          <select
            id="prot-type"
            value={encType}
            onChange={(e) => setEncType(e.target.value as 'aes-256' | 'zipcrypto')}
            className={inputCls}
          >
            <option value="aes-256">AES-256 (recommended)</option>
            <option value="zipcrypto">ZipCrypto (legacy compatibility)</option>
          </select>
        </div>
        <div>
          <label htmlFor="prot-pw" className={labelCls}>
            New password {currentlyEncrypted ? '(leave blank to remove encryption)' : ''}
          </label>
          <input
            id="prot-pw"
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="prot-pw2" className={labelCls}>
            Confirm password
          </label>
          <input
            id="prot-pw2"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputCls}
          />
        </div>
        {error && <p className="text-[12px] text-[#f08080]">{error}</p>}
      </form>
    </ModalFrame>
  );
}

/* ---------- SFX Package Builder ---------- */
export function SfxDialog({
  archiveName,
  onClose,
  onBuild,
}: {
  archiveName: string;
  onClose: () => void;
  onBuild: (opts: { title: string; welcomeMessage: string; defaultFolder: string }) => void;
}) {
  const [title, setTitle] = useState(archiveName.replace(/\.[^.]+$/, ''));
  const [msg, setMsg] = useState('Click Extract below to unpack this RJSP self-extracting archive.');
  const [folder, setFolder] = useState('.\\Extracted');

  return (
    <ModalFrame
      title="Create Self-Extracting Archive (SFX)"
      subtitle={archiveName}
      widthClass="max-w-[460px]"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onBuild({ title, welcomeMessage: msg, defaultFolder: folder })}
            className={btnPrimary}
          >
            Build SFX Package
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[12px] text-[var(--text-secondary)]">
          Generates a portable offline self-extracting HTML stub (<span className="font-mono-tabular">.sfx.html</span>) with embedded base64 payload and RJSP styling. Native Windows <span className="font-mono-tabular">.exe</span> SFX stubs are configured inside the desktop NSIS build kit.
        </p>
        <div>
          <label htmlFor="sfx-title" className={labelCls}>
            Window title
          </label>
          <input
            id="sfx-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="sfx-folder" className={labelCls}>
            Default extraction path
          </label>
          <input
            id="sfx-folder"
            type="text"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            className={`${inputCls} font-mono-tabular`}
          />
        </div>
        <div>
          <label htmlFor="sfx-msg" className={labelCls}>
            Welcome message
          </label>
          <textarea
            id="sfx-msg"
            rows={3}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            className="w-full p-2 rounded bg-[#1b1c20] border border-[var(--border-subtle)] text-[12px] text-white focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>
    </ModalFrame>
  );
}
