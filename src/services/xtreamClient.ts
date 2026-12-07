import { Channel, PlaylistSource, VodCategory, VodStream, Series, SeriesInfo } from '../types/iptv';
import { fetchJson } from './network';

interface XtreamAuthResponse {
  user_info?: {
    auth?: number | string;
    status?: string;
    exp_date?: string | null;
  };
}

export interface XtreamLiveCategory {
  category_id: string;
  category_name: string;
}

interface XtreamCategory {
  category_id: string;
  category_name: string;
}

interface XtreamLiveStream {
  num?: number;
  name: string;
  stream_id: number;
  stream_icon?: string;
  epg_channel_id?: string | null;
  category_id?: string;
  tv_archive?: number;
  tv_archive_duration?: number;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function buildXtreamEpgUrl(source: PlaylistSource): string {
  const base = normalizeBaseUrl(source.url);
  const u = encodeURIComponent(source.username ?? '');
  const p = encodeURIComponent(source.password ?? '');
  return `${base}/xmltv.php?username=${u}&password=${p}`;
}

/**
 * Conecta à API Xtream Codes (player_api.php) e retorna os canais ao vivo organizados por categoria.
 */
export async function loadXtreamChannels(
  source: PlaylistSource,
  corsProxy?: string,
): Promise<{ channels: Channel[]; epgUrl: string }> {
  const base = normalizeBaseUrl(source.url);
  const username = source.username?.trim() ?? '';
  const password = source.password?.trim() ?? '';

  if (!base || !username || !password) {
    throw new Error('Preencha URL do servidor, usuário e senha do Xtream Codes.');
  }

  const u = encodeURIComponent(username);
  const p = encodeURIComponent(password);
  const apiBase = `${base}/player_api.php?username=${u}&password=${p}`;

  const authRes = await fetchJson<XtreamAuthResponse>(apiBase, corsProxy);
  if (authRes.user_info && Number(authRes.user_info.auth) === 0) {
    throw new Error('Autenticação Xtream Codes recusada (usuário ou senha inválidos).');
  }

  const [categories, streams] = await Promise.all([
    fetchJson<XtreamCategory[]>(`${apiBase}&action=get_live_categories`, corsProxy).catch(() => []),
    fetchJson<XtreamLiveStream[]>(`${apiBase}&action=get_live_streams`, corsProxy),
  ]);

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    categoryMap.set(String(cat.category_id), cat.category_name);
  }

  const ext = source.streamFormat === 'ts' ? 'ts' : 'm3u8';
  const channels: Channel[] = streams.map((stream, index) => {
    const num = stream.num && stream.num > 0 ? stream.num : index + 1;
    const group = (stream.category_id && categoryMap.get(String(stream.category_id))) || 'Geral';
    const streamUrl = `${base}/live/${u}/${p}/${stream.stream_id}.${ext}`;

    return {
      id: `xt-${stream.stream_id}`,
      number: num,
      name: stream.name || `Canal ${num}`,
      url: streamUrl,
      logo: stream.stream_icon || undefined,
      group,
      tvgId: stream.epg_channel_id || undefined,
      tvgName: stream.name,
      catchupDays: stream.tv_archive ? stream.tv_archive_duration || 1 : undefined,
      streamType: ext === 'ts' ? 'ts' : 'hls',
    };
  });

  return {
    channels,
    epgUrl: source.epgUrl?.trim() || buildXtreamEpgUrl(source),
  };
}

/**
 * Autentica no Xtream Codes e retorna apenas as categorias de TV ao vivo (leve).
 */
export async function loadXtreamLiveCategories(
  source: PlaylistSource,
  corsProxy?: string,
): Promise<{ categories: XtreamLiveCategory[]; epgUrl: string }> {
  const base = normalizeBaseUrl(source.url);
  const username = source.username?.trim() ?? '';
  const password = source.password?.trim() ?? '';

  if (!base || !username || !password) {
    throw new Error('Preencha URL do servidor, usuário e senha do Xtream Codes.');
  }

  const { apiBase } = buildXtreamApiBase(source);
  const authRes = await fetchJson<XtreamAuthResponse>(apiBase, corsProxy);
  if (authRes.user_info && Number(authRes.user_info.auth) === 0) {
    throw new Error('Autenticação Xtream Codes recusada (usuário ou senha inválidos).');
  }

  const categories = await fetchJson<XtreamLiveCategory[]>(
    `${apiBase}&action=get_live_categories`,
    corsProxy,
  ).catch(() => []);

  return {
    categories,
    epgUrl: source.epgUrl?.trim() || buildXtreamEpgUrl(source),
  };
}

/**
 * Carrega apenas os canais ao vivo de uma categoria específica do Xtream Codes.
 */
export async function loadXtreamChannelsByCategory(
  source: PlaylistSource,
  categoryId: string,
  categoryName: string,
  corsProxy?: string,
): Promise<Channel[]> {
  const base = normalizeBaseUrl(source.url);
  const u = encodeURIComponent(source.username?.trim() ?? '');
  const p = encodeURIComponent(source.password?.trim() ?? '');
  const { apiBase } = buildXtreamApiBase(source);

  const streams = await fetchJson<XtreamLiveStream[]>(
    `${apiBase}&action=get_live_streams&category_id=${encodeURIComponent(categoryId)}`,
    corsProxy,
  );

  const ext = source.streamFormat === 'ts' ? 'ts' : 'm3u8';
  return streams.map((stream, index) => {
    const num = stream.num && stream.num > 0 ? stream.num : index + 1;
    const streamUrl = `${base}/live/${u}/${p}/${stream.stream_id}.${ext}`;
    return {
      id: `xt-${stream.stream_id}`,
      number: num,
      name: stream.name || `Canal ${num}`,
      url: streamUrl,
      logo: stream.stream_icon || undefined,
      group: categoryName || 'Geral',
      tvgId: stream.epg_channel_id || undefined,
      tvgName: stream.name,
      catchupDays: stream.tv_archive ? stream.tv_archive_duration || 1 : undefined,
      streamType: ext === 'ts' ? 'ts' : 'hls',
    };
  });
}

// =====================================================================
// VOD — Filmes
// =====================================================================

/**
 * Retorna as categorias de VOD (filmes) do servidor Xtream.
 */
export async function loadVodCategories(
  source: PlaylistSource,
  corsProxy?: string,
): Promise<VodCategory[]> {
  const { apiBase } = buildXtreamApiBase(source);
  return fetchJson<VodCategory[]>(`${apiBase}&action=get_vod_categories`, corsProxy).catch(
    () => [],
  );
}

/**
 * Retorna os filmes de uma categoria (ou todos) do servidor Xtream.
 */
export async function loadVodStreams(
  source: PlaylistSource,
  corsProxy?: string,
  categoryId?: string,
): Promise<VodStream[]> {
  const { apiBase } = buildXtreamApiBase(source);
  const url = categoryId
    ? `${apiBase}&action=get_vod_streams&category_id=${categoryId}`
    : `${apiBase}&action=get_vod_streams`;
  return fetchJson<VodStream[]>(url, corsProxy, categoryId ? 20000 : 45000).catch(() => []);
}

/**
 * Monta a URL de stream de um filme VOD.
 */
export function buildVodStreamUrl(source: PlaylistSource, stream: VodStream): string {
  const base = normalizeBaseUrl(source.url);
  const u = encodeURIComponent(source.username ?? '');
  const p = encodeURIComponent(source.password ?? '');
  const ext = stream.container_extension || 'mp4';
  return `${base}/movie/${u}/${p}/${stream.stream_id}.${ext}`;
}

// =====================================================================
// Séries
// =====================================================================

/**
 * Retorna as categorias de séries do servidor Xtream.
 */
export async function loadSeriesCategories(
  source: PlaylistSource,
  corsProxy?: string,
): Promise<VodCategory[]> {
  const { apiBase } = buildXtreamApiBase(source);
  return fetchJson<VodCategory[]>(`${apiBase}&action=get_series_categories`, corsProxy).catch(
    () => [],
  );
}

/**
 * Retorna as séries de uma categoria (ou todas) do servidor Xtream.
 */
export async function loadSeries(
  source: PlaylistSource,
  corsProxy?: string,
  categoryId?: string,
): Promise<Series[]> {
  const { apiBase } = buildXtreamApiBase(source);
  const url = categoryId
    ? `${apiBase}&action=get_series&category_id=${categoryId}`
    : `${apiBase}&action=get_series`;
  return fetchJson<Series[]>(url, corsProxy, categoryId ? 20000 : 45000).catch(() => []);
}

/**
 * Retorna as informações completas de uma série (temporadas + episódios).
 */
export async function loadSeriesInfo(
  source: PlaylistSource,
  seriesId: number,
  corsProxy?: string,
): Promise<SeriesInfo | null> {
  const { apiBase } = buildXtreamApiBase(source);
  return fetchJson<SeriesInfo>(
    `${apiBase}&action=get_series_info&series_id=${seriesId}`,
    corsProxy,
  ).catch(() => null);
}

/**
 * Monta a URL de stream de um episódio de série.
 */
export function buildEpisodeStreamUrl(
  source: PlaylistSource,
  episodeId: string | number,
  container: string,
): string {
  const base = normalizeBaseUrl(source.url);
  const u = encodeURIComponent(source.username ?? '');
  const p = encodeURIComponent(source.password ?? '');
  const ext = container || 'mp4';
  return `${base}/series/${u}/${p}/${episodeId}.${ext}`;
}

// =====================================================================
// Helper interno
// =====================================================================
function buildXtreamApiBase(source: PlaylistSource): { apiBase: string } {
  const base = normalizeBaseUrl(source.url);
  const u = encodeURIComponent(source.username?.trim() ?? '');
  const p = encodeURIComponent(source.password?.trim() ?? '');
  return { apiBase: `${base}/player_api.php?username=${u}&password=${p}` };
}
