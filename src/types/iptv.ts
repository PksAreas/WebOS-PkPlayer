export type PlaylistType = 'xtream' | 'm3u' | 'demo';

export interface PlaylistSource {
  id: string;
  name: string;
  type: PlaylistType;
  /** URL do M3U ou URL base do servidor Xtream (ex: http://servidor.com:8080) */
  url: string;
  username?: string;
  password?: string;
  /** URL opcional do EPG XMLTV (automático para Xtream ou url-tvg do M3U) */
  epgUrl?: string;
  /** Formato preferido de stream no Xtream: 'm3u8' (HLS) ou 'ts' (MPEG-TS) */
  streamFormat?: 'm3u8' | 'ts';
  /** Quantidade de canais carregados na última atualização */
  channelCount?: number;
  updatedAt?: number;
}

export interface Channel {
  id: string;
  number: number;
  name: string;
  url: string;
  logo?: string;
  group: string;
  tvgId?: string;
  tvgName?: string;
  catchupDays?: number;
  streamType?: 'hls' | 'ts' | 'mp4' | 'auto';
}

export interface CategoryGroup {
  name: string;
  count: number;
  kind: 'favorites' | 'recent' | 'all' | 'group';
}

export interface EpgProgram {
  id: string;
  channelId: string;
  title: string;
  description?: string;
  category?: string;
  start: number; // epoch ms
  end: number;   // epoch ms
}

/** Mapa de ID do canal (normalizado ou tvgId) -> programas ordenados por start */
export type EpgMap = Record<string, EpgProgram[]>;

export interface AppSettings {
  corsProxy: string;
  epgOffsetHours: number;
  autoPlayLastChannel: boolean;
  defaultFullscreenOnSelect: boolean;
  preferNativeHlsOnWebOS: boolean;
  /** Opacidade do fundo do EPG sobreposto em tela cheia (20 a 95%) */
  epgOverlayOpacity: number;
  /** Reproduz automaticamente o próximo episódio ao terminar um episódio de série */
  autoPlayNextEpisode: boolean;
}

export type FocusColumn = 'toolbar' | 'groups' | 'channels' | 'epg';
export type ActiveModal = 'none' | 'playlists' | 'search' | 'settings' | 'setup' | 'favorites';

/** Modo principal do app: TV ao vivo, Filmes (VOD) ou Séries */
export type AppMode = 'live' | 'movies' | 'series';

// ===================== VOD =====================

export interface VodCategory {
  category_id: string;
  category_name: string;
}

export interface VodStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  rating?: string | number;
  plot?: string;
  cast?: string;
  director?: string;
  genre?: string;
  release_date?: string;
  year?: string | number;
  duration_secs?: number;
  container_extension?: string;
  category_id?: string;
}

// ===================== SÉRIES =====================

export interface Series {
  series_id: number;
  name: string;
  cover?: string;
  plot?: string;
  cast?: string;
  director?: string;
  genre?: string;
  release_date?: string;
  rating?: string | number;
  category_id?: string;
}

export interface SeriesEpisode {
  id: string | number;
  episode_num: number;
  title?: string;
  plot?: string;
  duration_secs?: number;
  container_extension?: string;
  info?: {
    plot?: string;
    duration_secs?: number;
    cover_big?: string;
    movie_image?: string;
  };
}

export interface SeriesSeason {
  season_number: number;
  name?: string;
  episodes: SeriesEpisode[];
}

export interface SeriesInfo {
  info: {
    name?: string;
    cover?: string;
    plot?: string;
    cast?: string;
    genre?: string;
  };
  seasons?: Record<string, SeriesEpisode[]>;
  episodes?: Record<string, SeriesEpisode[]>;
}

// ===================== PLAYER VOD =====================

export interface VodPlayEpisodeItem {
  id: string | number;
  episodeNum: number;
  title: string;
  url: string;
  poster?: string;
  durationSecs?: number;
}

export interface VodPlaybackState {
  url: string;
  title: string;
  poster?: string;
  kind: 'movie' | 'series';
  /** ID do filme (stream_id) ou da série (series_id) para histórico */
  itemId?: number;
  rating?: string | number;
  year?: string | number;
  containerExtension?: string;
  /** Tempo inicial para retomar reprodução em segundos */
  initialTime?: number;
  /** Progresso percentual (0-100) vindo do Trakt caso não haja tempo local */
  initialProgressPct?: number;
  seriesName?: string;
  seasonNumber?: number;
  episodes?: VodPlayEpisodeItem[];
  currentEpisodeIndex?: number;
}

export interface VodWatchEntry {
  key: string;
  kind: 'movie' | 'series';
  id: number;
  name: string;
  poster?: string;
  rating?: string | number;
  year?: string | number;
  containerExtension?: string;
  currentTime: number;
  duration: number;
  completed: boolean;
  seasonNumber?: number;
  episodeIndex?: number;
  updatedAt: number;
}

// ===================== TRAKT.TV =====================

export interface TraktConfig {
  clientId: string;
  clientSecret: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  username?: string;
}
