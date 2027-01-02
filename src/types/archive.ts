export type ArchiveEngineMode = 'native-rw' | 'native-ro' | 'desktop-codec' | 'inspect-only';

export type WritableFormat = 'zip' | 'tar' | 'tgz' | 'gz';

export type DesktopCodecFormat = '7z' | 'zst' | 'tzst' | 'xz' | 'txz' | 'bz2' | 'lz4' | 'br';

export type AnyTargetFormat = WritableFormat | DesktopCodecFormat;

export interface FormatSpec {
  id: string;
  label: string;
  extensions: string[];
  category: 'primary' | 'compound' | 'codec' | 'package' | 'disk-image';
  engineMode: ArchiveEngineMode;
  canRead: boolean;
  canWrite: boolean;
  supportsEncryption: boolean;
  supportsComments: boolean;
  supportsMultiVolume: boolean;
  description: string;
  codecNote: string;
}

export interface DetectedFormat {
  spec: FormatSpec;
  signatureMatch: boolean;
  detectedDetail: string;
  encryptedHeader?: boolean;
}

export interface ArchiveEntry {
  id: string;
  path: string; // normalized forward-slash path inside archive (no leading slash)
  name: string;
  isDirectory: boolean;
  size: number; // uncompressed bytes
  packedSize: number; // compressed bytes
  type: string;
  modified: number; // epoch ms
  crc32: string; // 8-char uppercase hex
  crc64?: string;
  sha256?: string;
  encrypted: boolean;
  method?: string;
  comment?: string;
  data?: Uint8Array;
}

export interface VfsNode {
  id: string;
  name: string;
  path: string; // virtual Windows path like "C:\\Users\\RJSP\\Documents\\File.zip"
  parentPath: string;
  isDirectory: boolean;
  size: number;
  packedSize: number;
  type: string;
  modified: number;
  crc32: string;
  isArchive: boolean;
  archiveFormat?: string;
  encrypted?: boolean;
  comment?: string;
  data?: Uint8Array;
  isVolumePart?: boolean;
  volumeGroup?: string;
  volumeIndex?: number;
  volumeTotal?: number;
}

export interface ArchiveInspectResult {
  format: DetectedFormat;
  entries: ArchiveEntry[];
  comment: string;
  encrypted: boolean;
  filenamesHidden: boolean;
  totalSize: number;
  totalPackedSize: number;
  solid: boolean;
  methodSummary: string;
  repairedWarnings?: string[];
}

export interface CreateArchiveOptions {
  name: string;
  format: AnyTargetFormat;
  compressionLevel: 0 | 1 | 3 | 5 | 7 | 9;
  method: 'Deflate' | 'Store' | 'Gzip' | 'Tar' | 'LZMA2' | 'Zstandard';
  password?: string;
  encryptionType?: 'aes-256' | 'zipcrypto';
  comment?: string;
  solid?: boolean;
  dictionarySize?: string;
  splitSizeBytes?: number; // 0 or undefined = single file
  preservePaths: boolean;
  preserveTimestamps: boolean;
  deleteAfterArchiving?: boolean;
}

export type OverwritePolicy = 'ask' | 'overwrite' | 'skip' | 'rename';

export interface ExtractOptions {
  destinationPath: string;
  preserveFolders: boolean;
  overwrite: OverwritePolicy;
  selectedOnly: boolean;
  downloadToDisk: boolean;
  password?: string;
}

export interface ProgressSnapshot {
  operation: string;
  currentFile: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  percent: number;
  speedBytesPerSec: number;
  elapsedMs: number;
  etaMs: number;
  paused: boolean;
  statusText: string;
}

export interface TestFileResult {
  path: string;
  status: 'ok' | 'warning' | 'corrupt' | 'encrypted';
  expectedCrc32: string;
  actualCrc32: string;
  sha256: string;
  message: string;
  size: number;
}

export interface TestArchiveResult {
  archiveName: string;
  formatLabel: string;
  testedCount: number;
  okCount: number;
  errorCount: number;
  durationMs: number;
  files: TestFileResult[];
  summary: string;
}

export interface FavoriteItem {
  id: string;
  label: string;
  path: string;
  kind: 'folder' | 'archive';
  source?: 'sample' | 'native';
}

export type AccentPreset = 'amber' | 'steel' | 'emerald' | 'crimson' | 'violet';

export interface AppPreferences {
  accent: AccentPreset;
  showFolderTree: boolean;
  showGridLines: boolean;
  showHiddenExtensions: boolean;
  defaultCompressionLevel: 0 | 1 | 3 | 5 | 7 | 9;
  defaultFormat: WritableFormat;
  defaultOverwrite: OverwritePolicy;
  rememberWindowState: boolean;
  fileAssociations: Record<string, boolean>;
  contextMenuItems: {
    extractHere: boolean;
    extractToFolder: boolean;
    addToArchive: boolean;
    openWithManager: boolean;
    sendToMenu: boolean;
    win11ClassicMenu?: boolean;
  };
  recentPaths: string[];
}

export type SortColumn = 'name' | 'size' | 'packedSize' | 'type' | 'modified' | 'crc32';
export type SortDirection = 'asc' | 'desc';

export interface ActiveLocation {
  source?: 'sample' | 'native';
  folderPath: string;
  archivePath?: string;
  archiveSubPath: string; // "" for root inside archive, "src/components" for subfolder
}

export interface SearchFilter {
  query: string;
  extension: string;
  minSizeBytes: number | null;
  maxSizeBytes: number | null;
  modifiedAfter: string;
  searchInsideArchives: boolean;
  includeNestedFolders: boolean;
}

export interface SearchResultItem {
  id: string;
  name: string;
  locationLabel: string;
  folderPath: string;
  archivePath?: string;
  entryPath?: string;
  isDirectory: boolean;
  size: number;
  packedSize: number;
  type: string;
  modified: number;
  crc32: string;
}

export interface CompareDiffItem {
  path: string;
  status: 'same' | 'modified' | 'only-left' | 'only-right';
  leftSize?: number;
  rightSize?: number;
  leftCrc?: string;
  rightCrc?: string;
}

export interface CodecStatus {
  codecsDir: string;
  sevenZip: boolean;
  zstd: boolean;
  lz4: boolean;
  xz: boolean;
  brotli: boolean;
}

export interface NativeDriveInfo {
  name: string;
  path: string;
  label: string;
  driveType: string;
  totalBytes: number;
  freeBytes: number;
}

export interface NativeQuickFolder {
  id: string;
  label: string;
  path: string;
}

export interface NativeFsItem {
  id: string;
  name: string;
  path: string;
  parentPath: string;
  isDirectory: boolean;
  size: number;
  packedSize: number;
  type: string;
  modified: number;
  crc32: string;
  isArchive: boolean;
}

export interface NativeInspectPayload {
  formatId: string;
  formatLabel: string;
  entries: ArchiveEntry[];
  comment: string;
  encrypted: boolean;
  filenamesHidden: boolean;
  totalSize: number;
  totalPackedSize: number;
  solid: boolean;
  methodSummary: string;
}

export interface NativeBenchmarkResult {
  rawOutput: string;
  compressMips: number;
  decompressMips: number;
  compressSpeedMbps: number;
  decompressSpeedMbps: number;
  dictionary: string;
  cpuSummary: string;
}

export interface LaunchIntent {
  action:
    | 'open-archive'
    | 'open-folder'
    | 'extract-here'
    | 'extract-to'
    | 'extract-folder'
    | 'test'
    | 'add'
    | 'add-quick'
    | 'add-quick-7z';
  format?: 'zip' | '7z';
  targetPath: string;
  selectedFile?: string;
  targets: string[];
}

export interface NativeProgressPayload {
  stage: 'extract' | 'create';
  percent: number;
  currentFile: string;
}

export type DesktopBridge = {
  isDesktop: boolean;
  platform: string;
  version: string;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  getLaunchIntent?: () => Promise<LaunchIntent | null>;
  onLaunchIntent?: (cb: (intent: LaunchIntent) => void) => () => void;
  getOperationIntent?: () => Promise<LaunchIntent | null>;
  onOperationIntent?: (cb: (intent: LaunchIntent) => void) => () => void;
  resizeOperationWindow?: (opts: { width?: number; height?: number; awaitingAdd?: boolean }) => Promise<void>;
  closeOperationWindow?: () => void;
  onNativeProgress?: (cb: (payload: NativeProgressPayload) => void) => () => void;
  cancelNativeOp?: () => Promise<boolean>;
  selectFolder: () => Promise<string | null>;
  selectFiles: () => Promise<string[]>;
  getSystemInfo: () => Promise<{ hostname: string; platform: string; arch: string; appPath: string }>;
  getCodecStatus?: () => Promise<CodecStatus>;
  listDrives?: () => Promise<{ drives: NativeDriveInfo[]; quickFolders: NativeQuickFolder[] }>;
  readDir?: (dirPath: string) => Promise<NativeFsItem[]>;
  mkdir?: (dirPath: string) => Promise<string>;
  renamePath?: (oldPath: string, newName: string) => Promise<string>;
  deletePaths?: (paths: string[]) => Promise<void>;
  readFileBytes?: (filePath: string) => Promise<Uint8Array>;
  writeFileBytes?: (filePath: string, bytes: Uint8Array) => Promise<string>;
  inspectArchiveNative?: (
    archivePath: string,
    password?: string,
    opts?: { requirePassword?: boolean }
  ) => Promise<NativeInspectPayload>;
  extractArchiveNative?: (opts: {
    archivePath: string;
    destDir: string;
    preserveFolders?: boolean;
    overwrite?: OverwritePolicy;
    selectedPaths?: string[];
    password?: string;
  }) => Promise<{ destDir: string; engine: string }>;
  extractEntryBytesNative?: (
    archivePath: string,
    entryPath: string,
    password?: string
  ) => Promise<Uint8Array>;
  createArchiveNative?: (opts: {
    sourcePaths: string[];
    destArchivePath: string;
    format: AnyTargetFormat;
    compressionLevel?: number;
    password?: string;
    encryptionType?: 'aes-256' | 'zipcrypto';
    solid?: boolean;
    splitSizeBytes?: number;
  }) => Promise<{ destArchivePath: string; engine: string }>;
  splitArchiveNative?: (opts: {
    sourcePath: string;
    partBytes: number;
    destDir?: string;
  }) => Promise<{ partPaths: string[]; partCount: number; baseName: string }>;
  mergeVolumesNative?: (opts: {
    partPaths: string[];
    destDir?: string;
  }) => Promise<{ outputPath: string; filename: string; sizeBytes: number }>;
  protectArchiveNative?: (opts: {
    archivePath: string;
    existingPassword?: string;
    newPassword: string;
    encryptionType?: 'aes-256' | 'zipcrypto';
  }) => Promise<{ archivePath: string; encrypted: boolean; encryptionType: 'aes-256' | 'zipcrypto' }>;
  testArchiveNative?: (archivePath: string, password?: string) => Promise<TestArchiveResult>;
  convertArchiveNative?: (opts: {
    sourceArchivePath: string;
    targetFormat: AnyTargetFormat;
    compressionLevel?: number;
    password?: string;
    destDir?: string;
  }) => Promise<{ filename: string; destArchivePath: string; sizeBytes: number; engine: string }>;
  inspectBufferNative?: (
    filename: string,
    bytes: Uint8Array,
    password?: string,
    opts?: { requirePassword?: boolean }
  ) => Promise<NativeInspectPayload>;
  extractBufferNative?: (
    filename: string,
    bytes: Uint8Array,
    opts?: { selectedPaths?: string[]; password?: string }
  ) => Promise<Array<{ path: string; data: Uint8Array; isDirectory: boolean; modified: number }>>;
  convertBufferNative?: (opts: {
    sourceFilename: string;
    sourceBytes: Uint8Array;
    targetFormat: AnyTargetFormat;
    compressionLevel?: number;
    password?: string;
  }) => Promise<{ filename: string; data: Uint8Array; engine: string }>;
  runNativeBenchmark?: () => Promise<NativeBenchmarkResult>;
  syncWindowsContextMenu?: (prefs: AppPreferences['contextMenuItems']) => Promise<{
    supported: boolean;
    applied: boolean;
    fileVerbCount: number;
    folderVerbCount: number;
    win11ClassicMenu: boolean;
    message: string;
  }>;
  getWindowsContextMenuStatus?: () => Promise<{
    supported: boolean;
    registered: boolean;
    win11ClassicMenu: boolean;
  }>;
};

declare global {
  interface Window {
    rjspDesktop?: DesktopBridge;
  }
}
