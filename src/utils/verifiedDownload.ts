export interface ValidationResult {
  ok: boolean;
  reason?: string;
}

const textDecoder = new TextDecoder('utf-8', { fatal: false });

/**
 * Detects HTML error/interstitial pages (such as proxy auth redirects) that a
 * server may accidentally return with HTTP 200 for binary downloads.
 */
export function isHtmlPayload(bytes: Uint8Array): boolean {
  const sample = textDecoder.decode(bytes.subarray(0, 256)).trimStart().toLowerCase();
  return (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.startsWith('<head') ||
    sample.startsWith('<?xml') && sample.includes('<html')
  );
}

export function validateZipPayload(
  bytes: Uint8Array,
  expectedSizeBytes?: number
): ValidationResult {
  if (bytes.byteLength === 0) {
    return { ok: false, reason: 'Received an empty file instead of the ZIP archive.' };
  }
  if (isHtmlPayload(bytes)) {
    return {
      ok: false,
      reason:
        'The preview proxy returned an HTML page instead of the ZIP archive. Refresh the page and retry the download.',
    };
  }
  const hasLocalHeader =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;
  const hasEmptyArchiveHeader =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x05 &&
    bytes[3] === 0x06;
  if (!hasLocalHeader && !hasEmptyArchiveHeader) {
    return { ok: false, reason: 'Downloaded file is missing a valid ZIP signature.' };
  }
  if (typeof expectedSizeBytes === 'number' && expectedSizeBytes > 0 && bytes.byteLength !== expectedSizeBytes) {
    return {
      ok: false,
      reason: `Incomplete ZIP download (${bytes.byteLength} of ${expectedSizeBytes} bytes).`,
    };
  }
  return { ok: true };
}

export function validateBatPayload(
  bytes: Uint8Array,
  expectedSizeBytes?: number
): ValidationResult {
  if (bytes.byteLength === 0) {
    return { ok: false, reason: 'Received an empty file instead of the .bat script.' };
  }
  if (isHtmlPayload(bytes)) {
    return {
      ok: false,
      reason:
        'The preview proxy returned an HTML page instead of build-windows.bat. Refresh the page and retry the download.',
    };
  }
  const text = textDecoder.decode(bytes.subarray(0, Math.min(bytes.byteLength, 2048))).toLowerCase();
  if (!text.includes('@echo off') && !text.includes('rjsp archive manager')) {
    return { ok: false, reason: 'Downloaded file does not look like the Windows build script.' };
  }
  if (typeof expectedSizeBytes === 'number' && expectedSizeBytes > 0 && bytes.byteLength !== expectedSizeBytes) {
    return {
      ok: false,
      reason: `Incomplete script download (${bytes.byteLength} of ${expectedSizeBytes} bytes).`,
    };
  }
  return { ok: true };
}

export interface VerifiedDownloadOptions {
  url: string;
  filename: string;
  kind: 'zip' | 'bat';
  expectedSizeBytes?: number;
  onProgress?: (percent: number | null, receivedBytes: number) => void;
}

/**
 * Fetches a binary download inside the authenticated page context, verifies
 * its content type, magic bytes, and size, then saves from an in-memory Blob.
 * This prevents cross-origin preview iframes from saving a 10.7 KB auth HTML
 * redirect page when using a raw <a href download> link.
 */
export async function fetchAndSaveVerifiedFile({
  url,
  filename,
  kind,
  expectedSizeBytes,
  onProgress,
}: VerifiedDownloadOptions): Promise<{ sizeBytes: number }> {
  const response = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Download failed with HTTP ${response.status}.`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(
      'The preview proxy returned an HTML page instead of the file. Try opening the app in its own tab or refreshing.'
    );
  }

  const headerLength = Number(response.headers.get('content-length') || 0);
  const totalBytes = headerLength > 0 ? headerLength : expectedSizeBytes || 0;

  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (onProgress) {
          onProgress(totalBytes > 0 ? Math.min(100, Math.round((received / totalBytes) * 100)) : null, received);
        }
      }
    }

    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
  }

  const validation =
    kind === 'zip'
      ? validateZipPayload(bytes, expectedSizeBytes)
      : validateBatPayload(bytes, expectedSizeBytes);

  if (!validation.ok) {
    throw new Error(validation.reason || 'Downloaded file failed integrity verification.');
  }

  const mimeType = kind === 'zip' ? 'application/zip' : 'application/octet-stream';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Allow browser download manager to consume the Blob URL before revoking
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);

  return { sizeBytes: bytes.byteLength };
}
