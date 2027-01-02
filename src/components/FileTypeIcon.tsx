import { memo } from 'react';
import {
  Archive,
  CornerLeftUp,
  File,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Lock,
  Package,
  Terminal,
} from 'lucide-react';

const ARCHIVE_EXTS = new Set([
  'zip', 'zipx', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2',
  'xz', 'txz', 'zst', 'tzst', 'lz4', 'arj', 'lzh', 'cab', 'br',
]);
const DISC_EXTS = new Set(['iso', 'wim', 'vhd', 'vhdx', 'qcow2', 'dmg', 'udf']);
const PKG_EXTS = new Set(['apk', 'jar', 'war', 'ear', 'epub', 'rpm', 'deb', 'xar']);
const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico']);
const SHEET_EXTS = new Set(['csv', 'xlsx', 'xls']);
const EXEC_EXTS = new Set(['bat', 'ps1', 'sh', 'cmd', 'exe', 'dll', 'reg', 'nsh']);
const CODE_EXTS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'json', 'xml', 'yml', 'yaml', 'html', 'css',
  'ini', 'cfg', 'toml', 'py', 'cs', 'cpp', 'c', 'h', 'sql',
]);
const DOC_EXTS = new Set(['txt', 'md', 'log', 'pdf', 'doc', 'docx', 'license']);

interface FileTypeIconProps {
  name: string;
  isDirectory?: boolean;
  isOpen?: boolean;
  isArchive?: boolean;
  isEncrypted?: boolean;
  showLockBadge?: boolean;
  isParent?: boolean;
  size?: number;
}

function FileTypeIconComponent({
  name,
  isDirectory,
  isOpen,
  isArchive,
  isEncrypted,
  showLockBadge = false,
  isParent,
  size = 16,
}: FileTypeIconProps) {
  if (isParent) {
    return <CornerLeftUp size={size} className="text-[var(--text-secondary)] shrink-0" />;
  }

  if (isDirectory) {
    return isOpen ? (
      <FolderOpen size={size} className="text-[#e3b35c] shrink-0" />
    ) : (
      <Folder size={size} className="text-[#d6a34a] fill-[#d6a34a]/20 shrink-0" />
    );
  }

  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  const ext = dot >= 0 ? lower.slice(dot + 1) : '';

  if (isArchive || ARCHIVE_EXTS.has(ext) || /^part\d+$/.test(ext)) {
    return (
      <span className="relative inline-flex items-center justify-center shrink-0">
        <Archive size={size} className="text-[var(--accent)]" />
        {showLockBadge && isEncrypted && (
          <Lock
            size={Math.max(8, Math.round(size * 0.52))}
            className="absolute -bottom-0.5 -right-1 text-[#f3b664] bg-[var(--bg-window)] rounded-sm"
          />
        )}
      </span>
    );
  }

  if (DISC_EXTS.has(ext)) {
    return <HardDrive size={size} className="text-[#7da6d8] shrink-0" />;
  }

  if (PKG_EXTS.has(ext)) {
    return <Package size={size} className="text-[#6cb88f] shrink-0" />;
  }

  if (IMG_EXTS.has(ext)) {
    return <FileImage size={size} className="text-[#75b6d9] shrink-0" />;
  }

  if (SHEET_EXTS.has(ext)) {
    return <FileSpreadsheet size={size} className="text-[#5db386] shrink-0" />;
  }

  if (EXEC_EXTS.has(ext)) {
    return <Terminal size={size} className="text-[#c9956b] shrink-0" />;
  }

  if (CODE_EXTS.has(ext)) {
    return <FileCode2 size={size} className="text-[#8ab4e8] shrink-0" />;
  }

  if (DOC_EXTS.has(ext)) {
    return <FileText size={size} className="text-[#b8bec9] shrink-0" />;
  }

  return <File size={size} className="text-[#949aa8] shrink-0" />;
}

export const FileTypeIcon = memo(FileTypeIconComponent);
