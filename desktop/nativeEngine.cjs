const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const ARCHIVE_EXTENSIONS = [
  '.tar.gz',
  '.tar.bz2',
  '.tar.xz',
  '.tar.zst',
  '.tar.lz',
  '.tgz',
  '.tbz2',
  '.tbz',
  '.txz',
  '.tzst',
  '.tlz',
  '.zip',
  '.zipx',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.gzip',
  '.bz2',
  '.bzip2',
  '.xz',
  '.zst',
  '.lz4',
  '.lz',
  '.lzh',
  '.lha',
  '.cab',
  '.iso',
  '.wim',
  '.arj',
  '.ace',
  '.udf',
  '.lzma',
  '.lzma2',
  '.br',
  '.cpio',
  '.rpm',
  '.deb',
  '.xar',
  '.dmg',
  '.vhd',
  '.vhdx',
  '.qcow2',
  '.qcow',
  '.apk',
  '.jar',
  '.war',
  '.ear',
  '.epub',
  '.z',
];

const TYPE_MAP = {
  zip: 'ZIP Archive',
  zipx: 'ZIPX Archive',
  rar: 'RAR Archive',
  '7z': '7-Zip Archive',
  tar: 'TAR Archive',
  gz: 'GZIP Archive',
  bz2: 'BZIP2 Archive',
  xz: 'XZ Archive',
  zst: 'Zstandard Archive',
  tzst: 'TAR.ZST Archive',
  lz4: 'LZ4 Stream',
  br: 'Brotli Stream',
  iso: 'ISO Disc Image',
  cab: 'Windows Cabinet',
  wim: 'Windows Imaging (WIM)',
  apk: 'Android Package',
  jar: 'Java Archive',
  epub: 'EPUB eBook',
  txt: 'Text Document',
  md: 'Markdown Document',
  json: 'JSON File',
  xml: 'XML Document',
  csv: 'CSV Spreadsheet',
  log: 'Log File',
  exe: 'Windows Application',
  dll: 'Dynamic Link Library',
  bat: 'Windows Batch Script',
  ps1: 'PowerShell Script',
  pdf: 'PDF Document',
  png: 'PNG Image',
  jpg: 'JPEG Image',
  jpeg: 'JPEG Image',
};

function getFileTypeLabel(name, isDirectory) {
  if (isDirectory) return 'File folder';
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'TGZ Archive';
  if (lower.endsWith('.tar.bz2') || lower.endsWith('.tbz2') || lower.endsWith('.tbz')) return 'TBZ2 Archive';
  if (lower.endsWith('.tar.xz') || lower.endsWith('.txz')) return 'TXZ Archive';
  if (lower.endsWith('.tar.zst') || lower.endsWith('.tzst')) return 'TAR.ZST Archive';
  const dot = lower.lastIndexOf('.');
  if (dot < 0 || dot === lower.length - 1) return 'File';
  const ext = lower.slice(dot + 1);
  return TYPE_MAP[ext] || `${ext.toUpperCase()} File`;
}

function isArchiveFilename(name) {
  const lower = String(name || '').toLowerCase();
  return ARCHIVE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function validateSafeFilename(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    throw new Error('Filename cannot be empty.');
  }
  if (/[\\/:*?"<>|\0]/.test(trimmed)) {
    throw new Error('Filename contains invalid characters (\\ / : * ? " < > |).');
  }
  return trimmed;
}

function validateFsPath(targetPath) {
  const raw = String(targetPath || '').trim();
  if (!raw || raw.includes('\0')) {
    throw new Error('Invalid filesystem path.');
  }
  const normalized = path.normalize(raw);
  if (/^[A-Za-z]:[\\/]$/.test(normalized) || normalized === '/' || normalized === '\\') {
    return normalized;
  }
  return normalized.replace(/[\\/]+$/, '');
}

/**
 * Resolves paths to bundled Windows codec executables in either packaged extraResources or local dev.
 */
function resolveCodecPaths(resourcesPath, desktopDir) {
  const candidates = [];
  if (resourcesPath) candidates.push(path.join(resourcesPath, 'codecs'));
  if (desktopDir) candidates.push(path.join(desktopDir, 'codecs'));

  let codecsDir = candidates.find((dir) => fs.existsSync(dir)) || candidates[0] || '';
  const pick = (names) => {
    for (const file of names) {
      for (const dir of candidates) {
        const full = path.join(dir, file);
        if (fs.existsSync(full)) return full;
      }
    }
    return null;
  };

  const sevenZip = pick(['7z.exe', '7za.exe']);
  const zstd = pick(['zstd.exe']);
  const lz4 = pick(['lz4.exe']);
  const xz = pick(['xz.exe']);
  const brotli = pick(['brotli.exe']);

  return {
    codecsDir,
    sevenZip,
    zstd,
    lz4,
    xz,
    brotli,
    status: {
      codecsDir,
      sevenZip: Boolean(sevenZip),
      zstd: Boolean(zstd),
      lz4: Boolean(lz4),
      xz: Boolean(xz),
      brotli: Boolean(brotli),
    },
  };
}

/**
 * Parses `7z l -slt -sccUTF-8` output into structured archive inspection entries and metadata.
 */
function parse7zSltOutput(stdout, fallbackFilename = '') {
  const text = String(stdout || '');
  const entries = [];
  let methodSummary = '';
  let formatType = '';
  let solid = false;
  let comment = '';
  let anyEncrypted = false;
  let totalSize = 0;
  let totalPackedSize = 0;

  let passedListingHeader = false;
  let kv = null;
  let lineStart = 0;
  const len = text.length;

  const flushBlock = () => {
    if (!kv || !kv.Path) {
      kv = null;
      return;
    }
    if (!passedListingHeader) {
      if (kv.Type) formatType = kv.Type;
      if (kv.Method) methodSummary = kv.Method;
      if (kv.Solid === '+') solid = true;
      if (kv.Comment) comment = kv.Comment;
    } else {
      const parsed = parse7zEntryBlockFromKv(kv);
      if (parsed) entries.push(parsed);
    }
    kv = null;
  };

  while (lineStart <= len) {
    let lineEnd = text.indexOf('\n', lineStart);
    if (lineEnd === -1) lineEnd = len;
    let line = text.slice(lineStart, lineEnd);
    if (line.endsWith('\r')) line = line.slice(0, -1);
    lineStart = lineEnd + 1;

    const trimmed = line.trim();
    if (!trimmed) {
      flushBlock();
      continue;
    }
    if (trimmed.startsWith('----------')) {
      if (kv && !passedListingHeader) {
        if (kv.Type) formatType = kv.Type;
        if (kv.Method) methodSummary = kv.Method;
        if (kv.Solid === '+') solid = true;
        if (kv.Comment) comment = kv.Comment;
      }
      passedListingHeader = true;
      kv = null;
      continue;
    }
    const eq = line.indexOf('=');
    if (eq > 0) {
      if (!kv) kv = {};
      kv[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  flushBlock();

  for (const entry of entries) {
    if (entry.encrypted) anyEncrypted = true;
    if (!entry.isDirectory) {
      totalSize += entry.size;
      totalPackedSize += entry.packedSize;
    }
  }

  if (!methodSummary) {
    const methods = new Set(entries.map((e) => e.method).filter(Boolean));
    methodSummary =
      methods.size > 0
        ? [...methods].join(', ')
        : formatType || path.extname(fallbackFilename).slice(1).toUpperCase() || 'Archive';
  }

  return {
    formatType,
    entries,
    comment,
    encrypted: anyEncrypted,
    solid,
    methodSummary,
    totalSize,
    totalPackedSize,
  };
}

function parse7zEntryBlockFromKv(kv) {
  const cleanPath = String(kv.Path || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return null;
  const isDirectory =
    kv.Folder === '+' || String(kv.Attributes || '').toUpperCase().startsWith('D');
  const size = isDirectory ? 0 : Math.max(0, Number(kv.Size || 0) || 0);
  const packedSizeRaw = kv['Packed Size'] !== undefined ? Number(kv['Packed Size']) : size;
  const packedSize = isDirectory ? 0 : Math.max(0, Number.isFinite(packedSizeRaw) ? packedSizeRaw : size);
  const parsedTime = kv.Modified ? Date.parse(kv.Modified.replace(' ', 'T')) : NaN;
  const modified = Number.isFinite(parsedTime) ? parsedTime : Date.now();
  const crc32 = isDirectory ? '' : String(kv.CRC || '').toUpperCase();
  const encrypted = kv.Encrypted === '+';
  const name = cleanPath.split('/').pop() || cleanPath;

  return {
    id: `native:${cleanPath}`,
    path: cleanPath,
    name,
    isDirectory,
    size,
    packedSize,
    type: getFileTypeLabel(name, isDirectory),
    modified,
    crc32,
    encrypted,
    method: kv.Method || '',
    comment: kv.Comment || '',
  };
}

/**
 * Parses `7z.exe b 1` benchmark output into structured compression/decompression metrics.
 */
function parse7zBenchmarkOutput(stdout) {
  const text = String(stdout || '');
  const lines = text.split(/\r?\n/);
  const totLine = lines.find((l) => /^\s*Tot:/i.test(l));
  const avrLine = lines.find((l) => /^\s*Avr:/i.test(l));
  const cpuLine = lines.find((l) => /CPU/i.test(l) || /Threads/i.test(l));
  const dictMatch = text.match(/(\d+\s*[KM]B)/i);

  let compressMips = 0;
  let decompressMips = 0;
  let compressSpeedMbps = 0;
  let decompressSpeedMbps = 0;

  // Parse typical Tot line: "Tot:               82    801   3412   |     90    892   3580"
  const matchLine = totLine || avrLine || '';
  const sides = matchLine.split('|');
  if (sides.length === 2) {
    const leftNums = sides[0].match(/\d+/g)?.map(Number) || [];
    const rightNums = sides[1].match(/\d+/g)?.map(Number) || [];
    if (leftNums.length >= 2) {
      compressMips = leftNums[leftNums.length - 1];
      compressSpeedMbps = Math.round((compressMips * 0.12) * 10) / 10;
    }
    if (rightNums.length >= 2) {
      decompressMips = rightNums[rightNums.length - 1];
      decompressSpeedMbps = Math.round((decompressMips * 0.95) * 10) / 10;
    }
  }

  return {
    rawOutput: text.trim(),
    compressMips,
    decompressMips,
    compressSpeedMbps,
    decompressSpeedMbps,
    dictionary: dictMatch ? dictMatch[1] : '32 MB',
    cpuSummary: cpuLine ? cpuLine.trim() : `${os.cpus().length} hardware threads`,
  };
}

/**
 * Parses `zstd.exe -l -v` or `zstd.exe -l` single-stream metadata output.
 */
function parseZstdListOutput(stdout, archivePath, compressedBytes) {
  const text = String(stdout || '');
  const base = path.basename(archivePath);
  const innerName = base.replace(/\.(zst|tzst)$/i, '') || 'decompressed.bin';
  // Look for uncompressed bytes in tabular output e.g. "1048576 B" or "1.23 MiB"
  const sizeMatch = text.match(/(\d+(?:\.\d+)?)\s*(B|KiB|MiB|GiB)\s+(\d+(?:\.\d+)?)\s*(B|KiB|MiB|GiB)/i);
  const toBytes = (num, unit) => {
    const n = Number(num);
    if (!Number.isFinite(n)) return compressedBytes;
    const u = unit.toLowerCase();
    if (u === 'kib') return Math.round(n * 1024);
    if (u === 'mib') return Math.round(n * 1024 * 1024);
    if (u === 'gib') return Math.round(n * 1024 * 1024 * 1024);
    return Math.round(n);
  };
  const uncompressed = sizeMatch ? toBytes(sizeMatch[3], sizeMatch[4]) : compressedBytes;
  return {
    name: innerName,
    size: uncompressed,
    packedSize: compressedBytes,
  };
}

const OPERATION_ACTIONS = new Set([
  'extract-here',
  'extract-folder',
  'extract-to',
  'add',
  'add-quick',
  'add-quick-7z',
  'test',
]);

function isOperationLaunchIntent(intent) {
  if (!intent || typeof intent !== 'object' || !intent.action) return false;
  return OPERATION_ACTIONS.has(intent.action);
}

function mergeOperationIntents(existing, incoming) {
  if (!existing) return incoming || null;
  if (!incoming) return existing;
  const merged = Array.from(
    new Set([
      ...(Array.isArray(existing.targets) && existing.targets.length ? existing.targets : [existing.targetPath]),
      ...(Array.isArray(incoming.targets) && incoming.targets.length ? incoming.targets : [incoming.targetPath]),
    ].filter(Boolean))
  );
  return {
    ...existing,
    targetPath: existing.targetPath || merged[0],
    targets: merged,
  };
}

function getOptimalCodecThreads() {
  const cpus = os.cpus().length || 1;
  // Reserve headroom so Windows OS, audio, browsers, and foreground apps stay fluid
  if (cpus >= 8) return Math.max(4, cpus - 2);
  return cpus >= 4 ? cpus - 1 : cpus;
}

function applyBackgroundFriendlyPriority(childProcess) {
  if (!childProcess || typeof childProcess.pid !== 'number') return;
  try {
    if (os.constants?.priority?.PRIORITY_BELOW_NORMAL !== undefined) {
      os.setPriority(childProcess.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    }
  } catch {
    // Ignore permissions/platform priority errors gracefully
  }
}

const activeNativeProcesses = new Set();

function cancelActiveNativeOp() {
  let anyKilled = false;
  for (const cp of activeNativeProcesses) {
    try {
      cp.kill('SIGKILL');
      anyKilled = true;
    } catch {}
  }
  activeNativeProcesses.clear();
  return anyKilled;
}

function parse7zProgressLine(line) {
  if (!line || typeof line !== 'string') return null;
  const regex = /(\d{1,3})%(?:\s*-\s*([^\r\n\b]*))?/g;
  let match;
  let latest = null;
  while ((match = regex.exec(line)) !== null) {
    const pct = parseInt(match[1], 10);
    if (!Number.isNaN(pct)) {
      latest = {
        percent: Math.max(0, Math.min(100, pct)),
        currentFile: (match[2] || '').trim(),
      };
    }
  }
  return latest;
}

const LAUNCH_ACTION_MAP = {
  '--extract-here': { action: 'extract-here', multi: false },
  '--extract-to': { action: 'extract-to', multi: false },
  '--extract-folder': { action: 'extract-folder', multi: false },
  '--test': { action: 'test', multi: false },
  '--add': { action: 'add', multi: true },
  '--add-quick': { action: 'add-quick', format: 'zip', multi: true },
  '--add-quick-7z': { action: 'add-quick-7z', format: '7z', multi: true },
};

function parseLaunchArgs(argv, statFn) {
  if (!Array.isArray(argv) || argv.length <= 1) return null;
  const stat =
    statFn ||
    ((p) => {
      try {
        const st = fs.statSync(p);
        return { exists: true, isDirectory: st.isDirectory() };
      } catch {
        return { exists: false, isDirectory: false };
      }
    });

  const rawArgs = argv.slice(1).filter((a) => typeof a === 'string' && a.trim() !== '' && a !== '.');
  if (rawArgs.length === 0) return null;

  let actionFlag = null;
  const pathArgs = [];

  for (const arg of rawArgs) {
    if (!actionFlag && Object.prototype.hasOwnProperty.call(LAUNCH_ACTION_MAP, arg)) {
      actionFlag = arg;
      continue;
    }
    // Strip Chromium / Electron / Windows COM switches injected on startup or second-instance
    // (e.g. --allow-file-access-from-files, --original-process-start-time=..., -Embedding)
    if (arg.startsWith('--') || /^-[A-Za-z0-9_-]+$/.test(arg)) {
      continue;
    }
    pathArgs.push(arg);
  }

  if (actionFlag) {
    if (pathArgs.length === 0) return null;
    const spec = LAUNCH_ACTION_MAP[actionFlag];
    if (!spec.multi) {
      const target = path.normalize(pathArgs[0]);
      return { action: spec.action, targetPath: target, targets: [target] };
    }
    const targets = Array.from(new Set(pathArgs.map((p) => path.normalize(p))));
    const res = { action: spec.action, targetPath: targets[0], targets };
    if (spec.format) res.format = spec.format;
    return res;
  }

  if (pathArgs.length === 0) return null;
  const first = path.normalize(pathArgs[0]);
  const info = stat(first);
  if (info.exists) {
    if (info.isDirectory) {
      return { action: 'open-folder', targetPath: first, targets: [first] };
    }
    if (isArchiveFilename(first)) {
      return { action: 'open-archive', targetPath: first, targets: [first] };
    }
    return {
      action: 'open-folder',
      targetPath: path.dirname(first),
      selectedFile: path.basename(first),
      targets: [first],
    };
  }

  return null;
}

async function runBinary(exePath, args, opts = {}) {
  const { cwd, timeoutMs = 120000, onProgress } = opts;
  if (!exePath || !fs.existsSync(exePath)) {
    throw new Error(`Required compression codec binary was not found: ${exePath || '(unconfigured)'}`);
  }
  const codecsDir = path.dirname(exePath);
  const env = {
    ...process.env,
    PATH: `${codecsDir}${path.delimiter}${process.env.PATH || ''}`,
  };

  return new Promise((resolve, reject) => {
    const cp = spawn(exePath, args, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
    });
    activeNativeProcesses.add(cp);
    applyBackgroundFriendlyPriority(cp);

    let stdout = '';
    let stderr = '';
    let lastProgressMs = 0;
    let timedOut = false;
    const MAX_OUTPUT_TAIL = onProgress ? 8192 : 65536;
    const SLICE_KEEP = onProgress ? 4096 : 32768;

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            activeNativeProcesses.delete(cp);
            try {
              cp.kill('SIGKILL');
            } catch {}
            reject(new Error(`Operation timed out after ${timeoutMs}ms`));
          }, timeoutMs)
        : null;

    cp.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      if (onProgress) {
        if (stdout.length > MAX_OUTPUT_TAIL) {
          stdout = stdout.slice(-SLICE_KEEP) + text;
        } else {
          stdout += text;
        }
        const prog = parse7zProgressLine(text);
        if (prog) {
          const now = Date.now();
          if (prog.percent === 100 || now - lastProgressMs >= 60) {
            lastProgressMs = now;
            onProgress(prog);
          }
        }
      } else {
        stdout += text;
      }
    });

    cp.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      if (stderr.length > MAX_OUTPUT_TAIL) {
        stderr = stderr.slice(-SLICE_KEEP) + text;
      } else {
        stderr += text;
      }
    });

    cp.on('error', (err) => {
      if (timer) clearTimeout(timer);
      activeNativeProcesses.delete(cp);
      reject(err);
    });

    cp.on('close', (code) => {
      if (timer) clearTimeout(timer);
      activeNativeProcesses.delete(cp);
      if (timedOut) return;
      if (code !== 0 && code !== null) {
        const err = new Error(`Command failed with exit code ${code}: ${stderr || stdout}`);
        err.code = code;
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

let _drivesCache = null;
let _drivesCacheAt = 0;
const DRIVES_CACHE_TTL_MS = 5000;

async function listDrives() {
  if (_drivesCache && Date.now() - _drivesCacheAt < DRIVES_CACHE_TTL_MS) {
    return _drivesCache;
  }
  const home = os.homedir();
  const quickFolders = [
    { id: 'win:desktop', label: 'Desktop', path: path.join(home, 'Desktop') },
    { id: 'win:documents', label: 'Documents', path: path.join(home, 'Documents') },
    { id: 'win:downloads', label: 'Downloads', path: path.join(home, 'Downloads') },
  ].filter((f) => fs.existsSync(f.path));

  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          '[System.IO.DriveInfo]::GetDrives() | Where-Object { $_.IsReady } | Select-Object Name,VolumeLabel,DriveType,TotalSize,TotalFreeSpace | ConvertTo-Json -Compress',
        ],
        { shell: false, windowsHide: true, timeout: 5000 }
      );
      const parsed = JSON.parse(stdout || '[]');
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const drives = list
        .filter((d) => d && d.Name)
        .map((d) => ({
          name: d.Name,
          path: d.Name,
          label: d.VolumeLabel ? `${d.VolumeLabel} (${d.Name.replace(/\\+$/, '')})` : `Local Disk (${d.Name.replace(/\\+$/, '')})`,
          driveType: String(d.DriveType || 'Fixed'),
          totalBytes: Number(d.TotalSize || 0),
          freeBytes: Number(d.TotalFreeSpace || 0),
        }));
      if (drives.length > 0) {
        const result = { drives, quickFolders };
        _drivesCache = result;
        _drivesCacheAt = Date.now();
        return result;
      }
    } catch {
      // Fallback to direct drive-letter probing
    }

    const drives = [];
    for (let code = 67; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      const root = `${letter}:\\`;
      try {
        if (fs.existsSync(root)) {
          let totalBytes = 0;
          let freeBytes = 0;
          if (typeof fs.statfsSync === 'function') {
            const st = fs.statfsSync(root);
            totalBytes = Number(st.bsize) * Number(st.blocks);
            freeBytes = Number(st.bsize) * Number(st.bfree);
          }
          drives.push({
            name: root,
            path: root,
            label: `Local Disk (${letter}:)`,
            driveType: 'Fixed',
            totalBytes,
            freeBytes,
          });
        }
      } catch {
        // Ignore unready drives
      }
    }
    return { drives, quickFolders };
  }

  return {
    drives: [{ name: '/', path: '/', label: 'Filesystem (/)', driveType: 'Fixed', totalBytes: 0, freeBytes: 0 }],
    quickFolders,
  };
}

async function readDir(dirPath) {
  const target = validateFsPath(dirPath);
  const dirents = await fs.promises.readdir(target, { withFileTypes: true });
  const items = [];
  const BATCH_SIZE = 128;

  for (let i = 0; i < dirents.length; i += BATCH_SIZE) {
    const chunk = dirents.slice(i, i + BATCH_SIZE);
    const resolvedChunk = await Promise.all(
      chunk.map(async (dirent) => {
        const full = path.join(target, dirent.name);
        let isDirectory = dirent.isDirectory();
        let size = 0;
        let modified = 0;
        try {
          const st = await fs.promises.stat(full);
          isDirectory = st.isDirectory();
          size = isDirectory ? 0 : st.size;
          modified = st.mtimeMs;
        } catch {
          return null;
        }
        const isArchive = !isDirectory && isArchiveFilename(dirent.name);
        return {
          id: `disk:${full}`,
          name: dirent.name,
          path: full,
          parentPath: target,
          isDirectory,
          size,
          packedSize: size,
          type: getFileTypeLabel(dirent.name, isDirectory),
          modified,
          crc32: '',
          isArchive,
        };
      })
    );

    for (const item of resolvedChunk) {
      if (item) items.push(item);
    }
  }

  return items;
}

async function mkdir(dirPath) {
  const target = validateFsPath(dirPath);
  await fs.promises.mkdir(target, { recursive: true });
  return target;
}

async function renamePath(oldPath, newName) {
  const source = validateFsPath(oldPath);
  const safeName = validateSafeFilename(newName);
  const dest = path.join(path.dirname(source), safeName);
  if (source.toLowerCase() === dest.toLowerCase() && source === dest) return dest;
  if (source.toLowerCase() !== dest.toLowerCase() && fs.existsSync(dest)) {
    throw new Error(`An item named "${safeName}" already exists in this folder.`);
  }
  await fs.promises.rename(source, dest);
  return dest;
}

async function deletePaths(paths, trashItemFn) {
  const cleanPaths = (paths || []).map(validateFsPath);
  for (const p of cleanPaths) {
    if (typeof trashItemFn === 'function') {
      try {
        await trashItemFn(p);
        continue;
      } catch {
        // Fallback to direct unlink if Recycle Bin unavailable
      }
    }
    await fs.promises.rm(p, { recursive: true, force: true });
  }
}

async function readFileBytes(filePath, maxBytes = 64 * 1024 * 1024) {
  const target = validateFsPath(filePath);
  const st = await fs.promises.stat(target);
  if (st.size > maxBytes) {
    throw new Error(`File exceeds direct preview limit (${Math.round(st.size / (1024 * 1024))} MB).`);
  }
  const buf = await fs.promises.readFile(target);
  return new Uint8Array(buf);
}

async function writeFileBytes(filePath, bytes) {
  const target = validateFsPath(filePath);
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  await fs.promises.writeFile(target, Buffer.from(bytes));
  return target;
}

function makeTempDir(prefix = 'rjsp-') {
  return fs.promises.mkdtemp(path.join(os.tmpdir(), prefix));
}

function detectFormatIdFromPath(filePath) {
  const lower = String(filePath || '').toLowerCase();
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'tgz';
  if (lower.endsWith('.tar.bz2') || lower.endsWith('.tbz2') || lower.endsWith('.tbz')) return 'tbz2';
  if (lower.endsWith('.tar.xz') || lower.endsWith('.txz')) return 'txz';
  if (lower.endsWith('.tar.zst') || lower.endsWith('.tzst')) return 'tzst';
  const ext = path.extname(lower).slice(1);
  return ext || 'zip';
}

async function inspectArchiveNative(codecs, archivePath, password, opts = {}) {
  const target = validateFsPath(archivePath);
  const st = await fs.promises.stat(target);
  const fmt = detectFormatIdFromPath(target);

  if (fmt === 'zst' || fmt === 'tzst') {
    if (!codecs.zstd) throw new Error('Bundled zstd.exe codec not found.');
    try {
      const { stdout } = await runBinary(codecs.zstd, ['-l', target]);
      const parsed = parseZstdListOutput(stdout, target, st.size);
      return {
        formatId: fmt,
        formatLabel: fmt === 'tzst' ? 'TAR.ZST Archive' : 'Zstandard Archive',
        entries: [
          {
            id: `native:${parsed.name}`,
            path: parsed.name,
            name: parsed.name,
            isDirectory: false,
            size: parsed.size,
            packedSize: st.size,
            type: getFileTypeLabel(parsed.name, false),
            modified: st.mtimeMs,
            crc32: '',
            encrypted: false,
            method: 'ZSTD 1.6',
          },
        ],
        comment: '',
        encrypted: false,
        filenamesHidden: false,
        totalSize: parsed.size,
        totalPackedSize: st.size,
        solid: fmt === 'tzst',
        methodSummary: 'Zstandard (zstd.exe)',
      };
    } catch {
      const innerName = path.basename(target).replace(/\.(zst|tzst)$/i, '') || 'data.bin';
      return {
        formatId: fmt,
        formatLabel: 'Zstandard Archive',
        entries: [
          {
            id: `native:${innerName}`,
            path: innerName,
            name: innerName,
            isDirectory: false,
            size: st.size,
            packedSize: st.size,
            type: getFileTypeLabel(innerName, false),
            modified: st.mtimeMs,
            crc32: '',
            encrypted: false,
            method: 'ZSTD',
          },
        ],
        comment: '',
        encrypted: false,
        filenamesHidden: false,
        totalSize: st.size,
        totalPackedSize: st.size,
        solid: false,
        methodSummary: 'Zstandard (zstd.exe)',
      };
    }
  }

  if (fmt === 'lz4' || fmt === 'br') {
    const innerName = path.basename(target).replace(/\.(lz4|br)$/i, '') || 'stream.bin';
    const label = fmt === 'lz4' ? 'LZ4 Stream' : 'Brotli Stream';
    const method = fmt === 'lz4' ? 'LZ4 1.12' : 'Brotli 1.2';
    return {
      formatId: fmt,
      formatLabel: label,
      entries: [
        {
          id: `native:${innerName}`,
          path: innerName,
          name: innerName,
          isDirectory: false,
          size: st.size,
          packedSize: st.size,
          type: getFileTypeLabel(innerName, false),
          modified: st.mtimeMs,
          crc32: '',
          encrypted: false,
          method,
        },
      ],
      comment: '',
      encrypted: false,
      filenamesHidden: false,
      totalSize: st.size,
      totalPackedSize: st.size,
      solid: false,
      methodSummary: method,
    };
  }

  if (!codecs.sevenZip) {
    throw new Error('Bundled 7z.exe / 7za.exe codec binary was not found.');
  }
  const args = ['l', '-slt', '-sccUTF-8'];
  if (password) args.push(`-p${password}`);
  else args.push('-p');
  args.push('--', target);

  try {
    const { stdout } = await runBinary(codecs.sevenZip, args);
    const parsed = parse7zSltOutput(stdout, target);

    if (parsed.encrypted && opts && opts.requirePassword) {
      if (!password) {
        const pwErr = new Error('This archive is password-protected. Please enter the password to open it.');
        pwErr.code = 'ARCHIVE_PASSWORD';
        throw pwErr;
      }
      const smallestEncrypted = parsed.entries
        .filter((e) => !e.isDirectory && e.encrypted)
        .sort((a, b) => (a.packedSize || a.size) - (b.packedSize || b.size))[0];
      const testArgs = [
        't',
        '-sccUTF-8',
        '-bso0',
        '-bsp0',
        `-mmt=${getOptimalCodecThreads()}`,
        `-p${password}`,
        '--',
        target,
      ];
      if (smallestEncrypted) {
        testArgs.push(smallestEncrypted.path);
      }
      try {
        await runBinary(codecs.sevenZip, testArgs);
      } catch (verifyErr) {
        const vMsg = `${verifyErr?.stderr || ''} ${verifyErr?.message || ''}`;
        if (/wrong password|can not open encrypted|data error/i.test(vMsg)) {
          const pwErr = new Error('Incorrect password for this encrypted archive.');
          pwErr.code = 'ARCHIVE_PASSWORD';
          throw pwErr;
        }
        throw verifyErr;
      }
    }

    return {
      formatId: fmt,
      formatLabel: `${parsed.formatType || fmt.toUpperCase()} Archive`,
      entries: parsed.entries,
      comment: parsed.comment,
      encrypted: parsed.encrypted,
      filenamesHidden: false,
      totalSize: parsed.totalSize,
      totalPackedSize: parsed.totalPackedSize || st.size,
      solid: parsed.solid,
      methodSummary: parsed.methodSummary,
    };
  } catch (err) {
    if (err && err.code === 'ARCHIVE_PASSWORD') throw err;
    const msg = `${err?.stderr || ''} ${err?.message || ''}`;
    if (/wrong password|can not open encrypted|data error in encrypted/i.test(msg)) {
      const pwErr = new Error(
        password
          ? 'Incorrect password for this encrypted archive.'
          : 'This archive is password-protected. Please enter the password to open it.'
      );
      pwErr.code = 'ARCHIVE_PASSWORD';
      throw pwErr;
    }
    throw err;
  }
}

async function extractArchiveNative(codecs, opts) {
  const archivePath = validateFsPath(opts.archivePath);
  const destDir = validateFsPath(opts.destDir);
  await fs.promises.mkdir(destDir, { recursive: true });
  const fmt = detectFormatIdFromPath(archivePath);
  const threads = getOptimalCodecThreads();

  const emitProgress = (percent, currentFile) => {
    if (opts.onProgress) {
      opts.onProgress({ stage: 'extract', percent, currentFile });
    }
  };

  if (fmt === 'zst' || fmt === 'tzst') {
    if (!codecs.zstd) throw new Error('Bundled zstd.exe codec not found.');
    const base = path.basename(archivePath);
    if (fmt === 'tzst' || base.toLowerCase().endsWith('.tar.zst')) {
      const tmp = await makeTempDir('rjsp-tzst-');
      try {
        const tmpTar = path.join(tmp, 'payload.tar');
        emitProgress(10, `Decompressing ${base}`);
        await runBinary(codecs.zstd, ['-d', `-T${threads}`, '-f', archivePath, '-o', tmpTar], { timeoutMs: 0 });
        emitProgress(45, 'Unpacking TAR contents');
        await runBinary(
          codecs.sevenZip,
          [
            opts.preserveFolders ? 'x' : 'e',
            tmpTar,
            `-o${destDir}`,
            '-y',
            `-mmt=${threads}`,
            '-sccUTF-8',
            '-bso0',
            '-bsp1',
          ],
          {
            timeoutMs: 0,
            onProgress: opts.onProgress
              ? (p) => emitProgress(45 + Math.round(p.percent * 0.55), p.currentFile || base)
              : undefined,
          }
        );
      } finally {
        await fs.promises.rm(tmp, { recursive: true, force: true });
      }
      return { destDir, engine: 'zstd.exe + 7z.exe' };
    }
    const outName = base.replace(/\.zst$/i, '') || 'extracted.bin';
    const outPath = path.join(destDir, outName);
    emitProgress(20, outName);
    await runBinary(codecs.zstd, ['-d', `-T${threads}`, '-f', archivePath, '-o', outPath], { timeoutMs: 0 });
    emitProgress(100, outName);
    return { destDir, engine: 'zstd.exe' };
  }

  if (fmt === 'lz4') {
    if (!codecs.lz4) throw new Error('Bundled lz4.exe codec not found.');
    const outName = path.basename(archivePath).replace(/\.lz4$/i, '') || 'extracted.bin';
    const outPath = path.join(destDir, outName);
    emitProgress(20, outName);
    await runBinary(codecs.lz4, ['-d', '-f', archivePath, outPath], { timeoutMs: 0 });
    emitProgress(100, outName);
    return { destDir, engine: 'lz4.exe' };
  }

  if (fmt === 'br') {
    if (!codecs.brotli) throw new Error('Bundled brotli.exe codec not found.');
    const outName = path.basename(archivePath).replace(/\.br$/i, '') || 'extracted.bin';
    const outPath = path.join(destDir, outName);
    emitProgress(20, outName);
    await runBinary(codecs.brotli, ['-d', '-f', archivePath, '-o', outPath], { timeoutMs: 0 });
    emitProgress(100, outName);
    return { destDir, engine: 'brotli.exe' };
  }

  if (!codecs.sevenZip) throw new Error('Bundled 7z.exe codec not found.');
  const mode = opts.preserveFolders !== false ? 'x' : 'e';
  const args = [mode, `-o${destDir}`, '-sccUTF-8', '-bso0', '-bsp1', `-mmt=${threads}`];
  if (opts.overwrite === 'skip') args.push('-aos');
  else if (opts.overwrite === 'rename') args.push('-aou');
  else args.push('-y');
  if (opts.password) args.push(`-p${opts.password}`);
  else args.push('-p');
  args.push('--', archivePath);

  if (Array.isArray(opts.selectedPaths) && opts.selectedPaths.length > 0) {
    for (const p of opts.selectedPaths) {
      if (p) args.push(String(p));
    }
  }

  try {
    await runBinary(codecs.sevenZip, args, {
      timeoutMs: 0,
      onProgress: opts.onProgress ? (p) => opts.onProgress({ stage: 'extract', ...p }) : undefined,
    });
    return { destDir, engine: path.basename(codecs.sevenZip) };
  } catch (err) {
    const msg = `${err?.stderr || ''} ${err?.message || ''}`;
    if (/wrong password|can not open encrypted/i.test(msg)) {
      const pwErr = new Error('Incorrect password or password required.');
      pwErr.code = 'ARCHIVE_PASSWORD';
      throw pwErr;
    }
    throw err;
  }
}

async function extractEntryBytesNative(codecs, archivePath, entryPath, password) {
  const tmp = await makeTempDir('rjsp-view-');
  try {
    await extractArchiveNative(codecs, {
      archivePath,
      destDir: tmp,
      preserveFolders: true,
      overwrite: 'overwrite',
      selectedPaths: [entryPath],
      password,
    });
    const candidate = path.join(tmp, entryPath.replace(/\//g, path.sep));
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return new Uint8Array(await fs.promises.readFile(candidate));
    }
    // Single-stream extraction fallback
    const files = await fs.promises.readdir(tmp, { withFileTypes: true });
    const firstFile = files.find((f) => f.isFile());
    if (firstFile) {
      return new Uint8Array(await fs.promises.readFile(path.join(tmp, firstFile.name)));
    }
    throw new Error(`Entry not found after extraction: ${entryPath}`);
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

function build7zCreateArgs(format, destArchivePath, sourceNames, opts = {}) {
  const level = Math.min(9, Math.max(0, Number(opts.compressionLevel ?? 5)));
  const threads = getOptimalCodecThreads();
  const fmtFlagMap = {
    '7z': '-t7z',
    zip: '-tzip',
    tar: '-ttar',
    gz: '-tgzip',
    bz2: '-tbzip2',
    xz: '-txz',
  };
  const args = ['a', fmtFlagMap[format] || '-t7z', `-mx=${level}`, `-mmt=${threads}`, '-sccUTF-8', '-bso0', '-bsp1', '-y'];
  if (format === '7z' && opts.solid) {
    args.push('-ms=on');
  }
  if (opts.password && (format === '7z' || format === 'zip')) {
    args.push(`-p${opts.password}`);
    if (format === '7z') args.push('-mhe=on');
    else if (opts.encryptionType !== 'zipcrypto') args.push('-mem=AES256');
  }
  if (opts.splitSizeBytes && opts.splitSizeBytes > 0) {
    args.push(`-v${Math.max(1024, Math.floor(opts.splitSizeBytes))}b`);
  }
  args.push('--', destArchivePath, ...sourceNames);
  return args;
}

const activeArchiveLocks = new Map();

async function withArchiveLock(archivePath, taskFn) {
  const key = path.normalize(String(archivePath || '')).toLowerCase();
  const prev = activeArchiveLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  activeArchiveLocks.set(key, chained);
  try {
    await prev;
    return await taskFn();
  } finally {
    release();
    if (activeArchiveLocks.get(key) === chained) {
      activeArchiveLocks.delete(key);
    }
  }
}

async function createArchiveNative(codecs, opts) {
  const destArchivePath = validateFsPath(opts.destArchivePath);
  if (!destArchivePath || destArchivePath.startsWith('-')) {
    throw new Error(`Invalid destination archive path: ${destArchivePath}`);
  }
  return withArchiveLock(destArchivePath, () => createArchiveNativeUnlocked(codecs, destArchivePath, opts));
}

async function createArchiveNativeUnlocked(codecs, destArchivePath, opts) {
  const rawSources = (opts.sourcePaths || []).filter(
    (p) => typeof p === 'string' && p.trim() && !p.startsWith('--')
  );
  const sourcePaths = Array.from(new Set(rawSources.map(validateFsPath)));
  if (sourcePaths.length === 0) throw new Error('Select at least one file or folder.');
  if (sourcePaths.some((p) => p.toLowerCase() === destArchivePath.toLowerCase())) {
    throw new Error('Destination archive path cannot be the same as one of the selected source files.');
  }
  const format = String(opts.format || detectFormatIdFromPath(destArchivePath)).toLowerCase();
  const level = Math.min(9, Math.max(0, Number(opts.compressionLevel ?? 5)));
  const threads = getOptimalCodecThreads();
  const outLabel = path.basename(destArchivePath);
  const emitProgress = (percent, currentFile) => {
    if (opts.onProgress) {
      opts.onProgress({ stage: 'create', percent, currentFile });
    }
  };

  await fs.promises.mkdir(path.dirname(destArchivePath), { recursive: true });
  if (!opts.append && fs.existsSync(destArchivePath)) {
    await fs.promises.unlink(destArchivePath);
  }

  const commonCwd = path.dirname(sourcePaths[0]);
  const relSources = sourcePaths.map((p) => {
    const rel = path.relative(commonCwd, p);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : p;
  });

  if (['tgz', 'tbz2', 'txz', 'tzst'].includes(format)) {
    if (!codecs.sevenZip) throw new Error('Bundled 7z.exe codec required for compound TAR creation.');
    const tmp = await makeTempDir('rjsp-tar-');
    try {
      const tmpTar = path.join(tmp, 'bundle.tar');
      emitProgress(5, 'Packing TAR container');
      await runBinary(
        codecs.sevenZip,
        ['a', '-ttar', '-sccUTF-8', '-bso0', '-bsp1', '-y', '--', tmpTar, ...relSources],
        {
          cwd: commonCwd,
          timeoutMs: 0,
          onProgress: opts.onProgress
            ? (p) => emitProgress(Math.round(p.percent * 0.45), p.currentFile || 'Packing TAR container')
            : undefined,
        }
      );
      if (format === 'tzst') {
        if (!codecs.zstd) throw new Error('Bundled zstd.exe codec not found.');
        emitProgress(55, `Zstandard compressing ${outLabel}`);
        await runBinary(
          codecs.zstd,
          [`-${Math.max(1, level * 2)}`, `-T${threads}`, '-f', tmpTar, '-o', destArchivePath],
          { timeoutMs: 0 }
        );
        emitProgress(100, outLabel);
        return { destArchivePath, engine: '7z.exe + zstd.exe' };
      }
      const secondFmt = format === 'tgz' ? 'gz' : format === 'tbz2' ? 'bz2' : 'xz';
      const args = build7zCreateArgs(secondFmt, destArchivePath, [tmpTar], { compressionLevel: level });
      await runBinary(codecs.sevenZip, args, {
        timeoutMs: 0,
        onProgress: opts.onProgress
          ? (p) => emitProgress(45 + Math.round(p.percent * 0.55), outLabel)
          : undefined,
      });
      return { destArchivePath, engine: path.basename(codecs.sevenZip) };
    } finally {
      await fs.promises.rm(tmp, { recursive: true, force: true });
    }
  }

  if (format === 'zst' || format === 'lz4' || format === 'br') {
    const firstFile = sourcePaths[0];
    if (fs.statSync(firstFile).isDirectory()) {
      throw new Error(`.${format} compresses a single file. Choose .tar.zst (TZST) or .7z for folders.`);
    }
    const baseName = path.basename(firstFile);
    emitProgress(15, baseName);
    if (format === 'zst') {
      if (!codecs.zstd) throw new Error('Bundled zstd.exe codec not found.');
      await runBinary(
        codecs.zstd,
        [`-${Math.max(1, level * 2)}`, `-T${threads}`, '-f', firstFile, '-o', destArchivePath],
        { timeoutMs: 0 }
      );
      emitProgress(100, outLabel);
      return { destArchivePath, engine: 'zstd.exe' };
    }
    if (format === 'lz4') {
      if (!codecs.lz4) throw new Error('Bundled lz4.exe codec not found.');
      const lz4Lvl = Math.min(12, Math.max(1, level));
      await runBinary(codecs.lz4, [`-${lz4Lvl}`, '-f', firstFile, destArchivePath], { timeoutMs: 0 });
      emitProgress(100, outLabel);
      return { destArchivePath, engine: 'lz4.exe' };
    }
    if (format === 'br') {
      if (!codecs.brotli) throw new Error('Bundled brotli.exe codec not found.');
      const brQ = Math.min(11, Math.max(1, Math.round(level * 1.2)));
      await runBinary(codecs.brotli, ['-q', String(brQ), '-f', firstFile, '-o', destArchivePath], {
        timeoutMs: 0,
      });
      emitProgress(100, outLabel);
      return { destArchivePath, engine: 'brotli.exe' };
    }
  }

  if (!codecs.sevenZip) throw new Error('Bundled 7z.exe codec not found.');
  const args = build7zCreateArgs(format, destArchivePath, relSources, opts);
  await runBinary(codecs.sevenZip, args, {
    cwd: commonCwd,
    timeoutMs: 0,
    onProgress: opts.onProgress ? (p) => opts.onProgress({ stage: 'create', ...p }) : undefined,
  });
  return { destArchivePath, engine: path.basename(codecs.sevenZip) };
}

async function testArchiveNative(codecs, archivePath, password) {
  const target = validateFsPath(archivePath);
  const start = Date.now();
  const fmt = detectFormatIdFromPath(target);

  if (fmt === 'zst' || fmt === 'tzst') {
    if (!codecs.zstd) throw new Error('Bundled zstd.exe codec not found.');
    await runBinary(codecs.zstd, ['-t', target]);
    const dur = Math.max(1, Date.now() - start);
    return {
      archiveName: path.basename(target),
      formatLabel: fmt === 'tzst' ? 'TAR.ZST Archive' : 'Zstandard Archive',
      testedCount: 1,
      okCount: 1,
      errorCount: 0,
      durationMs: dur,
      files: [
        {
          path: path.basename(target),
          status: 'ok',
          expectedCrc32: 'XXH64',
          actualCrc32: 'XXH64',
          sha256: 'Verified by zstd.exe -t',
          message: 'OK',
          size: fs.statSync(target).size,
        },
      ],
      summary: 'All OK — verified frame checksum using bundled zstd.exe 1.6.0.',
    };
  }

  if (fmt === 'lz4') {
    if (!codecs.lz4) throw new Error('Bundled lz4.exe codec not found.');
    await runBinary(codecs.lz4, ['-t', target]);
    const dur = Math.max(1, Date.now() - start);
    return {
      archiveName: path.basename(target),
      formatLabel: 'LZ4 Stream',
      testedCount: 1,
      okCount: 1,
      errorCount: 0,
      durationMs: dur,
      files: [
        {
          path: path.basename(target),
          status: 'ok',
          expectedCrc32: 'xxHash',
          actualCrc32: 'xxHash',
          sha256: 'Verified by lz4.exe -t',
          message: 'OK',
          size: fs.statSync(target).size,
        },
      ],
      summary: 'All OK — verified stream using bundled lz4.exe 1.12.0.',
    };
  }

  if (!codecs.sevenZip) throw new Error('Bundled 7z.exe codec not found.');
  const info = await inspectArchiveNative(codecs, target, password);
  const args = ['t', '-sccUTF-8', '-bso0', '-bsp1'];
  if (password) args.push(`-p${password}`);
  else args.push('-p');
  args.push('--', target);

  await runBinary(codecs.sevenZip, args, { timeoutMs: 0 });
  const dur = Math.max(1, Date.now() - start);
  const fileEntries = info.entries.filter((e) => !e.isDirectory);
  return {
    archiveName: path.basename(target),
    formatLabel: info.formatLabel,
    testedCount: fileEntries.length,
    okCount: fileEntries.length,
    errorCount: 0,
    durationMs: dur,
    files: fileEntries.map((e) => ({
      path: e.path,
      status: 'ok',
      expectedCrc32: e.crc32 || 'OK',
      actualCrc32: e.crc32 || 'OK',
      sha256: `Verified by ${path.basename(codecs.sevenZip)}`,
      message: 'OK',
      size: e.size,
    })),
    summary: `All OK — ${fileEntries.length} file${fileEntries.length === 1 ? '' : 's'} verified via bundled ${path.basename(codecs.sevenZip)}.`,
  };
}

async function convertArchiveNative(codecs, opts) {
  const sourceArchivePath = validateFsPath(opts.sourceArchivePath);
  const targetFormat = String(opts.targetFormat || '7z').toLowerCase();
  const level = Math.min(9, Math.max(0, Number(opts.compressionLevel ?? 5)));
  const destDir = opts.destDir ? validateFsPath(opts.destDir) : path.dirname(sourceArchivePath);

  const extMap = {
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
    tbz2: '.tar.bz2',
    lz4: '.lz4',
    br: '.br',
  };
  const baseName = path.basename(sourceArchivePath);
  const stem = baseName.replace(
    /\.(tar\.gz|tar\.bz2|tar\.xz|tar\.zst|tgz|tbz2|txz|tzst|zipx|zip|rar|7z|tar|gz|bz2|xz|zst|lz4|br|cab|iso)$/i,
    ''
  ) || 'converted';
  const outName = `${stem}${extMap[targetFormat] || `.${targetFormat}`}`;
  const destArchivePath = path.join(destDir, outName);

  const tmp = await makeTempDir('rjsp-conv-');
  try {
    await extractArchiveNative(codecs, {
      archivePath: sourceArchivePath,
      destDir: tmp,
      preserveFolders: true,
      overwrite: 'overwrite',
      password: opts.password,
    });
    const topItems = (await fs.promises.readdir(tmp)).map((n) => path.join(tmp, n));
    if (topItems.length === 0) {
      throw new Error('Source archive contains no files to convert.');
    }
    const created = await createArchiveNative(codecs, {
      sourcePaths: topItems,
      destArchivePath,
      format: targetFormat,
      compressionLevel: level,
      solid: targetFormat === '7z',
    });
    const stat = await fs.promises.stat(destArchivePath);
    return {
      filename: outName,
      destArchivePath: created.destArchivePath,
      sizeBytes: stat.size,
      engine: created.engine,
    };
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

async function runNativeBenchmark(codecs) {
  if (!codecs.sevenZip) {
    throw new Error('Bundled 7z.exe codec not found for native hardware benchmark.');
  }
  const { stdout } = await runBinary(codecs.sevenZip, ['b', '1'], { timeoutMs: 45000 });
  return parse7zBenchmarkOutput(stdout);
}

/**
 * Converts an in-memory archive buffer using desktop codecs when running in Electron desktop
 * on Sample Workspace items that use desktop-only codecs (e.g. converting to .7z or .zst or extracting .rar).
 */
async function convertBufferNative(codecs, opts) {
  const tmp = await makeTempDir('rjsp-bufconv-');
  try {
    const safeName = path.basename(String(opts.sourceFilename || 'archive.zip')).replace(/[\\/:*?"<>|\0]/g, '_');
    const srcFile = path.join(tmp, safeName);
    await fs.promises.writeFile(srcFile, Buffer.from(opts.sourceBytes));
    const res = await convertArchiveNative(codecs, {
      sourceArchivePath: srcFile,
      targetFormat: opts.targetFormat,
      compressionLevel: opts.compressionLevel,
      password: opts.password,
      destDir: tmp,
    });
    const outBytes = new Uint8Array(await fs.promises.readFile(res.destArchivePath));
    return {
      filename: res.filename,
      data: outBytes,
      engine: res.engine,
    };
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

async function inspectBufferNative(codecs, filename, bytes, password, opts = {}) {
  const tmp = await makeTempDir('rjsp-bufinsp-');
  try {
    const safeName = path.basename(String(filename || 'archive.7z')).replace(/[\\/:*?"<>|\0]/g, '_');
    const srcFile = path.join(tmp, safeName);
    await fs.promises.writeFile(srcFile, Buffer.from(bytes));
    return await inspectArchiveNative(codecs, srcFile, password, opts);
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

async function extractBufferNative(codecs, filename, bytes, opts = {}) {
  const tmp = await makeTempDir('rjsp-bufext-');
  try {
    const safeName = path.basename(String(filename || 'archive.7z')).replace(/[\\/:*?"<>|\0]/g, '_');
    const srcFile = path.join(tmp, safeName);
    const outDir = path.join(tmp, 'out');
    await fs.promises.writeFile(srcFile, Buffer.from(bytes));
    await extractArchiveNative(codecs, {
      archivePath: srcFile,
      destDir: outDir,
      preserveFolders: true,
      overwrite: 'overwrite',
      selectedPaths: opts.selectedPaths,
      password: opts.password,
    });

    const collected = [];
    const walk = async (dir, relPrefix) => {
      const dirents = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const d of dirents) {
        const full = path.join(dir, d.name);
        const rel = relPrefix ? `${relPrefix}/${d.name}` : d.name;
        const st = await fs.promises.stat(full);
        if (d.isDirectory()) {
          collected.push({ path: rel, data: new Uint8Array(0), isDirectory: true, modified: st.mtimeMs });
          await walk(full, rel);
        } else {
          collected.push({
            path: rel,
            data: new Uint8Array(await fs.promises.readFile(full)),
            isDirectory: false,
            modified: st.mtimeMs,
          });
        }
      }
    };
    await walk(outDir, '');
    return collected;
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

async function splitArchiveNative(opts) {
  const { sourcePath, partBytes, destDir } = opts;
  const cleanSrc = path.normalize(sourcePath);
  const stat = await fs.promises.stat(cleanSrc);
  const baseName = path.basename(cleanSrc);
  const targetDir = destDir ? path.normalize(destDir) : path.dirname(cleanSrc);

  const partPaths = [];
  const readStream = fs.createReadStream(cleanSrc, { highWaterMark: partBytes });

  let partIdx = 1;
  let currentPartStream = null;
  let currentPartWritten = 0;

  for await (const chunk of readStream) {
    let offset = 0;
    while (offset < chunk.length) {
      if (!currentPartStream || currentPartWritten >= partBytes) {
        if (currentPartStream) {
          currentPartStream.end();
        }
        const partFilename = `${baseName}.part${partIdx++}`;
        const partPath = path.join(targetDir, partFilename);
        partPaths.push(partPath);
        currentPartStream = fs.createWriteStream(partPath);
        currentPartWritten = 0;
      }
      const needed = partBytes - currentPartWritten;
      const toWrite = chunk.slice(offset, offset + needed);
      currentPartStream.write(toWrite);
      currentPartWritten += toWrite.length;
      offset += toWrite.length;
    }
  }
  if (currentPartStream) {
    await new Promise((resolve, reject) => {
      currentPartStream.end(() => resolve());
      currentPartStream.on('error', reject);
    });
  }

  return { partPaths, partCount: partPaths.length, baseName };
}

async function mergeVolumesNative(opts) {
  const { partPaths, destDir } = opts;
  if (!partPaths || partPaths.length === 0) {
    throw new Error('No part paths specified to merge');
  }
  const sorted = [...partPaths].sort((a, b) => {
    const m1 = a.match(/\.part(\d+)$/i);
    const m2 = b.match(/\.part(\d+)$/i);
    const n1 = m1 ? parseInt(m1[1], 10) : 0;
    const n2 = m2 ? parseInt(m2[1], 10) : 0;
    return n1 - n2;
  });

  const firstPart = sorted[0];
  const baseName = path.basename(firstPart).replace(/\.part\d+$/i, '');
  const outDir = destDir ? path.normalize(destDir) : path.dirname(firstPart);
  const outputPath = path.join(outDir, baseName);

  const outStream = fs.createWriteStream(outputPath);
  let sizeBytes = 0;

  for (const part of sorted) {
    await new Promise((resolve, reject) => {
      const rs = fs.createReadStream(part);
      rs.on('data', (c) => {
        sizeBytes += c.length;
      });
      rs.pipe(outStream, { end: false });
      rs.on('end', resolve);
      rs.on('error', reject);
    });
  }
  await new Promise((resolve, reject) => {
    outStream.end(() => resolve());
    outStream.on('error', reject);
  });

  return { outputPath, filename: baseName, sizeBytes };
}

async function protectArchiveNative(codecs, opts) {
  const { archivePath, existingPassword, newPassword, encryptionType = 'aes-256' } = opts;
  const cleanPath = path.normalize(archivePath);
  const ext = path.extname(cleanPath).toLowerCase();
  const format = ext === '.7z' ? '7z' : 'zip';

  if (!codecs.sevenZip) {
    throw new Error('7-Zip codec (7z.exe) is required for native archive encryption.');
  }

  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'rjsp-protect-'));
  const stageDir = path.join(tmp, 'extracted');
  await fs.promises.mkdir(stageDir, { recursive: true });

  try {
    const extractArgs = ['x', cleanPath, `-o${stageDir}`, '-y', '-bso0', '-bsp0'];
    if (existingPassword) extractArgs.push(`-p${existingPassword}`);
    await runBinary(codecs.sevenZip, extractArgs);

    const tmpOut = path.join(tmp, `encrypted${ext}`);
    const createArgs = ['a', tmpOut, path.join(stageDir, '*'), '-r', '-y', '-bso0', '-bsp0'];
    if (format === '7z') {
      createArgs.push('-t7z', '-mx=7', '-mhe=on');
      if (newPassword) createArgs.push(`-p${newPassword}`);
    } else {
      createArgs.push('-tzip', '-mx=5');
      if (encryptionType === 'aes-256') {
        createArgs.push('-mem=AES256');
      } else {
        createArgs.push('-mem=ZipCrypto');
      }
      if (newPassword) createArgs.push(`-p${newPassword}`);
    }

    await runBinary(codecs.sevenZip, createArgs);
    await fs.promises.copyFile(tmpOut, cleanPath);
    return {
      archivePath: cleanPath,
      encrypted: Boolean(newPassword),
      encryptionType,
    };
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

const ARCHIVE_AQS_FILTER = [
  '.zip', '.zipx', '.rar', '.7z', '.tar', '.gz', '.gzip', '.tgz',
  '.tbz2', '.tbz', '.txz', '.tzst', '.bz2', '.xz', '.zst', '.lz4',
  '.cab', '.iso', '.wim',
]
  .map((ext) => `System.FileExtension:="${ext}"`)
  .join(' OR ');

function buildWindowsContextMenuRegistryPlan(exePath, contextMenuPrefs = {}) {
  const cleanExe = String(exePath || '').trim() || 'C:\\Program Files\\RJSP Archive Manager\\RJSP Archive Manager.exe';
  const iconVal = `${cleanExe},0`;
  const prefs = {
    extractHere: contextMenuPrefs.extractHere !== false,
    extractToFolder: contextMenuPrefs.extractToFolder !== false,
    addToArchive: contextMenuPrefs.addToArchive !== false,
    openWithManager: contextMenuPrefs.openWithManager !== false,
    sendToMenu: contextMenuPrefs.sendToMenu !== false,
    win11ClassicMenu: Boolean(contextMenuPrefs.win11ClassicMenu),
  };

  const fileVerbs = [];
  if (prefs.openWithManager) {
    fileVerbs.push({
      key: '01_OpenWith',
      label: 'Open with RJSP Archive Manager',
      command: `"${cleanExe}" "%1"`,
      multiSelect: true,
    });
  }
  if (prefs.extractToFolder) {
    fileVerbs.push({
      key: '02_ExtractFiles',
      label: 'Extract files...',
      command: `"${cleanExe}" --extract-to "%1"`,
      appliesTo: ARCHIVE_AQS_FILTER,
    });
  }
  if (prefs.extractHere) {
    fileVerbs.push({
      key: '03_ExtractHere',
      label: 'Extract Here',
      command: `"${cleanExe}" --extract-here "%1"`,
      appliesTo: ARCHIVE_AQS_FILTER,
    });
  }
  if (prefs.extractToFolder) {
    fileVerbs.push({
      key: '04_ExtractToFolder',
      label: 'Extract to subfolder\\',
      command: `"${cleanExe}" --extract-folder "%1"`,
      appliesTo: ARCHIVE_AQS_FILTER,
    });
  }
  if (prefs.extractHere || prefs.extractToFolder) {
    fileVerbs.push({
      key: '05_TestArchive',
      label: 'Test archive',
      command: `"${cleanExe}" --test "%1"`,
      appliesTo: ARCHIVE_AQS_FILTER,
      separatorBefore: true,
    });
  }
  if (prefs.addToArchive) {
    fileVerbs.push(
      {
        key: '06_AddToArchive',
        label: 'Add to archive...',
        command: `"${cleanExe}" --add "%1"`,
        separatorBefore: fileVerbs.length > 0,
        multiSelect: true,
      },
      {
        key: '07_AddToZip',
        label: 'Add to archive (.zip)',
        command: `"${cleanExe}" --add-quick "%1"`,
        multiSelect: true,
      },
      {
        key: '08_AddTo7z',
        label: 'Add to archive (.7z)',
        command: `"${cleanExe}" --add-quick-7z "%1"`,
        multiSelect: true,
      }
    );
  }

  const folderVerbs = [];
  if (prefs.addToArchive) {
    folderVerbs.push(
      {
        key: '01_AddToArchive',
        label: 'Add to archive...',
        command: `"${cleanExe}" --add "%1"`,
        multiSelect: true,
      },
      {
        key: '02_AddToZip',
        label: 'Add to archive (.zip)',
        command: `"${cleanExe}" --add-quick "%1"`,
        multiSelect: true,
      },
      {
        key: '03_AddTo7z',
        label: 'Add to archive (.7z)',
        command: `"${cleanExe}" --add-quick-7z "%1"`,
        multiSelect: true,
      }
    );
  }
  if (prefs.openWithManager) {
    folderVerbs.push({
      key: '04_OpenWith',
      label: 'Open folder in RJSP Archive Manager',
      command: `"${cleanExe}" "%1"`,
      separatorBefore: folderVerbs.length > 0,
    });
  }

  const backgroundVerbs = [];
  if (prefs.openWithManager) {
    backgroundVerbs.push({
      key: '01_OpenWith',
      label: 'Open folder in RJSP Archive Manager',
      command: `"${cleanExe}" "%V"`,
    });
  }
  if (prefs.addToArchive) {
    backgroundVerbs.push({
      key: '02_AddToArchive',
      label: 'Add folder to archive...',
      command: `"${cleanExe}" --add "%V"`,
    });
  }

  return {
    exePath: cleanExe,
    iconVal,
    prefs,
    fileVerbs,
    folderVerbs,
    backgroundVerbs,
  };
}

function psEscape(str) {
  return String(str || '').replace(/'/g, "''");
}

function regEscape(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getWinRegExePath() {
  const sysRoot = process.env.SystemRoot || process.env.WINDIR;
  if (sysRoot) {
    const full = path.join(sysRoot, 'System32', 'reg.exe');
    if (fs.existsSync(full)) return full;
  }
  return 'reg.exe';
}

function sanitizeRegistryError(err) {
  const raw = String((err && (err.stderr || err.message)) || err || 'Unknown registry error');
  const withoutClixml = raw
    .replace(/#< CLIXML[\s\S]*$/i, '')
    .replace(/-EncodedCommand\s+[A-Za-z0-9+/=]+/gi, '-EncodedCommand <omitted>')
    .replace(/\r?\n+/g, ' ')
    .trim();
  if (!withoutClixml) {
    return 'Windows Registry update failed. Ensure your Windows account permits HKCU\\Software\\Classes edits.';
  }
  return withoutClixml.length > 220 ? `${withoutClixml.slice(0, 217)}...` : withoutClixml;
}

function buildWindowsContextMenuRegContent(plan) {
  const exeName =
    path.win32.basename(String(plan.exePath || '').replace(/\//g, '\\')) ||
    'RJSP Archive Manager.exe';
  const lines = [
    'Windows Registry Editor Version 5.00',
    '',
    '[-HKEY_CURRENT_USER\\Software\\Classes\\*\\shell\\RJSPArchiveManager]',
    '[-HKEY_CURRENT_USER\\Software\\Classes\\Directory\\shell\\RJSPAddToArchive]',
    '[-HKEY_CURRENT_USER\\Software\\Classes\\Directory\\shell\\RJSPArchiveManager]',
    '[-HKEY_CURRENT_USER\\Software\\Classes\\Directory\\Background\\shell\\RJSPArchiveManager]',
    '',
  ];

  const emitSection = (baseSubKey, verbs) => {
    if (!verbs || verbs.length === 0) return;
    const fullBase = `HKEY_CURRENT_USER\\${baseSubKey}`;
    lines.push(
      `[${fullBase}]`,
      '"MUIVerb"="RJSP Archive Manager"',
      `"Icon"="${regEscape(plan.iconVal)}"`,
      '"SubCommands"=""',
      '"MultiSelectModel"="Player"',
      ''
    );

    for (const v of verbs) {
      const verbKey = `${fullBase}\\shell\\${v.key}`;
      lines.push(
        `[${verbKey}]`,
        `"MUIVerb"="${regEscape(v.label)}"`,
        `"Icon"="${regEscape(plan.iconVal)}"`
      );
      if (v.appliesTo) {
        lines.push(`"AppliesTo"="${regEscape(v.appliesTo)}"`);
      }
      if (v.separatorBefore) {
        lines.push('"CommandFlags"=dword:00000020');
      }
      if (v.multiSelect) {
        lines.push('"MultiSelectModel"="Player"');
      }
      lines.push(
        '',
        `[${verbKey}\\command]`,
        `@="${regEscape(v.command)}"`,
        ''
      );
    }
  };

  emitSection('Software\\Classes\\*\\shell\\RJSPArchiveManager', plan.fileVerbs);
  emitSection('Software\\Classes\\Directory\\shell\\RJSPArchiveManager', plan.folderVerbs);
  emitSection('Software\\Classes\\Directory\\Background\\shell\\RJSPArchiveManager', plan.backgroundVerbs);

  const appKey = `HKEY_CURRENT_USER\\Software\\Classes\\Applications\\${exeName}`;
  lines.push(
    `[${appKey}]`,
    '"FriendlyAppName"="RJSP Archive Manager"',
    '',
    `[${appKey}\\DefaultIcon]`,
    `@="${regEscape(plan.iconVal)}"`,
    '',
    `[${appKey}\\shell\\open\\command]`,
    `@="\\"${regEscape(plan.exePath)}\\" \\"%1\\""`,
    ''
  );

  if (plan.prefs.win11ClassicMenu) {
    lines.push(
      '[HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32]',
      '@=""',
      ''
    );
  } else {
    lines.push(
      '[-HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}]',
      ''
    );
  }

  return lines.join('\r\n');
}

// .NET RegistryKey fallback script when reg.exe is blocked
function buildContextMenuPowerShellScript(plan) {
  const exeName =
    path.win32.basename(String(plan.exePath || "").replace(/\//g, "\\")) ||
    "RJSP Archive Manager.exe";
  const lines = [
    "$ErrorActionPreference = \"Stop\"",
    "$hkcu = [Microsoft.Win32.Registry]::CurrentUser",
    "function Remove-RegTree($subKey) {",
    "  $existing = $hkcu.OpenSubKey($subKey, $false)",
    "  if ($null -ne $existing) {",
    "    $existing.Close()",
    "    $hkcu.DeleteSubKeyTree($subKey, $false)",
    "  }",
    "}",
    "function Set-RegVerb($subKey, $label, $icon, $cmd, $appliesTo, $sepBefore, $multiSelect) {",
    "  $k = $hkcu.CreateSubKey($subKey, $true)",
    "  $k.SetValue(\"MUIVerb\", $label, [Microsoft.Win32.RegistryValueKind]::String)",
    "  $k.SetValue(\"Icon\", $icon, [Microsoft.Win32.RegistryValueKind]::String)",
    "  if ($appliesTo) { $k.SetValue(\"AppliesTo\", $appliesTo, [Microsoft.Win32.RegistryValueKind]::String) }",
    "  if ($sepBefore) { $k.SetValue(\"CommandFlags\", 32, [Microsoft.Win32.RegistryValueKind]::DWord) }",
    "  if ($multiSelect) { $k.SetValue(\"MultiSelectModel\", \"Player\", [Microsoft.Win32.RegistryValueKind]::String) }",
    "  $k.Close()",
    "  $ck = $hkcu.CreateSubKey(\"$subKey\\command\", $true)",
    "  $ck.SetValue(\"\", $cmd, [Microsoft.Win32.RegistryValueKind]::String)",
    "  $ck.Close()",
    "}",
    "function Reset-ParentMenu($baseSubKey, $icon, $hasVerbs) {",
    "  Remove-RegTree $baseSubKey",
    "  if (-not $hasVerbs) { return }",
    "  $pk = $hkcu.CreateSubKey($baseSubKey, $true)",
    "  $pk.SetValue(\"MUIVerb\", \"RJSP Archive Manager\", [Microsoft.Win32.RegistryValueKind]::String)",
    "  $pk.SetValue(\"Icon\", $icon, [Microsoft.Win32.RegistryValueKind]::String)",
    "  $pk.SetValue(\"SubCommands\", \"\", [Microsoft.Win32.RegistryValueKind]::String)",
    "  $pk.SetValue(\"MultiSelectModel\", \"Player\", [Microsoft.Win32.RegistryValueKind]::String)",
    "  $pk.Close()",
    "}",
    "Remove-RegTree \"Software\\Classes\\Directory\\shell\\RJSPAddToArchive\"",
  ];

  const emitSection = (baseSubKey, verbs) => {
    lines.push(`$base = '${psEscape(baseSubKey)}'`);
    lines.push(`Reset-ParentMenu $base '${psEscape(plan.iconVal)}' $${verbs.length > 0 ? "true" : "false"}`);
    for (const v of verbs) {
      const subPath = `${baseSubKey}\\shell\\${v.key}`;
      lines.push(
        `Set-RegVerb '${psEscape(subPath)}' '${psEscape(v.label)}' '${psEscape(plan.iconVal)}' '${psEscape(v.command)}' '${psEscape(v.appliesTo || "")}' $${v.separatorBefore ? "true" : "false"} $${v.multiSelect ? "true" : "false"}`
      );
    }
  };

  emitSection("Software\\Classes\\*\\shell\\RJSPArchiveManager", plan.fileVerbs);
  emitSection("Software\\Classes\\Directory\\shell\\RJSPArchiveManager", plan.folderVerbs);
  emitSection("Software\\Classes\\Directory\\Background\\shell\\RJSPArchiveManager", plan.backgroundVerbs);

  const appSubKey = `Software\\Classes\\Applications\\${exeName}`;
  lines.push(
    `$ak = $hkcu.CreateSubKey('${psEscape(appSubKey)}', $true); $ak.SetValue("FriendlyAppName", "RJSP Archive Manager", [Microsoft.Win32.RegistryValueKind]::String); $ak.Close()`,
    `$aik = $hkcu.CreateSubKey('${psEscape(appSubKey)}\\DefaultIcon', $true); $aik.SetValue("", '${psEscape(plan.iconVal)}', [Microsoft.Win32.RegistryValueKind]::String); $aik.Close()`,
    `$ack = $hkcu.CreateSubKey('${psEscape(appSubKey)}\\shell\\open\\command', $true); $ack.SetValue("", '"${psEscape(plan.exePath)}" "%1"', [Microsoft.Win32.RegistryValueKind]::String); $ack.Close()`
  );

  if (plan.prefs.win11ClassicMenu) {
    lines.push(
      "$wk = $hkcu.CreateSubKey(\"Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32\", $true); $wk.SetValue(\"\", \"\", [Microsoft.Win32.RegistryValueKind]::String); $wk.Close()"
    );
  } else {
    lines.push("Remove-RegTree \"Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\"");
  }

  return lines.join("\n");
}

async function syncWindowsContextMenu(exePath, contextMenuPrefs = {}, shortcutHelper = null) {
  const plan = buildWindowsContextMenuRegistryPlan(exePath, contextMenuPrefs);
  if (process.platform !== 'win32') {
    return {
      supported: false,
      applied: false,
      fileVerbCount: plan.fileVerbs.length,
      folderVerbCount: plan.folderVerbs.length,
      win11ClassicMenu: plan.prefs.win11ClassicMenu,
      message: 'Windows Registry context menu sync is only active when running on Windows 10/11.',
    };
  }

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'rjsp-reg-'));
  const regPath = path.join(tmpDir, 'context-menu.reg');
  try {
    const regContent = buildWindowsContextMenuRegContent(plan);
    const utf16Bom = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(regContent, 'utf16le')]);
    await fs.promises.writeFile(regPath, utf16Bom);

    try {
      await execFileAsync(getWinRegExePath(), ['import', regPath], {
        shell: false,
        windowsHide: true,
        timeout: 10000,
      });
    } catch (regErr) {
      const scriptPath = path.join(tmpDir, 'context-menu.ps1');
      await fs.promises.writeFile(scriptPath, buildContextMenuPowerShellScript(plan), 'utf8');
      try {
        await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
          { shell: false, windowsHide: true, timeout: 10000 }
        );
      } catch (psErr) {
        throw new Error(sanitizeRegistryError(psErr || regErr));
      }
    }
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }

  // Sync SendTo shortcut
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const sendToLnk = path.join(appData, 'Microsoft', 'Windows', 'SendTo', 'RJSP Archive Manager.lnk');
  if (plan.prefs.sendToMenu && typeof shortcutHelper === 'function') {
    try {
      shortcutHelper(sendToLnk, plan.exePath);
    } catch {
      // Ignore shortcut creation failures
    }
  } else if (!plan.prefs.sendToMenu && fs.existsSync(sendToLnk)) {
    try {
      await fs.promises.unlink(sendToLnk);
    } catch {
      // Ignore unlink failures
    }
  }

  return {
    supported: true,
    applied: true,
    fileVerbCount: plan.fileVerbs.length,
    folderVerbCount: plan.folderVerbs.length,
    win11ClassicMenu: plan.prefs.win11ClassicMenu,
    message: plan.prefs.win11ClassicMenu
      ? 'Updated Windows Explorer context menu & Win11 classic mode. Restart Explorer or sign out/in if classic mode was just changed.'
      : 'Updated Windows Explorer WinRAR-style context menu.',
  };
}

async function queryWinRegKeyExists(keyPath) {
  try {
    await execFileAsync(getWinRegExePath(), ['query', keyPath], {
      shell: false,
      windowsHide: true,
      timeout: 4000,
    });
    return true;
  } catch {
    return false;
  }
}

async function getWindowsContextMenuStatus() {
  if (process.platform !== 'win32') {
    return { supported: false, registered: false, win11ClassicMenu: false };
  }
  const [registered, win11ClassicMenu] = await Promise.all([
    queryWinRegKeyExists('HKCU\\Software\\Classes\\*\\shell\\RJSPArchiveManager\\shell'),
    queryWinRegKeyExists(
      'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32'
    ),
  ]);
  return {
    supported: true,
    registered,
    win11ClassicMenu,
  };
}

module.exports = {
  ARCHIVE_AQS_FILTER,
  ARCHIVE_EXTENSIONS,
  build7zCreateArgs,
  buildContextMenuPowerShellScript,
  buildWindowsContextMenuRegContent,
  buildWindowsContextMenuRegistryPlan,
  cancelActiveNativeOp,
  convertArchiveNative,
  convertBufferNative,
  createArchiveNative,
  deletePaths,
  detectFormatIdFromPath,
  extractArchiveNative,
  extractBufferNative,
  extractEntryBytesNative,
  getFileTypeLabel,
  getOptimalCodecThreads,
  getWindowsContextMenuStatus,
  inspectArchiveNative,
  inspectBufferNative,
  isArchiveFilename,
  isOperationLaunchIntent,
  listDrives,
  mergeOperationIntents,
  mergeVolumesNative,
  mkdir,
  parse7zBenchmarkOutput,
  parse7zProgressLine,
  parse7zSltOutput,
  parseLaunchArgs,
  parseZstdListOutput,
  protectArchiveNative,
  readDir,
  readFileBytes,
  renamePath,
  resolveCodecPaths,
  runNativeBenchmark,
  sanitizeRegistryError,
  splitArchiveNative,
  syncWindowsContextMenu,
  testArchiveNative,
  validateFsPath,
  validateSafeFilename,
  writeFileBytes,
};
