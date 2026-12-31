import type { DetectedFormat, FormatSpec } from '../types/archive';

export const FORMAT_REGISTRY: FormatSpec[] = [
  // Primary formats
  {
    id: 'zip',
    label: 'ZIP Archive',
    extensions: ['.zip'],
    category: 'primary',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Standard Deflate/Store ZIP with AES-256 & ZipCrypto encryption.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full read/write in Web Preview & Windows.',
  },
  {
    id: 'zipx',
    label: 'ZIPX Extended Archive',
    extensions: ['.zipx'],
    category: 'primary',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Extended ZIP container (Deflate/Store supported directly; LZMA/PPMd via desktop codec).',
    codecNote: 'Deflate & Store handled natively. Exotic methods fall back to bundled 7z.exe on Windows.',
  },
  {
    id: 'rar',
    label: 'RAR4 Archive',
    extensions: ['.rar'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Classic RAR 1.5–4.x archive format (read & extract only).',
    codecNote: 'Signature detected in Web Preview. Full extraction via bundled UnRAR.dll / 7z.exe in Windows build kit. RAR creation is not advertised without a commercial RAR SDK.',
  },
  {
    id: 'rar5',
    label: 'RAR5 Archive',
    extensions: ['.rar'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Modern RAR 5.0 format with BLAKE2sp & AES-256 header encryption (read & extract only).',
    codecNote: 'RAR5 magic header & encrypted-header flag inspected in preview. Extraction runs via bundled UnRAR.dll on Windows.',
  },
  {
    id: '7z',
    label: '7-Zip Archive',
    extensions: ['.7z'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: true,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'High-ratio LZMA/LZMA2 solid archive with AES-256 encryption.',
    codecNote: 'Header signature inspected directly. Read/write executes via bundled 7z.exe codec in the Windows Desktop Build Kit.',
  },
  {
    id: 'tar',
    label: 'TAR Tape Archive',
    extensions: ['.tar'],
    category: 'primary',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'POSIX ustar / GNU long-name uncompressed archive container.',
    codecNote: 'Built-in shared pure TypeScript TAR codec. Full read/write in Web Preview & Windows.',
  },
  {
    id: 'gz',
    label: 'GZIP Compressed File',
    extensions: ['.gz', '.gzip'],
    category: 'primary',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'GNU Zip single-stream Deflate compression.',
    codecNote: 'Built-in shared engine (fflate). Full read/write in Web Preview & Windows.',
  },
  {
    id: 'tgz',
    label: 'TAR.GZ Archive',
    extensions: ['.tgz', '.tar.gz'],
    category: 'compound',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'GZIP-compressed TAR archive preserving paths & timestamps.',
    codecNote: 'Built-in shared engine (tarCodec + fflate). Full read/write in Web Preview & Windows.',
  },
  {
    id: 'bz2',
    label: 'BZIP2 Archive',
    extensions: ['.bz2', '.bzip2'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'Burrows-Wheeler block-sorting compressor.',
    codecNote: 'Magic header detected in Web Preview. Full codec bundled in Windows Desktop Build Kit.',
  },
  {
    id: 'xz',
    label: 'XZ (LZMA2) Archive',
    extensions: ['.xz'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'High-efficiency LZMA2 stream format with CRC64 checks.',
    codecNote: 'Magic header detected in Web Preview. Full codec bundled in Windows Desktop Build Kit.',
  },
  {
    id: 'z',
    label: 'UNIX Compress (.Z)',
    extensions: ['.z'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Legacy LZW compressed stream.',
    codecNote: 'Header inspected directly. Extraction routed through 7z.exe on Windows.',
  },
  {
    id: 'lz',
    label: 'LZIP Archive',
    extensions: ['.lz'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Integrity-focused LZMA stream format.',
    codecNote: 'Header inspected directly. Extraction routed through desktop codec.',
  },
  {
    id: 'lzh',
    label: 'LZH / LHA Archive',
    extensions: ['.lzh', '.lha'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Classic Japanese/Windows Lempel-Ziv-Huffman archive.',
    codecNote: 'Header inspected directly. Extraction via desktop codec.',
  },
  {
    id: 'cab',
    label: 'Microsoft Cabinet',
    extensions: ['.cab'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'Windows installer and driver package container.',
    codecNote: 'MSCF signature detected. Extraction via Windows expand.exe / 7z.exe in desktop build.',
  },
  {
    id: 'iso',
    label: 'ISO 9660 Disc Image',
    extensions: ['.iso'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Optical disc image (read-only browsing & extraction).',
    codecNote: 'CD001 descriptor detected. Full ISO browsing via 7z.exe on Windows.',
  },
  {
    id: 'wim',
    label: 'Windows Imaging (WIM)',
    extensions: ['.wim'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'Microsoft Windows image archive.',
    codecNote: 'MSWIM signature inspected. Extraction via bundled 7z.exe / DISM on Windows.',
  },
  {
    id: 'arj',
    label: 'ARJ Archive',
    extensions: ['.arj'],
    category: 'primary',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Legacy DOS/Windows ARJ multi-volume archive.',
    codecNote: 'ARJ header inspected. Read-only extraction via desktop codec.',
  },
  {
    id: 'ace',
    label: 'ACE Archive',
    extensions: ['.ace'],
    category: 'primary',
    engineMode: 'inspect-only',
    canRead: false,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: true,
    supportsMultiVolume: true,
    description: 'Legacy ACE format (inspection only; proprietary unacev2 avoided for security).',
    codecNote: 'Deliberately excludes vulnerable unacev2.dll. Detects header safely without unsafe code execution.',
  },
  {
    id: 'udf',
    label: 'UDF Disc Image',
    extensions: ['.udf'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Universal Disk Format image (read-only).',
    codecNote: 'Browsing routed through desktop 7z.exe codec.',
  },
  // Compound & additional codecs
  {
    id: 'tbz2',
    label: 'TAR.BZ2 Archive',
    extensions: ['.tbz', '.tbz2', '.tar.bz2'],
    category: 'compound',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'BZIP2-compressed TAR archive.',
    codecNote: 'Detected in Web Preview. Full codec in Windows Desktop Build Kit.',
  },
  {
    id: 'txz',
    label: 'TAR.XZ Archive',
    extensions: ['.txz', '.tar.xz'],
    category: 'compound',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'XZ-compressed TAR archive.',
    codecNote: 'Detected in Web Preview. Full codec in Windows Desktop Build Kit.',
  },
  {
    id: 'tlz',
    label: 'TAR.LZ Archive',
    extensions: ['.tlz', '.tar.lz'],
    category: 'compound',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'LZIP-compressed TAR archive.',
    codecNote: 'Detected in Web Preview. Full codec in Windows Desktop Build Kit.',
  },
  {
    id: 'zst',
    label: 'Zstandard Archive',
    extensions: ['.zst', '.tzst', '.tar.zst'],
    category: 'codec',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: true,
    description: 'Ultra-fast Zstandard (zstd) compression.',
    codecNote: 'Zstd magic frame (28 B5 2F FD) detected. Full read/write via desktop zstd/7z-zs codec.',
  },
  {
    id: 'lz4',
    label: 'LZ4 Stream',
    extensions: ['.lz4'],
    category: 'codec',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'High-speed LZ4 compression frame.',
    codecNote: 'Frame magic (04 22 4D 18) detected. Extraction via desktop codec.',
  },
  {
    id: 'lzma',
    label: 'LZMA / LZMA2 Stream',
    extensions: ['.lzma', '.lzma2'],
    category: 'codec',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Raw LZMA / LZMA2 compressed stream.',
    codecNote: 'Extraction via bundled 7z.exe on Windows.',
  },
  {
    id: 'br',
    label: 'Brotli Stream',
    extensions: ['.br'],
    category: 'codec',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Google Brotli high-density web compression.',
    codecNote: 'Handled via desktop Node zlib / brotli codec in Windows build kit.',
  },
  {
    id: 'cpio',
    label: 'CPIO Archive',
    extensions: ['.cpio'],
    category: 'compound',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Unix copy-in/copy-out archive container.',
    codecNote: 'Header inspected. Extraction via 7z.exe on Windows.',
  },
  {
    id: 'rpm',
    label: 'RPM Package',
    extensions: ['.rpm'],
    category: 'package',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Red Hat Package Manager installer (read-only).',
    codecNote: 'RPM lead signature (ED AB EE DB) detected. Extraction via 7z.exe on Windows.',
  },
  {
    id: 'deb',
    label: 'DEB Package',
    extensions: ['.deb'],
    category: 'package',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Debian/Ubuntu software package (read-only).',
    codecNote: 'Unix ar signature detected. Extraction via 7z.exe on Windows.',
  },
  {
    id: 'xar',
    label: 'XAR Archive',
    extensions: ['.xar'],
    category: 'package',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'eXtensible ARchive container (macOS pkg base).',
    codecNote: 'xar! signature detected. Extraction via 7z.exe on Windows.',
  },
  {
    id: 'dmg',
    label: 'Apple Disk Image',
    extensions: ['.dmg'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'macOS UDIF disk image (read-only).',
    codecNote: 'Browsing via bundled 7z.exe on Windows.',
  },
  {
    id: 'vhd',
    label: 'Virtual Hard Disk',
    extensions: ['.vhd', '.vhdx'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: false,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'Hyper-V virtual disk image (read-only).',
    codecNote: 'vhdxfile / conectix signature inspected. Read-only via 7z.exe on Windows.',
  },
  {
    id: 'qcow2',
    label: 'QEMU Disk Image',
    extensions: ['.qcow2', '.qcow'],
    category: 'disk-image',
    engineMode: 'desktop-codec',
    canRead: true,
    canWrite: false,
    supportsEncryption: true,
    supportsComments: false,
    supportsMultiVolume: false,
    description: 'QEMU Copy-On-Write v2/v3 disk image (read-only).',
    codecNote: 'QFI\\xFB magic header detected. Read-only via 7z.exe on Windows.',
  },
  // ZIP-based package formats (real native RW!)
  {
    id: 'apk',
    label: 'Android Package (APK)',
    extensions: ['.apk'],
    category: 'package',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: true,
    supportsMultiVolume: false,
    description: 'ZIP-based Android application package.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full browsing & extraction.',
  },
  {
    id: 'jar',
    label: 'Java Archive (JAR)',
    extensions: ['.jar'],
    category: 'package',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: true,
    supportsMultiVolume: false,
    description: 'ZIP-based Java bytecode package.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full read/write.',
  },
  {
    id: 'war',
    label: 'Web Application Archive (WAR)',
    extensions: ['.war'],
    category: 'package',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: true,
    supportsMultiVolume: false,
    description: 'ZIP-based Java EE web archive.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full read/write.',
  },
  {
    id: 'ear',
    label: 'Enterprise Archive (EAR)',
    extensions: ['.ear'],
    category: 'package',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: true,
    supportsMultiVolume: false,
    description: 'ZIP-based enterprise Java archive.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full read/write.',
  },
  {
    id: 'epub',
    label: 'EPUB eBook Package',
    extensions: ['.epub'],
    category: 'package',
    engineMode: 'native-rw',
    canRead: true,
    canWrite: true,
    supportsEncryption: false,
    supportsComments: true,
    supportsMultiVolume: false,
    description: 'ZIP-based digital book package.',
    codecNote: 'Built-in shared engine (@zip.js/zip.js). Full read/write.',
  },
];

const BY_ID = new Map(FORMAT_REGISTRY.map((f) => [f.id, f]));

export function getFormatById(id: string): FormatSpec {
  return BY_ID.get(id) ?? BY_ID.get('zip')!;
}

export function getFormatByFilename(filename: string): FormatSpec | null {
  const lower = filename.toLowerCase();
  // Match longest extensions first (e.g. .tar.gz before .gz)
  const candidates: Array<{ ext: string; spec: FormatSpec }> = [];
  for (const spec of FORMAT_REGISTRY) {
    for (const ext of spec.extensions) {
      candidates.push({ ext, spec });
    }
  }
  candidates.sort((a, b) => b.ext.length - a.ext.length);
  for (const { ext, spec } of candidates) {
    if (lower.endsWith(ext)) {
      return spec;
    }
  }
  return null;
}

export function isArchiveFilename(filename: string): boolean {
  return getFormatByFilename(filename) !== null;
}

function matchBytes(data: Uint8Array, offset: number, sig: number[]): boolean {
  if (data.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (data[offset + i] !== sig[i]) return false;
  }
  return true;
}

/**
 * Inspects magic-byte signatures to accurately identify archive formats,
 * preventing false claims and surfacing encrypted/unsupported headers.
 */
export function detectArchiveFormat(filename: string, data?: Uint8Array): DetectedFormat {
  const byExt = getFormatByFilename(filename);

  if (data && data.length >= 4) {
    // ZIP family (PK\x03\x04, empty PK\x05\x06, spanned PK\x07\x08)
    if (
      matchBytes(data, 0, [0x50, 0x4b, 0x03, 0x04]) ||
      matchBytes(data, 0, [0x50, 0x4b, 0x05, 0x06]) ||
      matchBytes(data, 0, [0x50, 0x4b, 0x07, 0x08])
    ) {
      const pkgSpec =
        byExt && ['zip', 'zipx', 'apk', 'jar', 'war', 'ear', 'epub'].includes(byExt.id)
          ? byExt
          : getFormatById('zip');
      return {
        spec: pkgSpec,
        signatureMatch: true,
        detectedDetail: 'PKZip header verified (50 4B 03 04)',
      };
    }

    // RAR5 (52 61 72 21 1A 07 01 00)
    if (matchBytes(data, 0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00])) {
      return {
        spec: getFormatById('rar5'),
        signatureMatch: true,
        detectedDetail: 'RAR 5.x signature verified (52 61 72 21 1A 07 01 00)',
      };
    }

    // RAR4 (52 61 72 21 1A 07 00)
    if (matchBytes(data, 0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00])) {
      return {
        spec: getFormatById('rar'),
        signatureMatch: true,
        detectedDetail: 'RAR 1.5–4.x signature verified (52 61 72 21 1A 07 00)',
      };
    }

    // 7-Zip (37 7A BC AF 27 1C)
    if (matchBytes(data, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
      return {
        spec: getFormatById('7z'),
        signatureMatch: true,
        detectedDetail: '7-Zip signature verified (37 7A BC AF 27 1C)',
      };
    }

    // GZIP (1F 8B)
    if (matchBytes(data, 0, [0x1f, 0x8b])) {
      const spec = byExt?.id === 'tgz' ? byExt : getFormatById('gz');
      return {
        spec,
        signatureMatch: true,
        detectedDetail: 'GZIP RFC 1952 header verified (1F 8B)',
      };
    }

    // BZIP2 (42 5A 68)
    if (matchBytes(data, 0, [0x42, 0x5a, 0x68])) {
      const spec = byExt?.id === 'tbz2' ? byExt : getFormatById('bz2');
      return {
        spec,
        signatureMatch: true,
        detectedDetail: 'BZIP2 header verified (BZh)',
      };
    }

    // XZ (FD 37 7A 58 5A 00)
    if (matchBytes(data, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) {
      const spec = byExt?.id === 'txz' ? byExt : getFormatById('xz');
      return {
        spec,
        signatureMatch: true,
        detectedDetail: 'XZ LZMA2 signature verified (FD 37 7A 58 5A 00)',
      };
    }

    // Zstandard (28 B5 2F FD)
    if (matchBytes(data, 0, [0x28, 0xb5, 0x2f, 0xfd])) {
      return {
        spec: getFormatById('zst'),
        signatureMatch: true,
        detectedDetail: 'Zstandard frame signature verified (28 B5 2F FD)',
      };
    }

    // LZ4 (04 22 4D 18)
    if (matchBytes(data, 0, [0x04, 0x22, 0x4d, 0x18])) {
      return {
        spec: getFormatById('lz4'),
        signatureMatch: true,
        detectedDetail: 'LZ4 frame header verified (04 22 4D 18)',
      };
    }

    // LZIP (4C 5A 49 50)
    if (matchBytes(data, 0, [0x4c, 0x5a, 0x49, 0x50])) {
      return {
        spec: getFormatById('lz'),
        signatureMatch: true,
        detectedDetail: 'LZIP magic verified (LZIP)',
      };
    }

    // Microsoft CAB (MSCF)
    if (matchBytes(data, 0, [0x4d, 0x53, 0x43, 0x46])) {
      return {
        spec: getFormatById('cab'),
        signatureMatch: true,
        detectedDetail: 'Microsoft Cabinet header verified (MSCF)',
      };
    }

    // WIM (MSWIM\0\0\0)
    if (matchBytes(data, 0, [0x4d, 0x53, 0x57, 0x49, 0x4d, 0x00, 0x00, 0x00])) {
      return {
        spec: getFormatById('wim'),
        signatureMatch: true,
        detectedDetail: 'Microsoft WIM signature verified',
      };
    }

    // ACE (**ACE**)
    if (data.length >= 14 && matchBytes(data, 7, [0x2a, 0x2a, 0x41, 0x43, 0x45, 0x2a, 0x2a])) {
      return {
        spec: getFormatById('ace'),
        signatureMatch: true,
        detectedDetail: 'ACE archive marker verified (**ACE**)',
      };
    }

    // ARJ (60 EA)
    if (matchBytes(data, 0, [0x60, 0xea])) {
      return {
        spec: getFormatById('arj'),
        signatureMatch: true,
        detectedDetail: 'ARJ header magic verified (60 EA)',
      };
    }

    // RPM (ED AB EE DB)
    if (matchBytes(data, 0, [0xed, 0xab, 0xee, 0xdb])) {
      return {
        spec: getFormatById('rpm'),
        signatureMatch: true,
        detectedDetail: 'RPM package lead verified',
      };
    }

    // DEB / ar (!<arch>\n)
    if (matchBytes(data, 0, [0x21, 0x3c, 0x61, 0x72, 0x63, 0x68, 0x3e, 0x0a])) {
      return {
        spec: getFormatById('deb'),
        signatureMatch: true,
        detectedDetail: 'Debian/Unix ar archive verified (!<arch>)',
      };
    }

    // XAR (xar!)
    if (matchBytes(data, 0, [0x78, 0x61, 0x72, 0x21])) {
      return {
        spec: getFormatById('xar'),
        signatureMatch: true,
        detectedDetail: 'XAR header verified (xar!)',
      };
    }

    // QCOW2 (QFI\xFB)
    if (matchBytes(data, 0, [0x51, 0x46, 0x49, 0xfb])) {
      return {
        spec: getFormatById('qcow2'),
        signatureMatch: true,
        detectedDetail: 'QCOW2 image header verified (QFI)',
      };
    }

    // VHDX (vhdxfile)
    if (matchBytes(data, 0, [0x76, 0x68, 0x64, 0x78, 0x66, 0x69, 0x6c, 0x65])) {
      return {
        spec: getFormatById('vhd'),
        signatureMatch: true,
        detectedDetail: 'Hyper-V VHDX signature verified',
      };
    }

    // TAR POSIX ustar at offset 257
    if (data.length >= 263 && matchBytes(data, 257, [0x75, 0x73, 0x74, 0x61, 0x72])) {
      return {
        spec: getFormatById('tar'),
        signatureMatch: true,
        detectedDetail: 'POSIX ustar TAR header verified at offset 257',
      };
    }

    // ISO 9660 CD001 at offset 32769
    if (data.length >= 32775 && matchBytes(data, 32769, [0x43, 0x44, 0x30, 0x30, 0x31])) {
      return {
        spec: getFormatById('iso'),
        signatureMatch: true,
        detectedDetail: 'ISO 9660 Primary Volume Descriptor verified',
      };
    }

    // UNIX compress .Z (1F 9D)
    if (matchBytes(data, 0, [0x1f, 0x9d])) {
      return {
        spec: getFormatById('z'),
        signatureMatch: true,
        detectedDetail: 'UNIX LZW compress signature verified (1F 9D)',
      };
    }
  }

  if (byExt) {
    return {
      spec: byExt,
      signatureMatch: false,
      detectedDetail: `Identified by extension (${byExt.extensions.join(', ')})`,
    };
  }

  return {
    spec: getFormatById('zip'),
    signatureMatch: false,
    detectedDetail: 'Unknown archive header — inspect manually',
  };
}
