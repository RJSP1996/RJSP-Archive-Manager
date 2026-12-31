import { Archive, ArrowLeftRight, Columns2, Copy, Folder, HardDrive, Plus, X } from 'lucide-react';
import { getTabLabel, getTabLocation, type WorkspaceTab } from '../utils/workspaceTabs';

interface TabBarProps {
  tabs: WorkspaceTab[];
  activeTabId: string;
  dualPaneEnabled: boolean;
  activePane: 'left' | 'right';
  canCopyCrossPane: boolean;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onToggleDualPane: () => void;
  onSwapPanes: () => void;
  onCopyToOtherPane: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  dualPaneEnabled,
  activePane,
  canCopyCrossPane,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onToggleDualPane,
  onSwapPanes,
  onCopyToOtherPane,
}: TabBarProps) {
  return (
    <div
      className="flex items-center justify-between gap-2 h-8 px-2 bg-[#222429] border-b border-[var(--border-subtle)] select-none shrink-0"
      role="tablist"
      aria-label="Workspace tabs"
    >
      {/* Left: Tabs + New Tab */}
      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const loc = getTabLocation(tab);
          const label = getTabLabel(tab);
          const isRootDrive = !loc.archivePath && loc.folderPath.replace(/\\+$/, '').length <= 2;

          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onSelectTab(tab.id)}
              onMouseDown={(e) => {
                if (e.button === 1 && tabs.length > 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
              title={loc.archivePath ?? loc.folderPath}
              className={`group flex items-center gap-1.5 h-7 px-2.5 rounded-t-[5px] text-[11.5px] cursor-pointer transition-colors shrink-0 border-x border-t ${
                isActive
                  ? 'bg-[var(--bg-window)] text-white border-[var(--border-subtle)] border-t-2 border-t-[var(--accent)] font-medium'
                  : 'bg-[#282a30]/75 text-[var(--text-secondary)] border-transparent hover:bg-[#2d3037] hover:text-white'
              }`}
            >
              {loc.archivePath ? (
                <Archive size={12} className="text-[var(--accent)] shrink-0" />
              ) : isRootDrive ? (
                <HardDrive size={12} className="text-[#91a4be] shrink-0" />
              ) : (
                <Folder size={12} className="text-[var(--accent)]/85 shrink-0" />
              )}
              <span className="truncate max-w-[155px]">{label}</span>
              {tab.source === 'native' && (
                <span className="px-1 py-0.2 rounded bg-[#1b1c20] text-[9.5px] font-mono-tabular text-[var(--accent)] border border-[var(--border-subtle)]">
                  PC
                </span>
              )}
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  aria-label={`Close ${label}`}
                  title="Close tab (Ctrl+W)"
                  className="ml-0.5 p-0.5 rounded text-[var(--text-muted)] hover:bg-[#383b44] hover:text-white opacity-70 group-hover:opacity-100 transition-opacity"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewTab}
          aria-label="New tab"
          title="New tab (Ctrl+T)"
          className="desktop-btn flex items-center justify-center w-6 h-6 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white shrink-0"
        >
          <Plus size={13} />
        </button>
      </div>

      {/* Right: Dual-Pane & Cross-Pane actions */}
      <div className="flex items-center gap-1 shrink-0">
        {dualPaneEnabled && (
          <>
            <button
              type="button"
              onClick={onCopyToOtherPane}
              disabled={!canCopyCrossPane}
              title={
                activePane === 'left'
                  ? 'Copy selected item(s) to Right Pane'
                  : 'Copy selected item(s) to Left Pane'
              }
              className="desktop-btn flex items-center gap-1 h-6 px-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[11px] text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none"
            >
              <Copy size={11} className="text-[var(--accent)]" />
              <span className="hidden sm:inline">
                {activePane === 'left' ? 'Copy → Right' : '← Copy Left'}
              </span>
            </button>
            <button
              type="button"
              onClick={onSwapPanes}
              aria-label="Swap panes"
              title="Swap Left and Right panes"
              className="desktop-btn flex items-center justify-center w-6 h-6 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-white"
            >
              <ArrowLeftRight size={12} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onToggleDualPane}
          aria-pressed={dualPaneEnabled}
          title="Toggle Dual-Pane file manager (Ctrl+U)"
          className={`desktop-btn flex items-center gap-1.5 h-6 px-2 rounded border text-[11px] font-medium transition-colors ${
            dualPaneEnabled
              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60 text-white'
              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-white hover:border-[var(--border-strong)]'
          }`}
        >
          <Columns2 size={12} className={dualPaneEnabled ? 'text-[var(--accent)]' : ''} />
          <span className="hidden sm:inline">Dual Pane</span>
        </button>
      </div>
    </div>
  );
}
