import type { AccentPreset, AppPreferences, FavoriteItem } from '../types/archive';

export const ACCENT_PRESETS: Record<
  AccentPreset,
  { label: string; accent: string; hover: string; soft: string; text: string }
> = {
  amber: {
    label: 'Archive Amber',
    accent: '#d89b3c',
    hover: '#e5aa4e',
    soft: 'rgba(216, 155, 60, 0.16)',
    text: '#1b160c',
  },
  steel: {
    label: 'Steel Blue',
    accent: '#548fd6',
    hover: '#6ca1e0',
    soft: 'rgba(84, 143, 214, 0.18)',
    text: '#0e1724',
  },
  emerald: {
    label: 'Emerald',
    accent: '#3fa97b',
    hover: '#51bb8d',
    soft: 'rgba(63, 169, 123, 0.17)',
    text: '#0c1f16',
  },
  crimson: {
    label: 'Crimson',
    accent: '#cf5b5e',
    hover: '#db7073',
    soft: 'rgba(207, 91, 94, 0.18)',
    text: '#1f0d0e',
  },
  violet: {
    label: 'Slate Violet',
    accent: '#8d7bd6',
    hover: '#9f8ee0',
    soft: 'rgba(141, 123, 214, 0.18)',
    text: '#131024',
  },
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  accent: 'amber',
  showFolderTree: true,
  showGridLines: false,
  showHiddenExtensions: true,
  defaultCompressionLevel: 5,
  defaultFormat: 'zip',
  defaultOverwrite: 'ask',
  rememberWindowState: true,
  fileAssociations: {
    zip: true,
    zipx: true,
    rar: true,
    '7z': true,
    tar: true,
    gz: true,
    tgz: true,
    bz2: true,
    xz: true,
    zst: true,
    cab: true,
    iso: false,
    wim: false,
    arj: true,
    lzh: true,
    jar: false,
    apk: false,
    epub: false,
  },
  contextMenuItems: {
    extractHere: true,
    extractToFolder: true,
    addToArchive: true,
    openWithManager: true,
    sendToMenu: true,
  },
  recentPaths: [
    'C:\\Users\\RJSP\\Documents\\RJSP_Release_v2.5.zip',
    'C:\\Users\\RJSP\\Documents\\Client_Backup_AES256.zip',
    'C:\\Users\\RJSP\\Documents\\Build_Logs_Archive.tar.gz',
  ],
};

export const DEFAULT_FAVORITES: FavoriteItem[] = [
  { id: 'fav-docs', label: 'Documents', path: 'C:\\Users\\RJSP\\Documents', kind: 'folder' },
  { id: 'fav-dl', label: 'Downloads', path: 'C:\\Users\\RJSP\\Downloads', kind: 'folder' },
  { id: 'fav-rel', label: 'Release Builds', path: 'C:\\Users\\RJSP\\Documents\\Release Builds', kind: 'folder' },
  { id: 'fav-ext', label: 'Extracted', path: 'C:\\Users\\RJSP\\Documents\\Extracted', kind: 'folder' },
];

const PREF_KEY = 'rjsp_archive_manager_prefs_v1';
const FAV_KEY = 'rjsp_archive_manager_favs_v1';

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      fileAssociations: { ...DEFAULT_PREFERENCES.fileAssociations, ...(parsed.fileAssociations ?? {}) },
      contextMenuItems: { ...DEFAULT_PREFERENCES.contextMenuItems, ...(parsed.contextMenuItems ?? {}) },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFavorites(): FavoriteItem[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return DEFAULT_FAVORITES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_FAVORITES;
  } catch {
    return DEFAULT_FAVORITES;
  }
}

export function saveFavorites(favs: FavoriteItem[]): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyAccentPreset(accent: AccentPreset): void {
  const preset = ACCENT_PRESETS[accent] ?? ACCENT_PRESETS.amber;
  const root = document.documentElement;
  root.style.setProperty('--accent', preset.accent);
  root.style.setProperty('--accent-hover', preset.hover);
  root.style.setProperty('--accent-soft', preset.soft);
  root.style.setProperty('--accent-text', preset.text);
}
