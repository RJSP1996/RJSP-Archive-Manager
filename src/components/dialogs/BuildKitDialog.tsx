import { useEffect, useState } from 'react';
import { Copy, Download, FileCode, Package, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { ModalFrame } from '../ModalFrame';
import {
  APP_AUTHOR,
  APP_NAME,
  APP_VERSION,
  BUILD_KIT_BAT_NAME,
  BUILD_KIT_BAT_URL,
  BUILD_KIT_MANIFEST_URL,
  BUILD_KIT_ZIP_NAME,
  BUILD_KIT_ZIP_URL,
  WINDOWS_INSTALLER_NAME,
} from '../../version';
import { formatBytes } from '../../utils/formatters';
import { fetchAndSaveVerifiedFile } from '../../utils/verifiedDownload';

interface BuildKitManifest {
  version: string;
  builtAt: string;
  zip: {
    filename: string;
    url: string;
    sizeBytes: number;
    sha256: string;
    fileCount: number;
  };
  bat: {
    filename: string;
    url: string;
    sizeBytes: number;
    sha256: string;
  };
  installerFilename: string;
  includesPrebuiltDist: boolean;
}

const btnPrimary =
  'desktop-btn inline-flex items-center justify-center gap-2 h-9 px-4 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-[12px] disabled:opacity-60 disabled:cursor-wait';
const btnSecondary =
  'desktop-btn inline-flex items-center justify-center gap-2 h-9 px-4 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-[12px] disabled:opacity-60 disabled:cursor-wait';

export function BuildKitDialog({
  onCopy,
  onDownloadNotice,
  onClose,
}: {
  onCopy: (text: string) => void;
  onDownloadNotice: (msg: string) => void;
  onClose: () => void;
}) {
  const [manifest, setManifest] = useState<BuildKitManifest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeDownload, setActiveDownload] = useState<'zip' | 'bat' | null>(null);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(BUILD_KIT_MANIFEST_URL, { credentials: 'include', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('Build kit manifest not found.');
        return res.json();
      })
      .then((data: BuildKitManifest) => {
        if (active) setManifest(data);
      })
      .catch(() => {
        if (active) {
          setLoadError('Run "npm run build:kit" to regenerate manifest metadata.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const zipUrl = manifest?.zip.url ?? BUILD_KIT_ZIP_URL;
  const zipName = manifest?.zip.filename ?? BUILD_KIT_ZIP_NAME;
  const batUrl = manifest?.bat.url ?? BUILD_KIT_BAT_URL;
  const batName = manifest?.bat.filename ?? BUILD_KIT_BAT_NAME;
  const installerName = manifest?.installerFilename ?? WINDOWS_INSTALLER_NAME;

  const handleVerifiedDownload = async (kind: 'zip' | 'bat') => {
    if (activeDownload) return;
    const url = kind === 'zip' ? zipUrl : batUrl;
    const filename = kind === 'zip' ? zipName : batName;
    const expectedSizeBytes = kind === 'zip' ? manifest?.zip.sizeBytes : manifest?.bat.sizeBytes;

    setActiveDownload(kind);
    setProgressPct(0);
    setDownloadFeedback(null);

    try {
      const result = await fetchAndSaveVerifiedFile({
        url,
        filename,
        kind,
        expectedSizeBytes,
        onProgress: (pct) => setProgressPct(pct),
      });
      const msg = `Verified & saved ${filename} (${formatBytes(result.sizeBytes)})`;
      setDownloadFeedback({ kind: 'ok', message: msg });
      onDownloadNotice(msg);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to download and verify the build kit file.';
      setDownloadFeedback({ kind: 'error', message });
      onDownloadNotice(`Download blocked: ${filename}`);
    } finally {
      setActiveDownload(null);
      setProgressPct(null);
    }
  };

  return (
    <ModalFrame
      title={`Windows Desktop Build Kit — v${APP_VERSION}`}
      subtitle={`${APP_NAME} · ${APP_AUTHOR}`}
      widthClass="max-w-[640px]"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnSecondary}>
          Close
        </button>
      }
    >
      <div className="space-y-4">
        {/* Primary Download Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col justify-between p-3.5 rounded-md bg-[#1d1f24] border border-[var(--border-subtle)] space-y-3">
            <div>
              <div className="flex items-center gap-2 text-white font-semibold text-[13px]">
                <Package size={16} className="text-[var(--accent)] shrink-0" />
                <span>Full Build Kit (.zip)</span>
              </div>
              <p className="text-[11.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                Complete source code, pre-compiled <span className="font-mono-tabular">dist/</span> UI, Electron wrapper, NSIS scripts, multi-res <span className="font-mono-tabular">icon.ico</span>, plus <strong className="text-[var(--text-primary)]">pre-bundled Windows x64 compression engines</strong> (7-Zip, zstd, LZ4, XZ, Brotli).
              </p>
              {manifest && (
                <p className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-2">
                  v{manifest.version} · {formatBytes(manifest.zip.sizeBytes)} · {manifest.zip.fileCount} files
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={activeDownload !== null}
              onClick={() => handleVerifiedDownload('zip')}
              className={`${btnPrimary} w-full`}
            >
              {activeDownload === 'zip' ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{progressPct !== null ? `Downloading ${progressPct}%...` : 'Downloading...'}</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>Download Build Kit (.zip)</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col justify-between p-3.5 rounded-md bg-[#1d1f24] border border-[var(--border-subtle)] space-y-3">
            <div>
              <div className="flex items-center gap-2 text-white font-semibold text-[13px]">
                <FileCode size={16} className="text-[#7da6d8] shrink-0" />
                <span>Automated Builder (.bat)</span>
              </div>
              <p className="text-[11.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                Standalone Windows batch script (<span className="font-mono-tabular">CRLF</span>). Stays open with <span className="font-mono-tabular">build-windows.log</span> on success or error, auto-locates the extracted kit, checks Node.js LTS, and builds both installer &amp; portable EXEs.
              </p>
              {manifest && (
                <p className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-2">
                  v{manifest.version} · {formatBytes(manifest.bat.sizeBytes)} · Windows 10/11
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={activeDownload !== null}
              onClick={() => handleVerifiedDownload('bat')}
              className={`${btnSecondary} w-full`}
            >
              {activeDownload === 'bat' ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{progressPct !== null ? `Downloading ${progressPct}%...` : 'Downloading...'}</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>Download Script (.bat)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Download Verification Status */}
        {downloadFeedback && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[11.5px] ${
              downloadFeedback.kind === 'ok'
                ? 'border-[#3c6e53] bg-[#1b2922] text-[#9de0ba]'
                : 'border-[#7a4242] bg-[#2a1c1d] text-[#f2b3b3]'
            }`}
          >
            {downloadFeedback.kind === 'ok' ? (
              <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
            )}
            <span>{downloadFeedback.message}</span>
          </div>
        )}

        {/* Included vs Auto-Acquired breakdown */}
        <div className="rounded-md border border-[var(--border-subtle)] bg-[#1b1c20] p-3.5 space-y-2.5 text-[12px]">
          <div className="flex items-center gap-2 text-white font-semibold">
            <CheckCircle2 size={14} className="text-[#6cb88f] shrink-0" />
            <span>Pre-bundled compression engines &amp; Windows packaging</span>
          </div>
          <ul className="space-y-1.5 text-[11.5px] text-[var(--text-secondary)] list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-[var(--text-primary)]">11 Windows x64 engine binaries bundled inside ZIP:</strong> 7-Zip 26.07 (<span className="font-mono-tabular">7z.exe</span>, <span className="font-mono-tabular">7z.dll</span>, <span className="font-mono-tabular">7za.exe</span>, <span className="font-mono-tabular">7za.dll</span>, <span className="font-mono-tabular">7zxa.dll</span>), Zstandard 1.6.0 (<span className="font-mono-tabular">zstd.exe</span>, <span className="font-mono-tabular">libzstd.dll</span>), LZ4 1.12.0 (<span className="font-mono-tabular">lz4.exe</span>), XZ Utils 5.8.5 (<span className="font-mono-tabular">xz.exe</span>, <span className="font-mono-tabular">liblzma.dll</span>), and Google Brotli 1.2.1 static (<span className="font-mono-tabular">brotli.exe</span>).
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Also bundled:</strong> full app source, pre-compiled <span className="font-mono-tabular">dist/</span> UI, Electron main/preload wrapper, <span className="font-mono-tabular">icon.ico</span> (16–256 px), NSIS installer config, Explorer <span className="font-mono-tabular">.reg</span> templates, upstream licenses, and helper scripts.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Auto-acquired on first Windows build:</strong> Electron runtime &amp; Chromium/Windows DLLs (<span className="font-mono-tabular">ffmpeg.dll</span>, <span className="font-mono-tabular">d3dcompiler_47.dll</span>, <span className="font-mono-tabular">libEGL.dll</span>, <span className="font-mono-tabular">libGLESv2.dll</span>, <span className="font-mono-tabular">vk_swiftshader.dll</span>) and the NSIS packager.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">3-step build on Windows:</strong> extract the ZIP, double-click <span className="font-mono-tabular">desktop\build-windows.bat</span>, and collect <span className="font-mono-tabular">release\{installerName}</span> (window stays open with <span className="font-mono-tabular">build-windows.log</span>).
            </li>
          </ul>
          <p className="text-[11px] text-[var(--text-muted)]">
            Note: Proprietary <span className="font-mono-tabular">UnRAR64.dll</span> is not redistributed; licensed users may drop it into <span className="font-mono-tabular">desktop\codecs\</span> before building. RAR/RAR5 reading is already supported via 7-Zip <span className="font-mono-tabular">7z.dll</span>.
          </p>
        </div>

        {/* Real SHA-256 verification checksums */}
        {manifest && (
          <div className="p-3 rounded bg-[#18191d] border border-[var(--border-subtle)] space-y-1.5 font-mono-tabular text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">ZIP SHA-256</span>
              <button
                type="button"
                onClick={() => onCopy(manifest.zip.sha256)}
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
              >
                <Copy size={11} />
                Copy
              </button>
            </div>
            <div className="text-[var(--text-primary)] break-all">{manifest.zip.sha256}</div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]/60">
              <span className="text-[var(--text-muted)]">BAT SHA-256</span>
              <button
                type="button"
                onClick={() => onCopy(manifest.bat.sha256)}
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
              >
                <Copy size={11} />
                Copy
              </button>
            </div>
            <div className="text-[var(--text-primary)] break-all">{manifest.bat.sha256}</div>
          </div>
        )}

        {loadError && (
          <p className="text-[11.5px] text-[var(--accent)]">{loadError}</p>
        )}
      </div>
    </ModalFrame>
  );
}
