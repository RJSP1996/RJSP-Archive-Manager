import type {
  ActiveLocation,
  ArchiveInspectResult,
  NativeFsItem,
} from '../types/archive';

export interface WorkspaceTab {
  id: string;
  source: 'sample' | 'native';
  history: ActiveLocation[];
  historyIdx: number;
  openArchiveInfo: ArchiveInspectResult | null;
  nativeDirItems: NativeFsItem[];
  selectedIds: string[];
  quickFilter: string;
}

export function createWorkspaceTab(
  id: string,
  initialLocation: ActiveLocation,
  overrides?: Partial<Omit<WorkspaceTab, 'id'>>
): WorkspaceTab {
  const src = initialLocation.source ?? overrides?.source ?? 'sample';
  const normalized: ActiveLocation = {
    ...initialLocation,
    source: src,
  };
  return {
    id,
    source: src,
    history: [normalized],
    historyIdx: 0,
    openArchiveInfo: null,
    nativeDirItems: [],
    selectedIds: [],
    quickFilter: '',
    ...overrides,
  };
}

export function getTabLocation(tab: WorkspaceTab): ActiveLocation {
  return tab.history[tab.historyIdx] ?? tab.history[0];
}

export function getTabLabel(tab: WorkspaceTab): string {
  const loc = getTabLocation(tab);
  if (loc.archivePath) {
    return loc.archivePath.split(/[\\/]/).filter(Boolean).pop() ?? loc.archivePath;
  }
  const clean = loc.folderPath.replace(/\\+$/, '');
  if (!clean || clean.length <= 2) {
    return loc.folderPath.endsWith('\\') ? loc.folderPath : `${loc.folderPath}\\`;
  }
  return clean.split(/[\\/]/).filter(Boolean).pop() ?? loc.folderPath;
}

export function cloneWorkspaceTab(tab: WorkspaceTab, newId: string): WorkspaceTab {
  const loc = getTabLocation(tab);
  return {
    id: newId,
    source: tab.source,
    history: [{ ...loc }],
    historyIdx: 0,
    openArchiveInfo: tab.openArchiveInfo,
    nativeDirItems: [...tab.nativeDirItems],
    selectedIds: [],
    quickFilter: '',
  };
}

export function closeTabFromList(
  tabs: WorkspaceTab[],
  activeTabId: string,
  closingId: string
): { tabs: WorkspaceTab[]; activeTabId: string } {
  if (tabs.length <= 1) {
    return { tabs, activeTabId };
  }
  const idx = tabs.findIndex((t) => t.id === closingId);
  if (idx < 0) {
    return { tabs, activeTabId };
  }
  const nextTabs = tabs.filter((t) => t.id !== closingId);
  if (activeTabId !== closingId) {
    return { tabs: nextTabs, activeTabId };
  }
  const fallbackIdx = Math.min(idx, nextTabs.length - 1);
  return {
    tabs: nextTabs,
    activeTabId: nextTabs[fallbackIdx].id,
  };
}

export function cycleTabId(tabs: WorkspaceTab[], activeTabId: string, delta = 1): string {
  if (tabs.length === 0) return activeTabId;
  const idx = tabs.findIndex((t) => t.id === activeTabId);
  const start = idx >= 0 ? idx : 0;
  const nextIdx = (start + delta + tabs.length) % tabs.length;
  return tabs[nextIdx].id;
}
