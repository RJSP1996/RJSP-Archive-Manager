import {
  FolderPlus,
  FolderOutput,
  ShieldCheck,
  Eye,
  Trash2,
  Search,
  Wand2,
  Info,
  Wrench,
  MessageSquareText,
  Lock,
  FileCog,
} from 'lucide-react';
import { memo, type ReactNode } from 'react';

interface ToolbarAction {
  id: string;
  label: string;
  title: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  groupEnd?: boolean;
}

interface ToolbarProps {
  insideArchive: boolean;
  hasSelection: boolean;
  selectedArchive: boolean;
  canWriteCurrent: boolean;
  onAdd: () => void;
  onExtract: () => void;
  onTest: () => void;
  onView: () => void;
  onDelete: () => void;
  onFind: () => void;
  onWizard: () => void;
  onInfo: () => void;
  onRepair: () => void;
  onComment: () => void;
  onProtect: () => void;
  onSfx: () => void;
}

function ToolbarComponent({
  insideArchive,
  hasSelection,
  selectedArchive,
  canWriteCurrent,
  onAdd,
  onExtract,
  onTest,
  onView,
  onDelete,
  onFind,
  onWizard,
  onInfo,
  onRepair,
  onComment,
  onProtect,
  onSfx,
}: ToolbarProps) {
  const archiveContextAvailable = insideArchive || selectedArchive;

  const actions: ToolbarAction[] = [
    {
      id: 'add',
      label: 'Add',
      title: 'Add files to archive (Alt+A)',
      icon: <FolderPlus size={22} strokeWidth={1.65} className="text-[var(--accent)]" />,
      disabled: insideArchive && !canWriteCurrent,
      onClick: onAdd,
    },
    {
      id: 'extract',
      label: 'Extract To',
      title: 'Extract archive or selected files (Alt+E)',
      icon: <FolderOutput size={22} strokeWidth={1.65} className="text-[#6cb88f]" />,
      disabled: !archiveContextAvailable,
      onClick: onExtract,
    },
    {
      id: 'test',
      label: 'Test',
      title: 'Test archive integrity with CRC32 & SHA-256 (Alt+T)',
      icon: <ShieldCheck size={22} strokeWidth={1.65} className="text-[#7da6d8]" />,
      disabled: !archiveContextAvailable,
      onClick: onTest,
    },
    {
      id: 'view',
      label: 'View',
      title: 'View selected file (Alt+V)',
      icon: <Eye size={22} strokeWidth={1.65} className="text-[#cfd4df]" />,
      disabled: !hasSelection,
      onClick: onView,
    },
    {
      id: 'delete',
      label: 'Delete',
      title: 'Delete selected items (Del)',
      icon: <Trash2 size={22} strokeWidth={1.65} className="text-[#d67676]" />,
      disabled: !hasSelection || (insideArchive && !canWriteCurrent),
      onClick: onDelete,
      groupEnd: true,
    },
    {
      id: 'find',
      label: 'Find',
      title: 'Search files and inside archives (F3)',
      icon: <Search size={22} strokeWidth={1.65} className="text-[#9ec0e6]" />,
      onClick: onFind,
    },
    {
      id: 'wizard',
      label: 'Wizard',
      title: 'Step-by-step archive wizard',
      icon: <Wand2 size={22} strokeWidth={1.65} className="text-[#b8a1e3]" />,
      onClick: onWizard,
    },
    {
      id: 'info',
      label: 'Info',
      title: 'Show archive details and checksums (Alt+I)',
      icon: <Info size={22} strokeWidth={1.65} className="text-[#7cc4d9]" />,
      onClick: onInfo,
      groupEnd: true,
    },
    {
      id: 'repair',
      label: 'Repair',
      title: 'Repair damaged archive (Alt+R)',
      icon: <Wrench size={22} strokeWidth={1.65} className="text-[#d4a46a]" />,
      disabled: !archiveContextAvailable,
      onClick: onRepair,
    },
    {
      id: 'comment',
      label: 'Comment',
      title: 'View or edit archive comment (Alt+M)',
      icon: <MessageSquareText size={22} strokeWidth={1.65} className="text-[#d0d5df]" />,
      disabled: !archiveContextAvailable,
      onClick: onComment,
    },
    {
      id: 'protect',
      label: 'Protect',
      title: 'Encrypt or change AES-256 archive password',
      icon: <Lock size={22} strokeWidth={1.65} className="text-[#e3b35c]" />,
      disabled: !archiveContextAvailable,
      onClick: onProtect,
    },
    {
      id: 'sfx',
      label: 'SFX',
      title: 'Create self-extracting archive package',
      icon: <FileCog size={22} strokeWidth={1.65} className="text-[#87c7a4]" />,
      disabled: !archiveContextAvailable,
      onClick: onSfx,
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Archive commands"
      className="flex items-center gap-0.5 px-2 py-1.5 bg-[#25262b] border-b border-[var(--border-subtle)] overflow-x-auto select-none shrink-0"
    >
      {actions.map((action) => (
        <div key={action.id} className="flex items-center shrink-0">
          <button
            type="button"
            disabled={action.disabled}
            onClick={action.onClick}
            title={action.title}
            className="toolbar-btn flex flex-col items-center justify-center min-w-[clamp(56px,4.8vw,78px)] h-[clamp(52px,4.2vw,66px)] px-1.5 sm:px-2 rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <span className="toolbar-icon-wrap flex items-center justify-center w-7 h-7 mb-1">
              {action.icon}
            </span>
            <span className="text-[11px] font-medium leading-none tracking-[0.01em] whitespace-nowrap">
              {action.label}
            </span>
          </button>
          {action.groupEnd && (
            <div aria-hidden="true" className="w-px h-10 mx-1.5 bg-[var(--border-subtle)]" />
          )}
        </div>
      ))}
    </div>
  );
}

export const Toolbar = memo(ToolbarComponent);
