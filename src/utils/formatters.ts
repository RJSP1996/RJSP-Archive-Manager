import type { ArchiveEntry, SortColumn, SortDirection } from '../types/archive';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[u]}`;
}

export function formatBytesExact(bytes: number): string {
  return bytes.toLocaleString('en-US');
}

export function formatRatio(size: number, packedSize: number): string {
  if (size <= 0) return '—';
  const pct = Math.max(0, Math.min(100, Math.round((1 - packedSize / size) * 100)));
  return `${pct}%`;
}

export function formatDateTime(epochMs: number): string {
  if (!epochMs) return '—';
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getFileTypeLabel(name: string, isDirectory: boolean): string {
  if (isDirectory) return 'File folder';
  const lower = name.toLowerCase();
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'TGZ Archive';
  if (lower.endsWith('.tar.bz2') || lower.endsWith('.tbz2')) return 'TBZ2 Archive';
  if (lower.endsWith('.tar.xz') || lower.endsWith('.txz')) return 'TXZ Archive';
  const dot = lower.lastIndexOf('.');
  if (dot < 0 || dot === lower.length - 1) return 'File';
  const ext = lower.slice(dot + 1);
  const map: Record<string, string> = {
    zip: 'ZIP Archive',
    zipx: 'ZIPX Archive',
    rar: 'RAR Archive',
    '7z': '7-Zip Archive',
    tar: 'TAR Archive',
    gz: 'GZIP Archive',
    bz2: 'BZIP2 Archive',
    xz: 'XZ Archive',
    zst: 'Zstandard Archive',
    iso: 'ISO Disc Image',
    cab: 'Windows Cabinet',
    apk: 'Android Package',
    jar: 'Java Archive',
    epub: 'EPUB eBook',
    txt: 'Text Document',
    md: 'Markdown Document',
    json: 'JSON File',
    xml: 'XML Document',
    csv: 'CSV Spreadsheet',
    log: 'Log File',
    ini: 'Configuration File',
    yml: 'YAML File',
    yaml: 'YAML File',
    ts: 'TypeScript Source',
    tsx: 'TypeScript React',
    js: 'JavaScript Source',
    css: 'Stylesheet',
    html: 'HTML Document',
    svg: 'SVG Vector Image',
    png: 'PNG Image',
    jpg: 'JPEG Image',
    jpeg: 'JPEG Image',
    pdf: 'PDF Document',
    exe: 'Windows Application',
    dll: 'Dynamic Link Library',
    bat: 'Windows Batch Script',
    ps1: 'PowerShell Script',
    bin: 'Binary Data',
    reg: 'Registry File',
    nsh: 'NSIS Script',
  };
  return map[ext] ?? `${ext.toUpperCase()} File`;
}

export function getParentWindowsPath(path: string): string {
  const clean = path.replace(/[\\/]+$/, '');
  if (!clean) return '';
  if (/^[A-Za-z]:$/.test(clean)) return `${clean}\\`;
  const idx = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'));
  if (idx < 0) return '';
  if (idx === 0) return clean[0];
  if (idx === 2 && /^[A-Za-z]:/.test(clean)) return `${clean.slice(0, 2)}\\`;
  return clean.slice(0, idx);
}

export function joinWindowsPath(dir: string, name: string): string {
  const base = dir.endsWith('\\') ? dir : `${dir}\\`;
  return `${base}${name}`;
}

export function splitWindowsBreadcrumbs(path: string): Array<{ label: string; path: string }> {
  const clean = path.replace(/\//g, '\\').replace(/\\+$/, '');
  const parts = clean.split('\\').filter(Boolean);
  const crumbs: Array<{ label: string; path: string }> = [];
  let acc = '';
  for (let i = 0; i < parts.length; i++) {
    acc = i === 0 ? `${parts[i]}\\` : `${acc.replace(/\\$/, '')}\\${parts[i]}`;
    crumbs.push({ label: parts[i], path: acc });
  }
  return crumbs;
}

export function isTextPreviewable(name: string): boolean {
  const lower = name.toLowerCase();
  return [
    '.txt', '.md', '.json', '.xml', '.csv', '.log', '.ini', '.yml', '.yaml',
    '.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.htm', '.svg', '.bat',
    '.ps1', '.sh', '.reg', '.nsh', '.cfg', '.env', '.license', '.toml', '.c',
    '.cpp', '.h', '.cs', '.py', '.sql', '.manifest',
  ].some((ext) => lower.endsWith(ext)) || lower === 'readme' || lower === 'license';
}

export function isImagePreviewable(name: string): boolean {
  const lower = name.toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico'].some((ext) =>
    lower.endsWith(ext)
  );
}

export interface SortableRow {
  isDirectory: boolean;
  name: string;
  size: number;
  packedSize: number;
  type: string;
  modified: number;
  crc32: string;
}

export function sortRows<T extends SortableRow>(
  rows: T[],
  column: SortColumn,
  direction: SortDirection
): T[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    // Directories always come first (classic WinRAR / Explorer behavior)
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    let cmp = 0;
    switch (column) {
      case 'name':
        cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        break;
      case 'size':
        cmp = a.size - b.size;
        break;
      case 'packedSize':
        cmp = a.packedSize - b.packedSize;
        break;
      case 'type':
        cmp = a.type.localeCompare(b.type);
        break;
      case 'modified':
        cmp = a.modified - b.modified;
        break;
      case 'crc32':
        cmp = a.crc32.localeCompare(b.crc32);
        break;
    }
    return cmp * dir;
  });
}

export function listDirectChildren(entries: ArchiveEntry[], subPath: string): ArchiveEntry[] {
  const prefix = subPath ? `${subPath.replace(/^\/+|\/+$/g, '')}/` : '';
  const folderMap = new Map<string, ArchiveEntry>();
  const directFiles: ArchiveEntry[] = [];

  for (const entry of entries) {
    const clean = entry.path.replace(/^\/+|\/+$/g, '');
    if (!clean) continue;
    if (prefix && !clean.startsWith(prefix)) continue;

    const rest = prefix ? clean.slice(prefix.length) : clean;
    if (!rest) continue;

    const slashIdx = rest.indexOf('/');
    if (slashIdx >= 0) {
      const folderName = rest.slice(0, slashIdx);
      const folderFullPath = `${prefix}${folderName}`;
      if (!folderMap.has(folderFullPath)) {
        folderMap.set(folderFullPath, {
          id: `dir:${folderFullPath}`,
          path: folderFullPath,
          name: folderName,
          isDirectory: true,
          size: 0,
          packedSize: 0,
          type: 'File folder',
          modified: entry.modified,
          crc32: '',
          encrypted: false,
        });
      } else {
        const existing = folderMap.get(folderFullPath)!;
        if (entry.modified > existing.modified) existing.modified = entry.modified;
      }
      if (!entry.isDirectory) {
        const existing = folderMap.get(folderFullPath)!;
        existing.size += entry.size;
        existing.packedSize += entry.packedSize;
      }
    } else if (entry.isDirectory) {
      if (!folderMap.has(clean)) {
        folderMap.set(clean, { ...entry, path: clean, name: rest });
      }
    } else {
      directFiles.push(entry);
    }
  }

  return [...folderMap.values(), ...directFiles];
}
