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

export function FileTypeIcon({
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

  if (isArchive || /\.(zip|zipx|rar|7z|tar|gz|tgz|bz2|tbz2|xz|txz|zst|lz4|arj|lzh|cab|part\d+)$/i.test(lower)) {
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

  if (/\.(iso|wim|vhd|vhdx|qcow2|dmg|udf)$/i.test(lower)) {
    return <HardDrive size={size} className="text-[#7da6d8] shrink-0" />;
  }

  if (/\.(apk|jar|war|ear|epub|rpm|deb|xar)$/i.test(lower)) {
    return <Package size={size} className="text-[#6cb88f] shrink-0" />;
  }

  if (/\.(png|jpg|jpeg|gif|svg|webp|bmp|ico)$/i.test(lower)) {
    return <FileImage size={size} className="text-[#75b6d9] shrink-0" />;
  }

  if (/\.(csv|xlsx|xls)$/i.test(lower)) {
    return <FileSpreadsheet size={size} className="text-[#5db386] shrink-0" />;
  }

  if (/\.(bat|ps1|sh|cmd|exe|dll|reg|nsh)$/i.test(lower)) {
    return <Terminal size={size} className="text-[#c9956b] shrink-0" />;
  }

  if (/\.(ts|tsx|js|jsx|json|xml|yml|yaml|html|css|ini|cfg|toml|py|cs|cpp|c|h|sql)$/i.test(lower)) {
    return <FileCode2 size={size} className="text-[#8ab4e8] shrink-0" />;
  }

  if (/\.(txt|md|log|pdf|doc|docx|license)$/i.test(lower)) {
    return <FileText size={size} className="text-[#b8bec9] shrink-0" />;
  }

  return <File size={size} className="text-[#949aa8] shrink-0" />;
}
