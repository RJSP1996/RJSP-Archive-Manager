import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const root = path.resolve(process.cwd());
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;

const downloadsDir = path.join(root, 'public', 'downloads');
fs.mkdirSync(downloadsDir, { recursive: true });

// Remove previous versioned build kit artifacts
for (const entry of fs.readdirSync(downloadsDir)) {
  if (
    /^RJSP-Archive-Manager-Build-Kit-v.*\.zip$/i.test(entry) ||
    /^build-windows-v.*\.bat$/i.test(entry)
  ) {
    fs.unlinkSync(path.join(downloadsDir, entry));
  }
}

const zipFiles = {};

const WINDOWS_CRLF_EXTS = new Set(['.bat', '.cmd', '.ps1', '.reg']);

function addFile(relPath, absPath) {
  const normalized = relPath.replace(/\\/g, '/');
  const ext = path.extname(normalized).toLowerCase();
  if (WINDOWS_CRLF_EXTS.has(ext)) {
    const crlf = fs.readFileSync(absPath, 'utf8').replace(/^\uFEFF/, '').replace(/\r?\n/g, '\r\n');
    zipFiles[normalized] = new TextEncoder().encode(crlf);
  } else {
    zipFiles[normalized] = new Uint8Array(fs.readFileSync(absPath));
  }
}

function addDirRecursive(absDir, relPrefix, excludeFn) {
  if (!fs.existsSync(absDir)) return;
  for (const name of fs.readdirSync(absDir)) {
    const full = path.join(absDir, name);
    const rel = relPrefix ? `${relPrefix}/${name}` : name;
    if (excludeFn && excludeFn(rel, name)) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      addDirRecursive(full, rel, excludeFn);
    } else if (stat.isFile()) {
      addFile(rel, full);
    }
  }
}

// Root project configs
for (const file of [
  'package.json',
  'index.html',
  'tsconfig.json',
  'vite.config.ts',
  'metadata.json',
  '.env.example',
]) {
  const full = path.join(root, file);
  if (fs.existsSync(full)) addFile(file, full);
}

// Complete source code
addDirRecursive(path.join(root, 'src'), 'src');

// Complete Windows Desktop wrapper, icons, NSIS, scripts, codecs README, reg templates
addDirRecursive(path.join(root, 'desktop'), 'desktop', (rel, name) => {
  return name === 'node_modules' || name === '.DS_Store';
});

// Pre-compiled production frontend (excluding downloads/ to avoid zip recursion)
const distDir = path.join(root, 'dist');
if (fs.existsSync(distDir)) {
  addDirRecursive(distDir, 'dist', (rel) => rel.startsWith('dist/downloads'));
}

// Public icon assets
addDirRecursive(path.join(root, 'public', 'icons'), 'public/icons');
const fav = path.join(root, 'public', 'favicon.ico');
if (fs.existsSync(fav)) addFile('public/favicon.ico', fav);

// Packager script itself
const selfScript = path.join(root, 'scripts', 'package-build-kit.mjs');
if (fs.existsSync(selfScript)) addFile('scripts/package-build-kit.mjs', selfScript);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();

const fileList = Object.keys(zipFiles).sort();
const builtAt = new Date().toISOString();

const innerManifest = {
  productName: 'RJSP Archive Manager',
  author: 'RJSP (Rodney Jan S. Parian)',
  version,
  appId: 'com.rjsp.archivemanager',
  builtAt,
  fileCount: fileList.length,
  includesPrebuiltDist: fs.existsSync(path.join(distDir, 'index.html')),
  keyChecksums: {
    'desktop/assets/icon.ico': zipFiles['desktop/assets/icon.ico']
      ? sha256(zipFiles['desktop/assets/icon.ico'])
      : null,
    'desktop/main.cjs': zipFiles['desktop/main.cjs']
      ? sha256(zipFiles['desktop/main.cjs'])
      : null,
    'desktop/build-windows.bat': zipFiles['desktop/build-windows.bat']
      ? sha256(zipFiles['desktop/build-windows.bat'])
      : null,
  },
  autoAcquiredOnWindows: [
    'Node.js 20+ LTS (verified/auto-installed via winget if absent)',
    'Electron runtime & Windows Chromium DLLs (ffmpeg.dll, d3dcompiler_47.dll, libEGL.dll, libGLESv2.dll, vk_swiftshader.dll)',
    'electron-builder & NSIS installer compiler toolchain',
  ],
  bundledCompressionEngines: fs.existsSync(path.join(root, 'desktop', 'codecs', 'CODECS-MANIFEST.json'))
    ? JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'codecs', 'CODECS-MANIFEST.json'), 'utf8'))
    : null,
};

zipFiles['desktop/BUILD-MANIFEST.json'] = new TextEncoder().encode(
  JSON.stringify(innerManifest, null, 2)
);

const zipped = zipSync(zipFiles, { level: 6 });

const zipName = `RJSP-Archive-Manager-Build-Kit-v${version}.zip`;
const batName = `build-windows-v${version}.bat`;
const zipOutPath = path.join(downloadsDir, zipName);
const batOutPath = path.join(downloadsDir, batName);

fs.writeFileSync(zipOutPath, zipped);

// Normalize CRLF for Windows .bat download
const batContent = fs
  .readFileSync(path.join(root, 'desktop', 'build-windows.bat'), 'utf8')
  .replace(/\r?\n/g, '\r\n');
fs.writeFileSync(batOutPath, batContent, 'utf8');

const batBytes = fs.readFileSync(batOutPath);

const publicManifest = {
  version,
  productName: 'RJSP Archive Manager',
  author: 'RJSP (Rodney Jan S. Parian)',
  builtAt,
  zip: {
    filename: zipName,
    url: `/downloads/${zipName}`,
    sizeBytes: zipped.byteLength,
    sha256: sha256(zipped),
    fileCount: fileList.length + 1,
  },
  bat: {
    filename: batName,
    url: `/downloads/${batName}`,
    sizeBytes: batBytes.byteLength,
    sha256: sha256(batBytes),
  },
  installerFilename: `RJSP-Archive-Manager-Setup-${version}.exe`,
  portableFilename: `RJSP-Archive-Manager-Portable-${version}.exe`,
  bundledCodecCount: innerManifest.bundledCompressionEngines?.binaries?.length ?? 0,
  includesPrebuiltDist: innerManifest.includesPrebuiltDist,
};

fs.writeFileSync(
  path.join(downloadsDir, 'build-kit-manifest.json'),
  JSON.stringify(publicManifest, null, 2)
);

console.log(
  `[build-kit] Packaged ${zipName} (${(zipped.byteLength / 1024).toFixed(1)} KB, ${
    fileList.length + 1
  } files)`
);
console.log(`[build-kit] Generated ${batName} (${batBytes.byteLength} bytes, CRLF)`);
console.log(`[build-kit] Wrote public/downloads/build-kit-manifest.json`);
