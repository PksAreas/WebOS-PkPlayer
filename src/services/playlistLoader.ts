import { AppSettings, Channel, EpgMap, PlaylistSource } from '../types/iptv';
import { createDemoChannels, createDemoEpg } from './demoData';
import { parseM3U } from './m3uParser';
import { fetchText } from './network';
import { parseXmltv } from './xmltvParser';
import {
  loadXtreamChannels,
  loadXtreamChannelsByCategory,
  loadXtreamLiveCategories,
  XtreamLiveCategory,
} from './xtreamClient';

export interface LoadedPlaylistResult {
  channels: Channel[];
  epgMap: EpgMap;
  discoveredEpgUrl?: string;
  epgWarning?: string;
  /** Categorias ao vivo para carregamento sob demanda (apenas Xtream) */
  liveCategories?: XtreamLiveCategory[];
  /** Nome da categoria inicial carregada */
  initialGroupName?: string;
}

/**
 * Carrega canais e EPG XMLTV para qualquer tipo de fonte (Demo, M3U ou Xtream Codes).
 */
export async function loadPlaylistAndEpg(
  source: PlaylistSource,
  settings: AppSettings,
  onProgress?: (stage: string) => void,
): Promise<LoadedPlaylistResult> {
  if (source.type === 'demo') {
    onProgress?.('Carregando canais demo e grade EPG...');
    return {
      channels: createDemoChannels(),
      epgMap: createDemoEpg(),
    };
  }

  let channels: Channel[] = [];
  let epgUrl = source.epgUrl?.trim();
  let liveCategories: XtreamLiveCategory[] | undefined;
  let initialGroupName: string | undefined;

  if (source.type === 'm3u') {
    onProgress?.('Baixando lista M3U...');
    const rawM3u = await fetchText(source.url, settings.corsProxy);
    onProgress?.('Processando canais da lista M3U...');
    const parsed = parseM3U(rawM3u);
    channels = parsed.channels;
    if (!epgUrl && parsed.epgUrl) {
      epgUrl = parsed.epgUrl;
    }
  } else if (source.type === 'xtream') {
    onProgress?.('Conectando ao servidor Xtream e buscando categorias...');
    const catRes = await loadXtreamLiveCategories(source, settings.corsProxy);
    if (!epgUrl) {
      epgUrl = catRes.epgUrl;
    }

    if (catRes.categories.length > 0) {
      liveCategories = catRes.categories;
      const firstCat = catRes.categories[0];
      initialGroupName = firstCat.category_name;
      onProgress?.(`Carregando canais da categoria "${firstCat.category_name}"...`);
      channels = await loadXtreamChannelsByCategory(
        source,
        firstCat.category_id,
        firstCat.category_name,
        settings.corsProxy,
      );
    } else {
      onProgress?.('Carregando canais do servidor Xtream...');
      const res = await loadXtreamChannels(source, settings.corsProxy);
      channels = res.channels;
    }
  }

  let epgMap: EpgMap = {};
  let epgWarning: string | undefined;

  if (epgUrl) {
    try {
      onProgress?.(`Carregando EPG de ${channels.length} canais...`);
      const xml = await fetchText(epgUrl, settings.corsProxy, 30000);
      onProgress?.('Organizando grade de programação (EPG)...');
      epgMap = parseXmltv(xml, settings.epgOffsetHours);
    } catch (err) {
      epgWarning = err instanceof Error ? err.message : 'Falha ao carregar EPG XMLTV.';
    }
  }

  return {
    channels,
    epgMap,
    discoveredEpgUrl: epgUrl,
    epgWarning,
    liveCategories,
    initialGroupName,
  };
}
