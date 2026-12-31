export type ArchiveEngineMode = 'native-rw' | 'native-ro' | 'desktop-codec' | 'inspect-only';

export type WritableFormat = 'zip' | 'tar' | 'tgz' | 'gz';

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
  format: WritableFormat;
  compressionLevel: 0 | 1 | 3 | 5 | 7 | 9;
  method: 'Deflate' | 'Store' | 'Gzip' | 'Tar';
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
  };
  recentPaths: string[];
}

export type SortColumn = 'name' | 'size' | 'packedSize' | 'type' | 'modified' | 'crc32';
export type SortDirection = 'asc' | 'desc';

export interface ActiveLocation {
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

export type DesktopBridge = {
  isDesktop: boolean;
  platform: string;
  version: string;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  selectFolder: () => Promise<string | null>;
  selectFiles: () => Promise<string[]>;
  getSystemInfo: () => Promise<{ hostname: string; platform: string; arch: string; appPath: string }>;
};

declare global {
  interface Window {
    rjspDesktop?: DesktopBridge;
  }
}
