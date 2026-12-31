import { createArchive } from './archiveEngine';
import { crc32Hex } from './checksums';
import { APP_AUTHOR, APP_ID, APP_NAME, APP_VERSION } from '../version';
import { getFileTypeLabel, joinWindowsPath } from '../utils/formatters';
import type { VfsNode } from '../types/archive';

const enc = new TextEncoder();

export const ROOT_DRIVE = 'C:\\';
export const DEFAULT_FOLDER = 'C:\\Users\\RJSP\\Documents';

function makeFileNode(
  parentPath: string,
  name: string,
  data: Uint8Array,
  modified: number,
  extra?: Partial<VfsNode>
): VfsNode {
  const path = joinWindowsPath(parentPath, name);
  return {
    id: `vfs:${path}`,
    name,
    path,
    parentPath,
    isDirectory: false,
    size: data.length,
    packedSize: data.length,
    type: getFileTypeLabel(name, false),
    modified,
    crc32: crc32Hex(data),
    isArchive: false,
    data,
    ...extra,
  };
}

function makeFolderNode(parentPath: string, name: string, modified: number): VfsNode {
  const path = joinWindowsPath(parentPath, name);
  return {
    id: `vfs:${path}`,
    name,
    path,
    parentPath,
    isDirectory: true,
    size: 0,
    packedSize: 0,
    type: 'File folder',
    modified,
    crc32: '',
    isArchive: false,
  };
}

/**
 * Returns a clean empty directory structure with zero files, archives,
 * or subfolders inside Documents/Downloads/Desktop on program startup.
 */
export function buildEmptyWorkspace(): VfsNode[] {
  const now = Date.now();
  return [
    makeFolderNode('C:\\', 'Users', now),
    makeFolderNode('C:\\Users', 'RJSP', now),
    makeFolderNode('C:\\Users\\RJSP', 'Documents', now),
    makeFolderNode('C:\\Users\\RJSP', 'Downloads', now),
    makeFolderNode('C:\\Users\\RJSP', 'Desktop', now),
  ];
}

/**
 * Generates an optional demo workspace containing real binary
 * ZIP, AES-256 encrypted ZIP, TAR.GZ, and TAR archives.
 */
export async function buildInitialWorkspace(): Promise<VfsNode[]> {
  const now = new Date('2026-12-30T14:20:00Z').getTime();
  const shortVer = APP_VERSION.split('.').slice(0, 2).join('.');
  const nodes: VfsNode[] = [
    // Drive & root directory structure
    makeFolderNode('C:\\', 'Users', now - 86400000 * 60),
    makeFolderNode('C:\\Users', 'RJSP', now - 86400000 * 40),
    makeFolderNode('C:\\Users\\RJSP', 'Documents', now - 3600000 * 2),
    makeFolderNode('C:\\Users\\RJSP', 'Downloads', now - 3600000 * 6),
    makeFolderNode('C:\\Users\\RJSP', 'Desktop', now - 3600000 * 12),
    makeFolderNode('C:\\Users\\RJSP\\Documents', 'Extracted', now - 3600000 * 20),
    makeFolderNode('C:\\Users\\RJSP\\Documents', 'Project Source', now - 3600000 * 5),
    makeFolderNode('C:\\Users\\RJSP\\Documents', 'Release Builds', now - 3600000 * 3),
  ];

  // 1. Real release ZIP archive with nested folders and realistic source/doc files
  const releaseZip = await createArchive(
    [
      {
        path: 'README.md',
        data: enc.encode(
          `# ${APP_NAME} v${shortVer}\n\nAuthor: ${APP_AUTHOR}\n\n## Highlights\n- WinRAR-style desktop interface with modern dark charcoal theme\n- Universal archive engine (ZIP, ZIPX, TAR, TGZ, GZ, JAR, APK, EPUB)\n- AES-256 encryption, CRC32/CRC64/SHA-256 verification\n- Self-contained downloadable Windows Desktop Build Kit (.zip / .bat)\n`
        ),
        modified: now - 3600000 * 4,
      },
      {
        path: 'config/app-manifest.json',
        data: enc.encode(
          JSON.stringify(
            {
              appId: APP_ID,
              productName: APP_NAME,
              author: APP_AUTHOR,
              version: APP_VERSION,
              targetPlatform: 'win32-x64',
              engine: 'shared-web-electron',
            },
            null,
            2
          )
        ),
        modified: now - 3600000 * 5,
      },
      {
        path: 'config/file-associations.ini',
        data: enc.encode(
          `[Associations]\n.zip=1\n.zipx=1\n.rar=1\n.7z=1\n.tar=1\n.gz=1\n.tgz=1\n.bz2=1\n.xz=1\n.iso=1\n.cab=1\n`
        ),
        modified: now - 3600000 * 8,
      },
      {
        path: 'docs/Installation_Guide.txt',
        data: enc.encode(
          `${APP_NAME} v${APP_VERSION} — Windows Installation Guide\n========================================================\n\n1. Double-click RJSP-Archive-Manager-Setup-${APP_VERSION}.exe\n2. Choose installation directory (default: Program Files\\RJSP Archive Manager)\n3. Select optional Desktop shortcut and Windows Explorer context menu entries\n4. Configure file associations in Options -> Settings -> Windows Integration\n`
        ),
        modified: now - 3600000 * 14,
      },
      {
        path: 'scripts/build-release.bat',
        data: enc.encode(
          `@echo off\necho Building ${APP_NAME} v${APP_VERSION} Windows Installer...\ncall npm run build:kit\ncall desktop\\build-windows.bat\necho Done.\n`
        ),
        modified: now - 3600000 * 24,
      },
      {
        path: 'assets/brand-badge.svg',
        data: enc.encode(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64"><rect width="240" height="64" rx="10" fill="#232428" stroke="#d89b3c" stroke-width="2"/><text x="20" y="38" fill="#eceef2" font-family="Segoe UI,sans-serif" font-size="16" font-weight="700">RJSP Archive Manager</text></svg>`
        ),
        modified: now - 3600000 * 10,
      },
    ],
    {
      name: `RJSP_Release_v${shortVer}.zip`,
      format: 'zip',
      compressionLevel: 7,
      method: 'Deflate',
      comment: `Official ${APP_NAME} v${APP_VERSION} release bundle.\nBuilt and signed by ${APP_AUTHOR}.`,
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  nodes.push(
    makeFileNode(DEFAULT_FOLDER, releaseZip.filename, releaseZip.data, now - 1800000, {
      isArchive: true,
      archiveFormat: 'zip',
      comment: `Official ${APP_NAME} v${APP_VERSION} release bundle.`,
    })
  );

  // 2. Real AES-256 encrypted ZIP archive (password: rjsp)
  const encryptedZip = await createArchive(
    [
      {
        path: 'credentials_template.txt',
        data: enc.encode(
          `AES-256 Encrypted Vault Sample\n==============================\nDemo password used to lock this archive: rjsp\nAll entries inside use RFC-compliant WinZip AES-256 encryption.\n`
        ),
        modified: now - 86400000 * 1,
      },
      {
        path: 'signing_checklist.md',
        data: enc.encode(
          `# Release Signing Checklist\n\n- Verify SHA-256 checksums before publishing\n- Confirm icon.ico frames (16, 24, 32, 48, 64, 128, 256)\n- Test clean Windows 10/11 install and uninstall\n`
        ),
        modified: now - 86400000 * 1,
      },
    ],
    {
      name: 'Client_Backup_AES256.zip',
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      password: 'rjsp',
      encryptionType: 'aes-256',
      comment: 'Encrypted with AES-256. Demo unlock password: rjsp',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  nodes.push(
    makeFileNode(DEFAULT_FOLDER, encryptedZip.filename, encryptedZip.data, now - 86400000 * 1, {
      isArchive: true,
      archiveFormat: 'zip',
      encrypted: true,
      comment: 'Encrypted with AES-256. Demo unlock password: rjsp',
    })
  );

  // 3. Real TAR.GZ archive
  const tgzArchive = await createArchive(
    [
      {
        path: 'logs/build-2026-12-30.log',
        data: enc.encode(
          `[14:02:11] Starting RJSP Desktop Build Kit pipeline\n[14:02:14] Compiling shared Vite frontend bundle...\n[14:02:18] Copying icon.ico (16/24/32/48/64/128/256 px)\n[14:02:22] Packaging NSIS Windows installer...\n[14:02:29] SHA-256 manifest verified — SUCCESS.\n`
        ),
        modified: now - 86400000 * 2,
      },
      {
        path: 'manifests/checksums.sha256',
        data: enc.encode(
          `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  RJSP_Release_v${shortVer}.zip\n`
        ),
        modified: now - 86400000 * 2,
      },
      {
        path: 'manifests/formats.csv',
        data: enc.encode(
          `Format,Extension,Read,Write,Engine\nZIP,.zip,Yes,Yes,Shared\nTAR,.tar,Yes,Yes,Shared\nTAR.GZ,.tgz,Yes,Yes,Shared\nGZIP,.gz,Yes,Yes,Shared\nRAR5,.rar,Yes,No,Windows Codec\n7Z,.7z,Yes,Yes,Windows Codec\n`
        ),
        modified: now - 86400000 * 2,
      },
    ],
    {
      name: 'Build_Logs_Archive.tar.gz',
      format: 'tgz',
      compressionLevel: 7,
      method: 'Deflate',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  nodes.push(
    makeFileNode(DEFAULT_FOLDER, tgzArchive.filename, tgzArchive.data, now - 86400000 * 2, {
      isArchive: true,
      archiveFormat: 'tgz',
    })
  );

  // 4. Real TAR archive
  const tarArchive = await createArchive(
    [
      {
        path: 'firmware/bootloader.cfg',
        data: enc.encode(`arch=x86_64\nversion=1.8.2\nverify_crc32=true\n`),
        modified: now - 86400000 * 4,
      },
      {
        path: 'firmware/release-notes.txt',
        data: enc.encode(`Firmware package v1.8.2 — stable maintenance release.\n`),
        modified: now - 86400000 * 4,
      },
    ],
    {
      name: 'System_Config_Bundle.tar',
      format: 'tar',
      compressionLevel: 0,
      method: 'Tar',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  nodes.push(
    makeFileNode(DEFAULT_FOLDER, tarArchive.filename, tarArchive.data, now - 86400000 * 4, {
      isArchive: true,
      archiveFormat: 'tar',
    })
  );

  // 5. Real loose files in Documents so users can immediately compress them
  nodes.push(
    makeFileNode(
      DEFAULT_FOLDER,
      'Release_Notes.txt',
      enc.encode(
        `RJSP Archive Manager — Release Notes\n------------------------------------\nAuthor: RJSP (Rodney Jan S. Parian)\n\n• Familiar WinRAR-inspired toolbar, menu bar, and column browser\n• Real ZIP, AES-256 ZIP, TAR, TAR.GZ, and GZIP compression/extraction\n• Magic-byte inspection for 38 archive and disk-image formats\n• Complete Windows Electron + NSIS Installer Build Kit in /desktop/\n`
      ),
      now - 3600000 * 1
    ),
    makeFileNode(
      DEFAULT_FOLDER,
      'settings_backup.json',
      enc.encode(
        JSON.stringify(
          {
            theme: 'dark-charcoal',
            accent: 'amber',
            defaultFormat: 'zip',
            defaultCompressionLevel: 5,
            encryption: 'aes-256',
          },
          null,
          2
        )
      ),
      now - 3600000 * 7
    ),
    makeFileNode(
      DEFAULT_FOLDER,
      'checksum_report.csv',
      enc.encode(
        `File,Size,Algorithm,Status\nRJSP_Release_v${shortVer}.zip,2450,SHA-256,Verified\nClient_Backup_AES256.zip,890,AES-256,Locked\nBuild_Logs_Archive.tar.gz,512,CRC32,Verified\n`
      ),
      now - 3600000 * 9
    )
  );

  // Files inside "Project Source"
  const srcFolder = 'C:\\Users\\RJSP\\Documents\\Project Source';
  nodes.push(
    makeFileNode(
      srcFolder,
      'changelog.md',
      enc.encode(
        `# Changelog\n\n## ${APP_VERSION}\n- Standalone compact operation window for context menu extract/compress/test without launching the full program window\n- Background-friendly CPU priority and multi-core thread tuning (prevents computer slowdowns)\n- Optimized batched directory browsing and real-time streaming progress\n- Complete self-contained Windows Build Kit v${APP_VERSION} with automated installer scripts\n\n## 1.3.0\n- Universal multi-format archive manager with shared Web UI & Windows desktop consistency\n- Bundled x64 compression engines (7-Zip 26.07, zstd 1.6.0, LZ4 1.12.0, XZ 5.8.5, Brotli 1.2.1)\n- AES-256 encryption, CRC32/CRC64/SHA-256 verification\n`
      ),
      now - 3600000 * 5
    ),
    makeFileNode(
      srcFolder,
      'desktop-build.ps1',
      enc.encode(`Write-Host "Packaging ${APP_NAME} v${APP_VERSION}..."\nnpm run build:kit\ncd desktop\nnpm run dist:all\n`),
      now - 3600000 * 6
    )
  );

  // Sample archive inside Downloads for comparing or testing
  const dlArchive = await createArchive(
    [
      {
        path: 'README.md',
        data: enc.encode(`# RJSP Archive Manager v1.3.0\n\nPrevious stable release bundle.\n`),
        modified: now - 86400000 * 14,
      },
      {
        path: 'config/app-manifest.json',
        data: enc.encode(
          JSON.stringify(
            {
              appId: 'com.rjsp.archivemanager',
              productName: 'RJSP Archive Manager',
              version: '1.3.0',
            },
            null,
            2
          )
        ),
        modified: now - 86400000 * 14,
      },
    ],
    {
      name: 'RJSP_Release_v1.3.0.zip',
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      comment: 'Previous v1.3.0 release archive (useful for Compare Archives tool).',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  nodes.push(
    makeFileNode('C:\\Users\\RJSP\\Downloads', dlArchive.filename, dlArchive.data, now - 86400000 * 14, {
      isArchive: true,
      archiveFormat: 'zip',
      comment: 'Previous v1.3.0 release archive.',
    })
  );

  // Valid ZIP copy placed in Release Builds so compare/test works across folders
  const sampleRarHeader = new Uint8Array([
    0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
  nodes.push(
    makeFileNode('C:\\Users\\RJSP\\Documents\\Release Builds', 'Legacy_Backup_Header.rar', sampleRarHeader, now - 86400000 * 10, {
      isArchive: true,
      archiveFormat: 'rar5',
      comment: 'RAR5 magic signature sample (extraction uses bundled UnRAR.dll on Windows).',
    })
  );

  return nodes;
}
