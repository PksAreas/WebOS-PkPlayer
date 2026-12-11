import { AppSettings, Channel, PlaylistSource, TraktConfig, VodWatchEntry } from '../types/iptv';

const KEYS = {
  PLAYLISTS: 'pkplayer_webos_playlists_v1',
  ACTIVE_PLAYLIST: 'pkplayer_webos_active_playlist_v1',
  FAVORITES: 'pkplayer_webos_favorites_v1',
  FAVORITE_CHANNELS: 'pkplayer_webos_favorite_channels_v1',
  RECENTS: 'pkplayer_webos_recents_v1',
  RECENT_CHANNELS: 'pkplayer_webos_recent_channels_v1',
  LAST_CHANNEL: 'pkplayer_webos_last_channel_v1',
  LAST_CHANNEL_OBJ: 'pkplayer_webos_last_channel_obj_v1',
  LAST_GROUP: 'pkplayer_webos_last_group_v1',
  SETTINGS: 'pkplayer_webos_settings_v1',
  SETUP_DONE: 'pkplayer_webos_setup_done_v1',
  VOD_HISTORY: 'pkplayer_webos_vod_history_v1',
  WATCHED_EPISODES: 'pkplayer_webos_watched_episodes_v1',
  TRAKT_CONFIG: 'pkplayer_webos_trakt_v1',
} as const;

export const DEFAULT_DEMO_PLAYLIST: PlaylistSource = {
  id: 'demo-playlist',
  name: 'Lista Demo (Canais Públicos HLS)',
  type: 'demo',
  url: 'demo://local',
  streamFormat: 'm3u8',
};

export const DEFAULT_SETTINGS: AppSettings = {
  corsProxy: '',
  epgOffsetHours: 0,
  autoPlayLastChannel: true,
  defaultFullscreenOnSelect: true,
  preferNativeHlsOnWebOS: true,
  epgOverlayOpacity: 65,
  autoPlayNextEpisode: true,
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora cota excedida em ambientes restritos
  }
}

export function loadPlaylists(): PlaylistSource[] {
  const list = safeReadJson<PlaylistSource[]>(KEYS.PLAYLISTS, []);
  if (!list.length) return [DEFAULT_DEMO_PLAYLIST];
  return list;
}

export function savePlaylists(playlists: PlaylistSource[]): void {
  safeWriteJson(KEYS.PLAYLISTS, playlists);
}

export function loadActivePlaylistId(playlists: PlaylistSource[]): string {
  const saved = localStorage.getItem(KEYS.ACTIVE_PLAYLIST);
  if (saved && playlists.some((p) => p.id === saved)) return saved;
  return playlists[0]?.id ?? DEFAULT_DEMO_PLAYLIST.id;
}

export function saveActivePlaylistId(id: string): void {
  try {
    localStorage.setItem(KEYS.ACTIVE_PLAYLIST, id);
  } catch {
    // Ignora
  }
}

export function loadFavorites(): string[] {
  return safeReadJson<string[]>(KEYS.FAVORITES, []);
}

export function saveFavorites(ids: string[]): void {
  safeWriteJson(KEYS.FAVORITES, ids);
}

export function loadFavoriteChannels(): Channel[] {
  return safeReadJson<Channel[]>(KEYS.FAVORITE_CHANNELS, []);
}

export function saveFavoriteChannels(channels: Channel[]): void {
  safeWriteJson(KEYS.FAVORITE_CHANNELS, channels);
}

export function loadLastChannel(): Channel | null {
  return safeReadJson<Channel | null>(KEYS.LAST_CHANNEL_OBJ, null);
}

export function saveLastChannel(channel: Channel): void {
  safeWriteJson(KEYS.LAST_CHANNEL_OBJ, channel);
  saveLastChannelId(channel.id);
}

export function loadRecents(): string[] {
  return safeReadJson<string[]>(KEYS.RECENTS, []);
}

export function saveRecents(ids: string[]): void {
  safeWriteJson(KEYS.RECENTS, ids);
}

export function loadRecentChannels(): Channel[] {
  return safeReadJson<Channel[]>(KEYS.RECENT_CHANNELS, []);
}

export function saveRecentChannels(channels: Channel[]): void {
  safeWriteJson(KEYS.RECENT_CHANNELS, channels.slice(0, 25));
}

export function loadLastChannelId(): string | null {
  try {
    return localStorage.getItem(KEYS.LAST_CHANNEL);
  } catch {
    return null;
  }
}

export function saveLastChannelId(id: string): void {
  try {
    localStorage.setItem(KEYS.LAST_CHANNEL, id);
  } catch {
    // Ignora
  }
}

export function loadLastGroup(): string | null {
  try {
    return localStorage.getItem(KEYS.LAST_GROUP);
  } catch {
    return null;
  }
}

export function saveLastGroup(group: string): void {
  try {
    localStorage.setItem(KEYS.LAST_GROUP, group);
  } catch {
    // Ignora
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...safeReadJson<Partial<AppSettings>>(KEYS.SETTINGS, {}) };
}

export function saveSettings(settings: AppSettings): void {
  safeWriteJson(KEYS.SETTINGS, settings);
}

export function isSetupCompleted(): boolean {
  try {
    return localStorage.getItem(KEYS.SETUP_DONE) === '1';
  } catch {
    return false;
  }
}

export function markSetupCompleted(): void {
  try {
    localStorage.setItem(KEYS.SETUP_DONE, '1');
  } catch {
    // Ignora
  }
}

export function factoryResetApp(): void {
  try {
    Object.values(KEYS).forEach((key) => {
      localStorage.removeItem(key);
    });
  } catch {
    // Ignora
  }
}

export function loadVodHistory(): VodWatchEntry[] {
  return safeReadJson<VodWatchEntry[]>(KEYS.VOD_HISTORY, []);
}

export function saveVodHistory(entries: VodWatchEntry[]): void {
  safeWriteJson(KEYS.VOD_HISTORY, entries.slice(0, 100));
}

export function loadWatchedEpisodes(): Record<string, boolean> {
  return safeReadJson<Record<string, boolean>>(KEYS.WATCHED_EPISODES, {});
}

export function saveWatchedEpisodes(map: Record<string, boolean>): void {
  safeWriteJson(KEYS.WATCHED_EPISODES, map);
}

export function loadTraktConfig(): TraktConfig {
  return safeReadJson<TraktConfig>(KEYS.TRAKT_CONFIG, { clientId: '', clientSecret: '' });
}

export function saveTraktConfig(config: TraktConfig): void {
  safeWriteJson(KEYS.TRAKT_CONFIG, config);
}
