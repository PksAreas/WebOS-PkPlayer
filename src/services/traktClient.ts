import { TraktConfig, VodPlaybackState } from '../types/iptv';

const TRAKT_API = 'https://api.trakt.tv';

export interface TraktDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_url: string;
  expires_in: number;
  interval: number;
}

export interface TraktWatchedSummary {
  /** Títulos normalizados de filmes já concluídos no Trakt */
  watchedMovies: Set<string>;
  /** IDs Trakt de filmes já concluídos */
  watchedMovieIds: Set<number>;
  /** Mapa: título normalizado do filme -> progresso % em andamento no Trakt */
  inProgressMovies: Record<string, number>;
  /** Mapa: ID Trakt do filme -> progresso % em andamento no Trakt */
  inProgressMovieIds: Record<number, number>;
  /** Mapa: título normalizado da série -> Set de "S{season}E{ep}" concluídos */
  watchedEpisodesByShow: Record<string, Set<string>>;
  /** Mapa: ID Trakt da série -> Set de "S{season}E{ep}" concluídos */
  watchedEpisodesByShowId: Record<number, Set<string>>;
  /** Mapa: título normalizado da série -> último episódio em andamento no Trakt */
  inProgressShows: Record<string, { season: number; episode: number; progress: number }>;
  /** Mapa: ID Trakt da série -> último episódio em andamento no Trakt */
  inProgressShowIds: Record<number, { season: number; episode: number; progress: number }>;
}

const ID_CACHE_KEY = 'pkplayer_webos_trakt_id_cache_v1';
let memoryIdCache: Record<string, number> | null = null;

function readIdCache(): Record<string, number> {
  if (memoryIdCache) return memoryIdCache;
  try {
    const raw = localStorage.getItem(ID_CACHE_KEY);
    memoryIdCache = raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    memoryIdCache = {};
  }
  return memoryIdCache;
}

function writeIdCache(key: string, traktId: number): void {
  const cache = readIdCache();
  cache[key] = traktId;
  try {
    localStorage.setItem(ID_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedTraktId(kind: 'movie' | 'show', rawTitle: string): number | undefined {
  const cacheKey = `${kind}:${normalizeMediaTitle(rawTitle)}`;
  return readIdCache()[cacheKey];
}

export async function resolveTraktId(
  kind: 'movie' | 'show',
  rawTitle: string,
  clientId: string,
  year?: string | number,
): Promise<number | null> {
  const norm = normalizeMediaTitle(rawTitle);
  if (!norm) return null;
  const cacheKey = `${kind}:${norm}`;
  const cached = readIdCache()[cacheKey];
  if (cached) return cached;

  const query = cleanDisplayTitle(rawTitle);
  if (!query) return null;

  try {
    const res = await fetch(
      `${TRAKT_API}/search/${kind}?query=${encodeURIComponent(query)}&limit=5`,
      { headers: buildHeaders(clientId) },
    );
    if (!res.ok) return null;
    const results = (await res.json()) as Array<{
      movie?: { year?: number; ids?: { trakt?: number } };
      show?: { year?: number; ids?: { trakt?: number } };
    }>;
    if (!results.length) return null;

    const yearNum = year ? Number(String(year).slice(0, 4)) : undefined;
    const matched =
      (yearNum && Number.isFinite(yearNum)
        ? results.find((r) => (r[kind]?.year ?? 0) === yearNum)
        : undefined) ?? results[0];

    const traktId = matched?.[kind]?.ids?.trakt;
    if (typeof traktId === 'number' && traktId > 0) {
      writeIdCache(cacheKey, traktId);
      return traktId;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normaliza nomes de filmes/séries removendo tags comuns de listas IPTV (ex: [4K], [L], (2023), DUB) e acentos.
 */
export function normalizeMediaTitle(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:19|20)\d{2}\)/g, ' ')
    .replace(/\b(4K|FHD|HD|SD|DUB|DUBLADO|LEG|LEGENDADO|DUAL|NACIONAL)\b/gi, ' ')
    .replace(/['’]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanDisplayTitle(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:19|20)\d{2}\)/g, ' ')
    .replace(/\b(4K|FHD|HD|SD|DUB|DUBLADO|LEG|LEGENDADO|DUAL|NACIONAL)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildHeaders(clientId: string, accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'trakt-api-version': '2',
    'trakt-api-key': clientId.trim(),
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function requestTraktDeviceCode(clientId: string): Promise<TraktDeviceCodeResponse> {
  const res = await fetch(`${TRAKT_API}/oauth/device/code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId.trim() }),
  });
  if (!res.ok) {
    throw new Error(`Erro ao solicitar código do Trakt (HTTP ${res.status}). Verifique o Client ID.`);
  }
  return res.json();
}

export type PollTokenResult =
  | { status: 'pending' }
  | { status: 'expired' }
  | { status: 'authorized'; accessToken: string; refreshToken: string; expiresAt: number };

export async function pollTraktDeviceToken(
  clientId: string,
  clientSecret: string,
  deviceCode: string,
): Promise<PollTokenResult> {
  const payload: Record<string, string> = {
    code: deviceCode,
    client_id: clientId.trim(),
  };
  if (clientSecret.trim()) {
    payload.client_secret = clientSecret.trim();
  }
  const res = await fetch(`${TRAKT_API}/oauth/device/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (res.status === 400) return { status: 'pending' };
  if (res.status === 404 || res.status === 410 || res.status === 418 || res.status === 409) {
    return { status: 'expired' };
  }
  if (!res.ok) {
    throw new Error(`Falha na autorização Trakt (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    created_at: number;
    expires_in: number;
  };
  return {
    status: 'authorized',
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: (data.created_at + data.expires_in) * 1000,
  };
}

export async function getTraktUsername(config: TraktConfig): Promise<string | undefined> {
  if (!config.accessToken || !config.clientId) return undefined;
  const res = await fetch(`${TRAKT_API}/users/me`, {
    headers: buildHeaders(config.clientId, config.accessToken),
  });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { username?: string };
  return data.username;
}

export async function ensureValidTraktToken(
  config: TraktConfig,
  onUpdateConfig: (next: TraktConfig) => void,
): Promise<TraktConfig | null> {
  if (!config.accessToken || !config.clientId) return null;

  // Renova se faltar menos de 12 horas para expirar
  const now = Date.now();
  if (config.expiresAt && config.expiresAt - now > 12 * 3600_000) {
    return config;
  }

  if (!config.refreshToken) return config;

  try {
    const res = await fetch(`${TRAKT_API}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: config.refreshToken,
        client_id: config.clientId.trim(),
        ...(config.clientSecret.trim() ? { client_secret: config.clientSecret.trim() } : {}),
        redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
        grant_type: 'refresh_token',
      }),
    });
    if (!res.ok) return config;
    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      created_at: number;
      expires_in: number;
    };
    const updated: TraktConfig = {
      ...config,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: (data.created_at + data.expires_in) * 1000,
    };
    onUpdateConfig(updated);
    return updated;
  } catch {
    return config;
  }
}

export interface ScrobbleResult {
  ok: boolean;
  message: string;
}

const PT_CACHE_KEY = 'pkplayer_webos_trakt_pt_cache_v1';
let memoryPtCache: Record<string, string> | null = null;

function readPtCache(): Record<string, string> {
  if (memoryPtCache) return memoryPtCache;
  try {
    const raw = localStorage.getItem(PT_CACHE_KEY);
    memoryPtCache = raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    memoryPtCache = {};
  }
  return memoryPtCache;
}

function writePtCache(key: string, ptTitle: string): void {
  const cache = readPtCache();
  cache[key] = ptTitle;
  try {
    localStorage.setItem(PT_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
}

async function fetchPtTranslationTitle(
  kind: 'movies' | 'shows',
  traktId: number,
  clientId: string,
): Promise<string | null> {
  const cacheKey = `${kind}:${traktId}`;
  const cached = readPtCache()[cacheKey];
  if (cached !== undefined) return cached || null;
  try {
    const res = await fetch(`${TRAKT_API}/${kind}/${traktId}/translations/pt`, {
      headers: buildHeaders(clientId),
    });
    if (!res.ok) {
      writePtCache(cacheKey, '');
      return null;
    }
    const list = (await res.json()) as Array<{ title?: string; country?: string }>;
    const br = list.find((t) => t.country === 'br' && t.title) ?? list.find((t) => t.title);
    const title = br?.title?.trim() ?? '';
    writePtCache(cacheKey, title);
    return title || null;
  } catch {
    return null;
  }
}

export async function markTraktWatched(
  rawConfig: TraktConfig,
  playback: VodPlaybackState,
  onUpdateConfig: (next: TraktConfig) => void,
): Promise<ScrobbleResult> {
  const config = await ensureValidTraktToken(rawConfig, onUpdateConfig);
  if (!config?.accessToken) {
    return { ok: false, message: 'Sem token Trakt válido.' };
  }

  let body: Record<string, unknown>;
  let label = cleanDisplayTitle(playback.title);

  if (playback.kind === 'movie') {
    const traktId = await resolveTraktId('movie', playback.title, config.clientId, playback.year);
    const yearNum = playback.year ? Number(String(playback.year).slice(0, 4)) : undefined;
    body = {
      movies: [
        traktId
          ? { ids: { trakt: traktId } }
          : {
              title: cleanDisplayTitle(playback.title),
              ...(yearNum && Number.isFinite(yearNum) ? { year: yearNum } : {}),
            },
      ],
    };
  } else {
    const ep = playback.episodes?.[playback.currentEpisodeIndex ?? 0];
    if (!ep) return { ok: false, message: 'Episódio não identificado.' };
    const rawShowTitle = playback.seriesName || playback.title;
    const season = Number(playback.seasonNumber ?? 1);
    const epNum = Number(ep.episodeNum);
    label = `${cleanDisplayTitle(rawShowTitle)} S${season}E${epNum}`;
    const traktId = await resolveTraktId('show', rawShowTitle, config.clientId);
    body = {
      shows: [
        {
          ...(traktId ? { ids: { trakt: traktId } } : { title: cleanDisplayTitle(rawShowTitle) }),
          seasons: [
            {
              number: season,
              episodes: [{ number: epNum }],
            },
          ],
        },
      ],
    };
  }

  try {
    const res = await fetch(`${TRAKT_API}/sync/history`, {
      method: 'POST',
      headers: buildHeaders(config.clientId, config.accessToken),
      body: JSON.stringify(body),
    });
    if (res.ok) {
      return { ok: true, message: `${label} (concluído) → OK` };
    }
    return { ok: false, message: `${label} (history) → HTTP ${res.status}` };
  } catch {
    return { ok: false, message: `${label} (history) → erro de rede` };
  }
}

export async function scrobbleTrakt(
  rawConfig: TraktConfig,
  action: 'start' | 'pause' | 'stop',
  playback: VodPlaybackState,
  progressPct: number,
  onUpdateConfig: (next: TraktConfig) => void,
): Promise<ScrobbleResult> {
  const config = await ensureValidTraktToken(rawConfig, onUpdateConfig);
  if (!config?.accessToken) {
    return { ok: false, message: 'Sem token Trakt válido.' };
  }

  const rounded = Math.round(progressPct * 10) / 10;
  const clampedProgress =
    action === 'start'
      ? Math.max(0, Math.min(100, rounded))
      : Math.max(progressPct > 0 ? 1 : 0, Math.min(100, rounded));
  let body: Record<string, unknown>;
  let label = cleanDisplayTitle(playback.title);

  if (playback.kind === 'movie') {
    const traktId = await resolveTraktId('movie', playback.title, config.clientId, playback.year);
    const yearNum = playback.year ? Number(String(playback.year).slice(0, 4)) : undefined;
    body = {
      movie: traktId
        ? { ids: { trakt: traktId } }
        : {
            title: cleanDisplayTitle(playback.title),
            ...(yearNum && Number.isFinite(yearNum) ? { year: yearNum } : {}),
          },
      progress: clampedProgress,
    };
  } else {
    const ep = playback.episodes?.[playback.currentEpisodeIndex ?? 0];
    if (!ep) return { ok: false, message: 'Episódio não identificado.' };
    const rawShowTitle = playback.seriesName || playback.title;
    const season = Number(playback.seasonNumber ?? 1);
    const epNum = Number(ep.episodeNum);
    label = `${cleanDisplayTitle(rawShowTitle)} S${season}E${epNum}`;
    const traktId = await resolveTraktId('show', rawShowTitle, config.clientId);
    body = {
      show: traktId
        ? { ids: { trakt: traktId } }
        : {
            title: cleanDisplayTitle(rawShowTitle),
          },
      episode: {
        season,
        number: epNum,
      },
      progress: clampedProgress,
    };
  }

  try {
    const res = await fetch(`${TRAKT_API}/scrobble/${action}`, {
      method: 'POST',
      headers: buildHeaders(config.clientId, config.accessToken),
      body: JSON.stringify(body),
    });
    if (res.ok) {
      return { ok: true, message: `${label} (${action} ${clampedProgress}%) → OK` };
    }
    return { ok: false, message: `${label} (${action}) → HTTP ${res.status}` };
  } catch {
    return { ok: false, message: `${label} (${action}) → erro de rede` };
  }
}

export async function fetchTraktWatchedSummary(
  rawConfig: TraktConfig,
  onUpdateConfig: (next: TraktConfig) => void,
): Promise<TraktWatchedSummary | null> {
  const config = await ensureValidTraktToken(rawConfig, onUpdateConfig);
  if (!config?.accessToken) return null;

  const headers = buildHeaders(config.clientId, config.accessToken);
  const [moviesRes, showsRes, playbackMoviesRes, playbackEpisodesRes] = await Promise.all([
    fetch(`${TRAKT_API}/sync/watched/movies`, { headers }),
    fetch(`${TRAKT_API}/sync/watched/shows`, { headers }),
    fetch(`${TRAKT_API}/sync/playback/movies`, { headers }),
    fetch(`${TRAKT_API}/sync/playback/episodes`, { headers }),
  ]);

  const watchedMovies = new Set<string>();
  const watchedMovieIds = new Set<number>();
  if (moviesRes.ok) {
    const movies = (await moviesRes.json()) as Array<{
      movie?: { title?: string; ids?: { trakt?: number } };
    }>;
    for (const item of movies) {
      if (item.movie?.title) {
        watchedMovies.add(normalizeMediaTitle(item.movie.title));
      }
      if (typeof item.movie?.ids?.trakt === 'number') {
        watchedMovieIds.add(item.movie.ids.trakt);
      }
    }
  }

  const inProgressMovies: Record<string, number> = {};
  const inProgressMovieIds: Record<number, number> = {};
  if (playbackMoviesRes.ok) {
    const pbMovies = (await playbackMoviesRes.json()) as Array<{
      progress?: number;
      movie?: { title?: string; ids?: { trakt?: number } };
    }>;
    for (const item of pbMovies) {
      if (typeof item.progress !== 'number') continue;
      if (item.movie?.title) {
        const key = normalizeMediaTitle(item.movie.title);
        if (inProgressMovies[key] === undefined) {
          inProgressMovies[key] = item.progress;
        }
      }
      if (typeof item.movie?.ids?.trakt === 'number' && inProgressMovieIds[item.movie.ids.trakt] === undefined) {
        inProgressMovieIds[item.movie.ids.trakt] = item.progress;
      }
    }
  }

  const watchedEpisodesByShow: Record<string, Set<string>> = {};
  const watchedEpisodesByShowId: Record<number, Set<string>> = {};
  if (showsRes.ok) {
    const shows = (await showsRes.json()) as Array<{
      show?: { title?: string; ids?: { trakt?: number } };
      seasons?: Array<{ number: number; episodes?: Array<{ number: number }> }>;
    }>;
    for (const entry of shows) {
      if (!entry.seasons) continue;
      const showKey = entry.show?.title ? normalizeMediaTitle(entry.show.title) : '';
      const showId = entry.show?.ids?.trakt;
      if (showKey && !watchedEpisodesByShow[showKey]) watchedEpisodesByShow[showKey] = new Set();
      if (typeof showId === 'number' && !watchedEpisodesByShowId[showId]) {
        watchedEpisodesByShowId[showId] = new Set();
      }
      for (const season of entry.seasons) {
        for (const ep of season.episodes ?? []) {
          const epTag = `S${season.number}E${ep.number}`;
          if (showKey) watchedEpisodesByShow[showKey].add(epTag);
          if (typeof showId === 'number') watchedEpisodesByShowId[showId].add(epTag);
        }
      }
    }
  }

  const inProgressShows: Record<string, { season: number; episode: number; progress: number }> = {};
  const inProgressShowIds: Record<number, { season: number; episode: number; progress: number }> = {};
  if (playbackEpisodesRes.ok) {
    const pbEpisodes = (await playbackEpisodesRes.json()) as Array<{
      progress?: number;
      show?: { title?: string; ids?: { trakt?: number } };
      episode?: { season?: number; number?: number };
    }>;
    for (const item of pbEpisodes) {
      if (
        item.episode?.season !== undefined &&
        item.episode?.number !== undefined &&
        typeof item.progress === 'number'
      ) {
        const val = {
          season: item.episode.season,
          episode: item.episode.number,
          progress: item.progress,
        };
        if (item.show?.title) {
          const key = normalizeMediaTitle(item.show.title);
          if (!inProgressShows[key]) inProgressShows[key] = val;
        }
        const showId = item.show?.ids?.trakt;
        if (typeof showId === 'number' && !inProgressShowIds[showId]) {
          inProgressShowIds[showId] = val;
        }
      }
    }
  }

  // Resolve títulos em português (PT-BR/PT) para os itens retornados do Trakt
  // Itens já cacheados no localStorage não consomem cota de requisições
  const ptCache = readPtCache();
  const ptTasks: Array<Promise<void>> = [];
  let uncachedCount = 0;
  const queued = new Set<string>();
  const enqueuePt = (
    kind: 'movies' | 'shows',
    traktId: number,
    onPt: (ptKey: string) => void,
  ) => {
    const qk = `${kind}:${traktId}`;
    if (queued.has(qk)) return;
    const isCached = ptCache[qk] !== undefined;
    if (!isCached && uncachedCount >= 35) return;
    if (!isCached) uncachedCount += 1;
    queued.add(qk);
    ptTasks.push(
      fetchPtTranslationTitle(kind, traktId, config.clientId).then((pt) => {
        if (pt) onPt(normalizeMediaTitle(pt));
      }),
    );
  };

  for (const id of Object.keys(inProgressShowIds)) {
    const numId = Number(id);
    enqueuePt('shows', numId, (ptKey) => {
      if (!inProgressShows[ptKey]) {
        inProgressShows[ptKey] = inProgressShowIds[numId];
      }
    });
  }
  for (const id of Object.keys(watchedEpisodesByShowId)) {
    const numId = Number(id);
    enqueuePt('shows', numId, (ptKey) => {
      if (!watchedEpisodesByShow[ptKey]) {
        watchedEpisodesByShow[ptKey] = watchedEpisodesByShowId[numId];
      }
    });
  }
  for (const id of Object.keys(inProgressMovieIds)) {
    const numId = Number(id);
    enqueuePt('movies', numId, (ptKey) => {
      if (inProgressMovies[ptKey] === undefined) {
        inProgressMovies[ptKey] = inProgressMovieIds[numId];
      }
    });
  }
  for (const id of watchedMovieIds) {
    enqueuePt('movies', id, (ptKey) => {
      watchedMovies.add(ptKey);
    });
  }

  if (ptTasks.length > 0) {
    await Promise.all(ptTasks);
  }

  return {
    watchedMovies,
    watchedMovieIds,
    inProgressMovies,
    inProgressMovieIds,
    watchedEpisodesByShow,
    watchedEpisodesByShowId,
    inProgressShows,
    inProgressShowIds,
  };
}
