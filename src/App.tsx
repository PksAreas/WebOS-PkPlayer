import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  ArrowUpDown,
  Clock,
  Film,
  FolderHeart,
  History,
  ListVideo,
  Loader2,
  Maximize2,
  Menu,
  Search,
  Settings,
  Star,
  Tv,
  Tv2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ActiveModal,
  AppMode,
  AppSettings,
  CategoryGroup,
  Channel,
  EpgMap,
  EpgProgram,
  FocusColumn,
  PlaylistSource,
  Series,
  TraktConfig,
  VodCategory,
  VodPlaybackState,
  VodStream,
  VodWatchEntry,
} from './types/iptv';
import {
  DEFAULT_DEMO_PLAYLIST,
  DEFAULT_SETTINGS,
  factoryResetApp,
  isSetupCompleted,
  loadActivePlaylistId,
  loadFavoriteChannels,
  loadFavorites,
  loadLastChannel,
  loadLastChannelId,
  loadLastGroup,
  loadPlaylists,
  loadRecentChannels,
  loadRecents,
  loadSettings,
  loadTraktConfig,
  loadVodHistory,
  loadWatchedEpisodes,
  markSetupCompleted,
  saveActivePlaylistId,
  saveFavoriteChannels,
  saveFavorites,
  saveLastChannel,
  saveLastGroup,
  savePlaylists,
  saveRecentChannels,
  saveRecents,
  saveSettings,
  saveTraktConfig,
  saveVodHistory,
  saveWatchedEpisodes,
} from './services/storage';
import { loadPlaylistAndEpg } from './services/playlistLoader';
import { parseM3U } from './services/m3uParser';
import { getCurrentAndNextProgram, getProgramsForChannel } from './services/xmltvParser';
import {
  buildVodStreamUrl,
  loadSeriesCategories,
  loadSeries,
  loadVodCategories,
  loadVodStreams,
  loadXtreamChannels,
  loadXtreamChannelsByCategory,
  XtreamLiveCategory,
} from './services/xtreamClient';
import {
  fetchTraktWatchedSummary,
  getCachedTraktId,
  markTraktWatched,
  normalizeMediaTitle,
  resolveTraktId,
  scrobbleTrakt,
  TraktWatchedSummary,
} from './services/traktClient';
import {
  getInitialWebOSLaunchParams,
  isBackKey,
  isDownKey,
  isEnterKey,
  isLeftKey,
  isRightKey,
  isUpKey,
  notifyWebOSReady,
  subscribeWebOSDeepLink,
  triggerPlatformBack,
  WEBOS_KEYS,
  WebOSDeepLinkParams,
} from './utils/webos';
import { formatClock, formatRemaining, formatTimeRange } from './utils/time';
import { VideoPlayer, StreamMeta } from './components/VideoPlayer';
import { ChannelLogo } from './components/ChannelLogo';
import { EpgTimeline, getVisibleProgramsInWindow } from './components/EpgTimeline';
import { FullscreenOsd } from './components/FullscreenOsd';
import { PlaylistModal } from './components/PlaylistModal';
import { SearchModal } from './components/SearchModal';
import { SettingsModal } from './components/SettingsModal';
import { VodBrowser } from './components/VodBrowser';
import { SeriesDetailModal } from './components/SeriesDetailModal';
import { SetupWizardModal } from './components/SetupWizardModal';
import { VodPlayerOverlay } from './components/VodPlayerOverlay';
import { FavoritesOrderModal } from './components/FavoritesOrderModal';

interface PreviewBoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const App: React.FC = () => {
  // ─── Persistência ──────────────────────────────────────────────────────────
  const [playlists, setPlaylists] = useState<PlaylistSource[]>(() => loadPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string>(() =>
    loadActivePlaylistId(loadPlaylists()),
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [favoriteChannels, setFavoriteChannels] = useState<Channel[]>(() =>
    loadFavoriteChannels(),
  );
  const [restoredLastChannel, setRestoredLastChannel] = useState<Channel | null>(() =>
    loadLastChannel(),
  );
  const [recents, setRecents] = useState<string[]>(() => loadRecents());
  const [recentChannels, setRecentChannels] = useState<Channel[]>(() =>
    loadRecentChannels(),
  );

  // ─── IPTV Live ─────────────────────────────────────────────────────────────
  const [channels, setChannels] = useState<Channel[]>([]);
  const [liveCategories, setLiveCategories] = useState<XtreamLiveCategory[]>([]);
  const liveCacheRef = useRef<Record<string, Channel[]>>({});
  const [loadingLiveGroup, setLoadingLiveGroup] = useState(false);
  const [epgMap, setEpgMap] = useState<EpgMap>({});
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [hasLoadedInitialPlaylist, setHasLoadedInitialPlaylist] = useState(false);
  const [pendingDeepLink, setPendingDeepLink] = useState<WebOSDeepLinkParams | null>(() =>
    getInitialWebOSLaunchParams(),
  );
  const [loadingStage, setLoadingStage] = useState('Conectando à lista...');
  const [loadingSourceName, setLoadingSourceName] = useState('');
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // ─── Modo principal: live / movies / series ────────────────────────────────
  const [appMode, setAppMode] = useState<AppMode>('live');

  // ─── VOD estado ────────────────────────────────────────────────────────────
  const [vodCategories, setVodCategories] = useState<VodCategory[]>([]);
  const [vodItems, setVodItems] = useState<VodStream[]>([]);
  const [vodLoading, setVodLoading] = useState(false);
  const [vodError, setVodError] = useState<string | null>(null);
  const [vodCategoryId, setVodCategoryId] = useState('');
  const [vodFocusedIdx, setVodFocusedIdx] = useState(0);
  const vodCacheRef = useRef<Record<string, VodStream[]>>({});

  // ─── Séries estado ─────────────────────────────────────────────────────────
  const [seriesCategories, setSeriesCategories] = useState<VodCategory[]>([]);
  const [seriesItems, setSeriesItems] = useState<Series[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [seriesCategoryId, setSeriesCategoryId] = useState('');
  const [seriesFocusedIdx, setSeriesFocusedIdx] = useState(0);
  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const seriesCacheRef = useRef<Record<string, Series[]>>({});

  // VOD player (filmes e episódios de séries reproduzidos em tela cheia)
  const [vodPlayback, setVodPlayback] = useState<VodPlaybackState | null>(null);
  const [vodHistory, setVodHistory] = useState<VodWatchEntry[]>(() => loadVodHistory());
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, boolean>>(() =>
    loadWatchedEpisodes(),
  );
  const [traktConfig, setTraktConfig] = useState<TraktConfig>(() => loadTraktConfig());
  const [traktSummary, setTraktSummary] = useState<TraktWatchedSummary | null>(null);
  const [syncingTrakt, setSyncingTrakt] = useState(false);
  const [lastTraktScrobble, setLastTraktScrobble] = useState<string>('');
  const [vodCacheTick, setVodCacheTick] = useState(0);
  const [seriesCacheTick, setSeriesCacheTick] = useState(0);
  const [selectedSeriesTraktId, setSelectedSeriesTraktId] = useState<number | null>(null);
  const lastTraktSyncRef = useRef<number>(0);
  const traktMarkedWatchedRef = useRef<Set<string>>(new Set());
  const syncTraktNowRef = useRef<(silent?: boolean) => Promise<void>>(async () => {});
  const updateTraktConfigRef = useRef<(next: TraktConfig) => void>(() => {});

  // ─── Live TV: navegação ────────────────────────────────────────────────────
  const [selectedGroup, setSelectedGroup] = useState<string>(() => loadLastGroup() || 'ALL');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [playingChannelId, setPlayingChannelId] = useState<string | null>(null);
  const [focusedColumn, setFocusedColumn] = useState<FocusColumn>('channels');
  const [toolbarIndex, setToolbarIndex] = useState<number>(0);
  const [focusedProgramIndex, setFocusedProgramIndex] = useState<number>(0);
  const [inspectedProgram, setInspectedProgram] = useState<EpgProgram | null>(null);

  // ─── UI ────────────────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<'guide' | 'fullscreen' | 'epg_overlay'>('guide');
  const [osdVisible, setOsdVisible] = useState(true);
  const [osdActionIndex, setOsdActionIndex] = useState(0);
  const [osdFocusZone, setOsdFocusZone] = useState<'actions' | 'recents'>('actions');
  const [osdRecentIndex, setOsdRecentIndex] = useState(0);
  const [activeModal, setActiveModal] = useState<ActiveModal>(() =>
    isSetupCompleted() ? 'none' : 'setup',
  );
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [streamMeta, setStreamMeta] = useState<StreamMeta | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [numericEntry, setNumericEntry] = useState('');

  const previewAnchorRef = useRef<HTMLDivElement | null>(null);
  const [previewRect, setPreviewRect] = useState<PreviewBoxRect | null>(null);
  const osdTimerRef = useRef<number | null>(null);
  const numericTimerRef = useRef<number | null>(null);
  const atRootScreenRef = useRef<boolean>(true);

  useEffect(() => {
    atRootScreenRef.current =
      activeModal === 'none' &&
      !selectedSeries &&
      !vodPlayback &&
      viewMode === 'guide' &&
      focusedColumn !== 'toolbar' &&
      appMode === 'live';
  }, [activeModal, selectedSeries, vodPlayback, viewMode, focusedColumn, appMode]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#090d16' }).catch(() => {});
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});

    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', () => {
      if (atRootScreenRef.current) {
        void CapApp.minimizeApp();
      } else {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
        );
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      void handle?.remove();
    };
  }, []);

  // Refs para auto-scroll da barra de grupos
  const groupsScrollRef = useRef<HTMLDivElement | null>(null);
  const selectedGroupRef = useRef<HTMLButtonElement | null>(null);

  // ─── Derivados ─────────────────────────────────────────────────────────────
  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || playlists[0],
    [playlists, activePlaylistId],
  );

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  // ─── Toast ────────────────────────────────────────────────────────────────
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    if (!loadingPlaylist && channels.length > 0) {
      saveLastGroup(selectedGroup);
    }
  }, [selectedGroup, loadingPlaylist, channels.length]);

  // ─── Auto-scroll grupos (Live, Filmes e Séries) ──────────────────────────
  useEffect(() => {
    if (focusedColumn === 'groups' && selectedGroupRef.current) {
      selectedGroupRef.current.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }, [selectedGroup, vodCategoryId, seriesCategoryId, appMode, focusedColumn]);

  // ─── Clock 15s ────────────────────────────────────────────────────────────
  useEffect(() => {
    notifyWebOSReady();
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // ─── Preview rect ────────────────────────────────────────────────────────
  useEffect(() => {
    if (viewMode !== 'guide' || appMode !== 'live') return;
    const el = previewAnchorRef.current;
    if (!el) return;
    const updateRect = () => {
      const r = el.getBoundingClientRect();
      setPreviewRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    updateRect();
    const ro = new ResizeObserver(updateRect);
    ro.observe(el);
    window.addEventListener('resize', updateRect);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateRect);
    };
  }, [viewMode, channels.length, appMode]);

  // ─── OSD timer ────────────────────────────────────────────────────────────
  const refreshOsdTimer = useCallback(() => {
    setOsdVisible(true);
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    osdTimerRef.current = window.setTimeout(() => setOsdVisible(false), 5000);
  }, []);

  useEffect(() => {
    if (viewMode === 'fullscreen') refreshOsdTimer();
    return () => {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    };
  }, [viewMode, refreshOsdTimer]);

  // ─── Foco automático em modal ─────────────────────────────────────────────
  useEffect(() => {
    if (activeModal === 'none' || activeModal === 'search' || activeModal === 'favorites') return;
    const t = window.setTimeout(() => {
      const target =
        document.querySelector<HTMLElement>('.modal-card [data-modal-autofocus="true"]') ||
        document.querySelector<HTMLElement>(
          '.modal-card .modal-toolbar button:not(:disabled), .modal-card input:not([type="hidden"]), .modal-card button:not(:disabled)',
        );
      target?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [activeModal]);

  // ─── Carregar lista Live ───────────────────────────────────────────────────
  const loadSource = useCallback(
    async (source: PlaylistSource) => {
      setLoadingPlaylist(true);
      setLoadingSourceName(source.name);
      setLoadingStage('Conectando ao servidor e carregando canais...');
      setPlaylistError(null);
      liveCacheRef.current = {};
      try {
        const res = await loadPlaylistAndEpg(source, settings, setLoadingStage);
        setChannels(res.channels);
        setEpgMap(res.epgMap);

        const lastObj = settings.autoPlayLastChannel ? loadLastChannel() : null;
        const lastId = loadLastChannelId();
        const savedGroup = loadLastGroup();

        if (res.liveCategories && res.liveCategories.length > 0 && res.initialGroupName) {
          setLiveCategories(res.liveCategories);
          liveCacheRef.current[res.initialGroupName] = res.channels;
          const savedGroupValid =
            savedGroup === 'FAV' ||
            savedGroup === 'RECENT' ||
            savedGroup === 'ALL' ||
            (savedGroup !== null &&
              res.liveCategories.some((c) => c.category_name === savedGroup));
          const lastCatExists =
            lastObj &&
            res.liveCategories.some((c) => c.category_name === lastObj.group);
          setSelectedGroup(
            savedGroupValid && savedGroup
              ? savedGroup
              : lastCatExists && lastObj
                ? lastObj.group
                : res.initialGroupName,
          );
        } else {
          setLiveCategories([]);
          const savedGroupValid =
            savedGroup === 'FAV' ||
            savedGroup === 'RECENT' ||
            savedGroup === 'ALL' ||
            (savedGroup !== null && res.channels.some((c) => c.group === savedGroup));
          setSelectedGroup(savedGroupValid && savedGroup ? savedGroup : 'ALL');
        }

        setPlaylists((prev) => {
          const updated = prev.map((p) =>
            p.id === source.id
              ? {
                  ...p,
                  channelCount: res.channels.length,
                  epgUrl: res.discoveredEpgUrl || p.epgUrl,
                  updatedAt: Date.now(),
                }
              : p,
          );
          savePlaylists(updated);
          return updated;
        });

        const initialChannel =
          (settings.autoPlayLastChannel &&
            (res.channels.find((c) => c.id === lastId) ||
              (lastObj && (!lastId || lastObj.id === lastId) ? lastObj : null))) ||
          res.channels[0] ||
          null;

        if (initialChannel) {
          setRestoredLastChannel(initialChannel);
          setSelectedChannelId(initialChannel.id);
          setPlayingChannelId(initialChannel.id);
          saveLastChannel(initialChannel);
        } else {
          setSelectedChannelId(null);
          setPlayingChannelId(null);
        }

        if (res.epgWarning) {
          showToast(`Lista carregada (${res.channels.length} canais). Aviso EPG: ${res.epgWarning}`);
        } else {
          showToast(`${source.name}: ${res.channels.length} canais carregados.`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao carregar playlist.';
        setPlaylistError(message);
        showToast(message);
      } finally {
        setLoadingPlaylist(false);
        setHasLoadedInitialPlaylist(true);
      }
    },
    [settings, showToast],
  );

  useEffect(() => {
    setVodCategories([]);
    setVodItems([]);
    setVodCategoryId('');
    setVodError(null);
    vodCacheRef.current = {};
    setSeriesCategories([]);
    setSeriesItems([]);
    setSeriesCategoryId('');
    setSeriesError(null);
    seriesCacheRef.current = {};
    if (activePlaylist) {
      setHasLoadedInitialPlaylist(false);
      loadSource(activePlaylist);
    } else {
      setHasLoadedInitialPlaylist(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlaylistId]);

  const ensureAllMovies = useCallback(
    async (source: PlaylistSource) => {
      if (source.type !== 'xtream') return;
      if (vodCacheRef.current['__ALL__']?.length) return;
      setVodLoading(true);
      try {
        let allMovies = await loadVodStreams(source, settings.corsProxy);
        if (allMovies.length === 0) {
          const cats =
            vodCategories.length > 0
              ? vodCategories
              : await loadVodCategories(source, settings.corsProxy);
          if (cats.length > 0 && vodCategories.length === 0) setVodCategories(cats);
          const collected: VodStream[] = [];
          for (let i = 0; i < cats.length; i += 5) {
            const batch = cats.slice(i, i + 5);
            const results = await Promise.all(
              batch.map(async (c) => {
                if (vodCacheRef.current[c.category_id]?.length) {
                  return vodCacheRef.current[c.category_id];
                }
                const res = await loadVodStreams(source, settings.corsProxy, c.category_id);
                if (res.length > 0) vodCacheRef.current[c.category_id] = res;
                return res;
              }),
            );
            collected.push(...results.flat());
            setVodCacheTick((t) => t + 1);
          }
          allMovies = collected;
        }
        if (allMovies.length > 0) {
          vodCacheRef.current['__ALL__'] = allMovies;
          setVodCacheTick((t) => t + 1);
        }
      } finally {
        setVodLoading(false);
      }
    },
    [settings.corsProxy, vodCategories],
  );

  // ─── Carregar VOD (filmes) sob demanda por categoria ───────────────────────
  const loadVodData = useCallback(
    async (source: PlaylistSource, requestedCatId?: string, forceRefresh = false) => {
      if (source.type !== 'xtream') {
        setVodError('VOD disponível apenas para listas Xtream Codes.');
        setVodItems([]);
        return;
      }
      if (requestedCatId === '__CONTINUE__' || requestedCatId === '__REWATCH__') {
        setVodCategoryId(requestedCatId);
        setVodError(null);
        if (traktConfig.accessToken && !vodCacheRef.current['__ALL__']?.length) {
          await ensureAllMovies(source);
        } else {
          setVodLoading(false);
        }
        return;
      }
      setVodLoading(true);
      setVodError(null);
      try {
        let cats = vodCategories;
        if (forceRefresh || cats.length === 0) {
          cats = await loadVodCategories(source, settings.corsProxy);
          setVodCategories(cats);
          if (forceRefresh) vodCacheRef.current = {};
        }

        const targetCatId = requestedCatId || cats[0]?.category_id || '';
        if (targetCatId !== vodCategoryId) {
          setVodCategoryId(targetCatId);
        }

        if (!targetCatId && cats.length === 0) {
          setVodItems([]);
          setVodError('Nenhuma categoria de filmes encontrada neste servidor.');
          return;
        }

        if (!forceRefresh && vodCacheRef.current[targetCatId]) {
          setVodItems(vodCacheRef.current[targetCatId]);
          return;
        }

        const items = await loadVodStreams(source, settings.corsProxy, targetCatId);
        vodCacheRef.current[targetCatId] = items;
        setVodItems(items);
      } catch {
        setVodError('Erro ao carregar filmes. Verifique a conexão com o servidor.');
        setVodItems([]);
      } finally {
        setVodLoading(false);
      }
    },
    [settings.corsProxy, vodCategories, vodCategoryId, traktConfig.accessToken, ensureAllMovies],
  );

  const ensureAllSeries = useCallback(
    async (source: PlaylistSource) => {
      if (source.type !== 'xtream') return;
      if (seriesCacheRef.current['__ALL__']?.length) return;
      setSeriesLoading(true);
      try {
        let allShows = await loadSeries(source, settings.corsProxy);
        if (allShows.length === 0) {
          const cats =
            seriesCategories.length > 0
              ? seriesCategories
              : await loadSeriesCategories(source, settings.corsProxy);
          if (cats.length > 0 && seriesCategories.length === 0) setSeriesCategories(cats);
          const collected: Series[] = [];
          for (let i = 0; i < cats.length; i += 5) {
            const batch = cats.slice(i, i + 5);
            const results = await Promise.all(
              batch.map(async (c) => {
                if (seriesCacheRef.current[c.category_id]?.length) {
                  return seriesCacheRef.current[c.category_id];
                }
                const res = await loadSeries(source, settings.corsProxy, c.category_id);
                if (res.length > 0) seriesCacheRef.current[c.category_id] = res;
                return res;
              }),
            );
            collected.push(...results.flat());
            setSeriesCacheTick((t) => t + 1);
          }
          allShows = collected;
        }
        if (allShows.length > 0) {
          seriesCacheRef.current['__ALL__'] = allShows;
          setSeriesCacheTick((t) => t + 1);
        }
      } finally {
        setSeriesLoading(false);
      }
    },
    [settings.corsProxy, seriesCategories],
  );

  // ─── Carregar Séries sob demanda por categoria ────────────────────────────
  const loadSeriesData = useCallback(
    async (source: PlaylistSource, requestedCatId?: string, forceRefresh = false) => {
      if (source.type !== 'xtream') {
        setSeriesError('Séries disponíveis apenas para listas Xtream Codes.');
        setSeriesItems([]);
        return;
      }
      if (requestedCatId === '__CONTINUE__' || requestedCatId === '__REWATCH__') {
        setSeriesCategoryId(requestedCatId);
        setSeriesError(null);
        if (traktConfig.accessToken && !seriesCacheRef.current['__ALL__']?.length) {
          await ensureAllSeries(source);
        } else {
          setSeriesLoading(false);
        }
        return;
      }
      setSeriesLoading(true);
      setSeriesError(null);
      try {
        let cats = seriesCategories;
        if (forceRefresh || cats.length === 0) {
          cats = await loadSeriesCategories(source, settings.corsProxy);
          setSeriesCategories(cats);
          if (forceRefresh) seriesCacheRef.current = {};
        }

        const targetCatId = requestedCatId || cats[0]?.category_id || '';
        if (targetCatId !== seriesCategoryId) {
          setSeriesCategoryId(targetCatId);
        }

        if (!targetCatId && cats.length === 0) {
          setSeriesItems([]);
          setSeriesError('Nenhuma categoria de séries encontrada neste servidor.');
          return;
        }

        if (!forceRefresh && seriesCacheRef.current[targetCatId]) {
          setSeriesItems(seriesCacheRef.current[targetCatId]);
          return;
        }

        const items = await loadSeries(source, settings.corsProxy, targetCatId);
        seriesCacheRef.current[targetCatId] = items;
        setSeriesItems(items);
      } catch {
        setSeriesError('Erro ao carregar séries. Verifique a conexão com o servidor.');
        setSeriesItems([]);
      } finally {
        setSeriesLoading(false);
      }
    },
    [settings.corsProxy, seriesCategories, seriesCategoryId, traktConfig.accessToken],
  );

  // Disparar carregamento ao trocar de modo
  useEffect(() => {
    if (!activePlaylist) return;
    if (appMode === 'movies') {
      loadVodData(activePlaylist, vodCategoryId);
    } else if (appMode === 'series') {
      loadSeriesData(activePlaylist, seriesCategoryId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMode]);

  // ─── Carregamento sob demanda de categoria ao vivo (Xtream) ──────────────
  useEffect(() => {
    if (
      !activePlaylist ||
      activePlaylist.type !== 'xtream' ||
      liveCategories.length === 0 ||
      selectedGroup === 'ALL' ||
      selectedGroup === 'FAV' ||
      selectedGroup === 'RECENT'
    ) {
      return;
    }

    if (liveCacheRef.current[selectedGroup]) {
      return;
    }

    const cat = liveCategories.find((c) => c.category_name === selectedGroup);
    if (!cat) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingLiveGroup(true);
      try {
        const loaded = await loadXtreamChannelsByCategory(
          activePlaylist,
          cat.category_id,
          cat.category_name,
          settings.corsProxy,
        );
        if (cancelled) return;
        liveCacheRef.current[selectedGroup] = loaded;
        setChannels((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const additions = loaded.filter((c) => !existingIds.has(c.id));
          return additions.length ? [...prev, ...additions] : prev;
        });
      } catch {
        if (!cancelled) {
          showToast(`Erro ao carregar categoria "${selectedGroup}".`);
        }
      } finally {
        if (!cancelled) setLoadingLiveGroup(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activePlaylist, liveCategories, selectedGroup, settings.corsProxy, showToast]);

  const favoriteChannelsOrdered = useMemo(() => {
    const byId = new Map<string, Channel>();
    for (const ch of favoriteChannels) byId.set(ch.id, ch);
    for (const ch of channels) {
      if (favoritesSet.has(ch.id)) byId.set(ch.id, ch);
    }
    return favorites
      .map((id) => byId.get(id))
      .filter((ch): ch is Channel => Boolean(ch));
  }, [channels, favoriteChannels, favorites, favoritesSet]);

  // ─── Live TV: grupos e canais ─────────────────────────────────────────────
  const groups = useMemo<CategoryGroup[]>(() => {
    const favCount = favoriteChannelsOrdered.length;
    const recentCount = channels.filter((c) => recents.includes(c.id)).length;

    if (liveCategories.length > 0) {
      const list: CategoryGroup[] = [
        { name: 'Favoritos', count: favCount, kind: 'favorites' },
        { name: 'Recentes', count: recentCount, kind: 'recent' },
      ];
      for (const cat of liveCategories) {
        const cached = liveCacheRef.current[cat.category_name];
        list.push({
          name: cat.category_name,
          count: cached ? cached.length : -1,
          kind: 'group',
        });
      }
      return list;
    }

    const groupCounts = new Map<string, number>();
    for (const ch of channels) {
      groupCounts.set(ch.group, (groupCounts.get(ch.group) || 0) + 1);
    }

    const list: CategoryGroup[] = [
      { name: 'Todos os Canais', count: channels.length, kind: 'all' },
      { name: 'Favoritos', count: favCount, kind: 'favorites' },
      { name: 'Recentes', count: recentCount, kind: 'recent' },
    ];
    for (const [name, count] of groupCounts.entries()) {
      list.push({ name, count, kind: 'group' });
    }
    return list;
  }, [channels, favoriteChannelsOrdered.length, recents, liveCategories]);

  const filteredChannels = useMemo(() => {
    if (selectedGroup === 'ALL') return channels;
    if (selectedGroup === 'FAV') {
      return favoriteChannelsOrdered;
    }
    if (selectedGroup === 'RECENT') {
      const order = new Map(recents.map((id, idx) => [id, idx]));
      return channels
        .filter((c) => order.has(c.id))
        .sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
    }
    return channels.filter((c) => c.group === selectedGroup);
  }, [channels, selectedGroup, favoriteChannelsOrdered, recents]);

  const recentChannelsTop6 = useMemo(() => {
    const byId = new Map<string, Channel>();
    for (const ch of recentChannels) byId.set(ch.id, ch);
    for (const ch of channels) byId.set(ch.id, ch);
    return recents
      .map((id) => byId.get(id))
      .filter((ch): ch is Channel => Boolean(ch))
      .slice(0, 6);
  }, [channels, recentChannels, recents]);

  const selectedChannel = useMemo(
    () =>
      channels.find((c) => c.id === selectedChannelId) ||
      favoriteChannelsOrdered.find((c) => c.id === selectedChannelId) ||
      (restoredLastChannel?.id === selectedChannelId ? restoredLastChannel : null) ||
      filteredChannels[0] ||
      null,
    [channels, favoriteChannelsOrdered, restoredLastChannel, selectedChannelId, filteredChannels],
  );

  const playingChannel = useMemo(
    () =>
      channels.find((c) => c.id === playingChannelId) ||
      favoriteChannelsOrdered.find((c) => c.id === playingChannelId) ||
      (restoredLastChannel?.id === playingChannelId ? restoredLastChannel : null) ||
      null,
    [channels, favoriteChannelsOrdered, restoredLastChannel, playingChannelId],
  );

  const tuneChannel = useCallback(
    (channel: Channel, openFullscreen = false) => {
      setRestoredLastChannel(channel);
      setSelectedChannelId(channel.id);
      setPlayingChannelId(channel.id);
      setPaused(false);
      saveLastChannel(channel);
      setRecents((prev) => {
        const next = [channel.id, ...prev.filter((id) => id !== channel.id)].slice(0, 25);
        saveRecents(next);
        return next;
      });
      setRecentChannels((prev) => {
        const next = [channel, ...prev.filter((c) => c.id !== channel.id)].slice(0, 25);
        saveRecentChannels(next);
        return next;
      });
      if (openFullscreen) {
        setViewMode('fullscreen');
        refreshOsdTimer();
      }
    },
    [refreshOsdTimer],
  );

  const handleActivateChannel = useCallback(
    (channel: Channel) => {
      if (playingChannelId === channel.id && settings.defaultFullscreenOnSelect) {
        setViewMode('fullscreen');
        refreshOsdTimer();
      } else {
        tuneChannel(channel, !settings.defaultFullscreenOnSelect);
      }
    },
    [playingChannelId, settings.defaultFullscreenOnSelect, tuneChannel, refreshOsdTimer],
  );

  const toggleFavorite = useCallback(
    (channelId: string) => {
      const ch =
        channels.find((c) => c.id === channelId) ||
        favoriteChannels.find((c) => c.id === channelId);
      setFavorites((prev) => {
        const exists = prev.includes(channelId);
        const next = exists ? prev.filter((id) => id !== channelId) : [...prev, channelId];
        saveFavorites(next);
        setFavoriteChannels((prevObjs) => {
          const nextObjs = exists
            ? prevObjs.filter((c) => c.id !== channelId)
            : ch
            ? [...prevObjs.filter((c) => c.id !== channelId), ch]
            : prevObjs;
          saveFavoriteChannels(nextObjs);
          return nextObjs;
        });
        if (ch) {
          showToast(
            exists ? `${ch.name} removido dos Favoritos.` : `${ch.name} salvo nos Favoritos. ⭐`,
          );
        }
        return next;
      });
    },
    [channels, favoriteChannels, showToast],
  );

  const zapRelativeChannel = useCallback(
    (delta: 1 | -1) => {
      const pool = filteredChannels.length ? filteredChannels : channels;
      if (!pool.length) return;
      const currentIdx = pool.findIndex((c) => c.id === playingChannelId);
      const nextIdx = currentIdx === -1 ? 0 : (currentIdx + delta + pool.length) % pool.length;
      tuneChannel(pool[nextIdx], viewMode === 'fullscreen');
    },
    [filteredChannels, channels, playingChannelId, tuneChannel, viewMode],
  );

  const getGroupKey = (g: CategoryGroup) => {
    if (g.kind === 'all') return 'ALL';
    if (g.kind === 'favorites') return 'FAV';
    if (g.kind === 'recent') return 'RECENT';
    return g.name;
  };

  const handleImportLocalM3U = useCallback(
    (name: string, content: string) => {
      const parsed = parseM3U(content);
      if (!parsed.channels.length) {
        showToast('Nenhum canal válido encontrado no arquivo M3U.');
        return;
      }
      const localSource: PlaylistSource = {
        id: `local-${Date.now()}`,
        name: `${name} (Local)`,
        type: 'm3u',
        url: 'local://imported-file',
        channelCount: parsed.channels.length,
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => {
        const withoutDemo = prev.filter((p) => p.type !== 'demo');
        const next = [localSource, ...withoutDemo];
        savePlaylists(next);
        return next;
      });
      setActivePlaylistId(localSource.id);
      saveActivePlaylistId(localSource.id);
      setLiveCategories([]);
      liveCacheRef.current = {};
      setChannels(parsed.channels);
      setEpgMap({});
      setSelectedGroup('ALL');
      setSelectedChannelId(parsed.channels[0].id);
      setPlayingChannelId(parsed.channels[0].id);
      setActiveModal('none');
      showToast(`Arquivo local carregado: ${parsed.channels.length} canais.`);
    },
    [showToast],
  );

  // ─── VOD player: reproduzir filme/episódio em tela cheia ──────────────────
  const playVod = useCallback((playback: VodPlaybackState) => {
    setSelectedSeries(null);
    setVodPlayback(playback);
    setViewMode('fullscreen');
  }, []);

  const handleSelectVodEpisodeIndex = useCallback((index: number) => {
    setVodPlayback((prev) => {
      if (!prev || !prev.episodes || !prev.episodes[index]) return prev;
      const chosen = prev.episodes[index];
      return {
        ...prev,
        url: chosen.url,
        title: `${prev.seriesName ?? ''} — T${prev.seasonNumber ?? 1} E${chosen.episodeNum}${
          chosen.title ? `: ${chosen.title}` : ''
        }`,
        poster: chosen.poster ?? prev.poster,
        currentEpisodeIndex: index,
      };
    });
  }, []);

  const handleSaveVodProgress = useCallback(
    (
      currentTime: number,
      duration: number,
      completed: boolean,
      episodeCompleted?: boolean,
    ) => {
      if (!vodPlayback) return;

      if (
        episodeCompleted &&
        vodPlayback.kind === 'series' &&
        vodPlayback.episodes
      ) {
        const ep = vodPlayback.episodes[vodPlayback.currentEpisodeIndex ?? 0];
        if (ep) {
          const epId = String(ep.id);
          setWatchedEpisodes((prev) => {
            if (prev[epId]) return prev;
            const next = { ...prev, [epId]: true };
            saveWatchedEpisodes(next);
            return next;
          });
        }
      }

      const isCompletedNow =
        (vodPlayback.kind === 'series' && Boolean(episodeCompleted)) ||
        (vodPlayback.kind === 'movie' && completed);
      if (isCompletedNow && traktConfig.accessToken) {
        const ep = vodPlayback.episodes?.[vodPlayback.currentEpisodeIndex ?? 0];
        const markKey =
          vodPlayback.kind === 'series'
            ? `ep:${vodPlayback.itemId ?? vodPlayback.seriesName ?? vodPlayback.title}:S${vodPlayback.seasonNumber ?? 1}E${ep?.episodeNum ?? vodPlayback.currentEpisodeIndex ?? 0}`
            : `movie:${vodPlayback.itemId ?? vodPlayback.title}`;
        if (!traktMarkedWatchedRef.current.has(markKey)) {
          traktMarkedWatchedRef.current.add(markKey);
          void markTraktWatched(traktConfig, vodPlayback, updateTraktConfigRef.current).then(
            (res) => {
              setLastTraktScrobble(res.message);
              if (res.ok) {
                window.setTimeout(() => {
                  void syncTraktNowRef.current(true);
                }, 1000);
              }
            },
          );
        }
      }

      if (!vodPlayback.itemId) return;
      const key = `${vodPlayback.kind}-${vodPlayback.itemId}`;
      const entry: VodWatchEntry = {
        key,
        kind: vodPlayback.kind,
        id: vodPlayback.itemId,
        name: vodPlayback.seriesName || vodPlayback.title,
        poster: vodPlayback.poster,
        rating: vodPlayback.rating,
        year: vodPlayback.year,
        containerExtension: vodPlayback.containerExtension,
        currentTime,
        duration,
        completed,
        seasonNumber: vodPlayback.seasonNumber,
        episodeIndex: vodPlayback.currentEpisodeIndex,
        updatedAt: Date.now(),
      };
      setVodHistory((prev) => {
        const next = [entry, ...prev.filter((h) => h.key !== key)].slice(0, 100);
        saveVodHistory(next);
        return next;
      });
    },
    [vodPlayback, traktConfig],
  );

  // Categorias especiais "Continuar Assistindo" e "Ver Novamente" para Filmes e Séries
  const vodDisplayCategories = useMemo<VodCategory[]>(
    () => [
      { category_id: '__CONTINUE__', category_name: 'Continuar Assistindo' },
      { category_id: '__REWATCH__', category_name: 'Ver Novamente' },
      ...vodCategories,
    ],
    [vodCategories],
  );

  const seriesDisplayCategories = useMemo<VodCategory[]>(
    () => [
      { category_id: '__CONTINUE__', category_name: 'Continuar Assistindo' },
      { category_id: '__REWATCH__', category_name: 'Ver Novamente' },
      ...seriesCategories,
    ],
    [seriesCategories],
  );

  const isSubtitledVariant = (name: string) =>
    /(\[(?:leg|l)\]|\((?:leg|l)\)|\b(?:leg|legendado)\b)/i.test(name);

  const displayedVodItems = useMemo<VodStream[]>(() => {
    if (vodCategoryId === '__CONTINUE__' || vodCategoryId === '__REWATCH__') {
      const wantCompleted = vodCategoryId === '__REWATCH__';
      const localList: VodStream[] = vodHistory
        .filter((h) => h.kind === 'movie' && h.completed === wantCompleted)
        .map((h) => ({
          stream_id: h.id,
          name: h.name,
          stream_icon: h.poster,
          rating: h.rating,
          year: h.year,
          container_extension: h.containerExtension,
        }));
      if (!traktSummary) return localList;

      const seenIds = new Set(localList.map((m) => m.stream_id));
      const seenTitles = new Set(localList.map((m) => normalizeMediaTitle(m.name)));
      const pool = vodCacheRef.current['__ALL__']?.length
        ? vodCacheRef.current['__ALL__']
        : Object.values(vodCacheRef.current).flat();
      const bestByTitle = new Map<string, VodStream>();
      for (const m of pool) {
        if (seenIds.has(m.stream_id)) continue;
        const key = normalizeMediaTitle(m.name);
        if (!key || seenTitles.has(key)) continue;
        const traktId = getCachedTraktId('movie', m.name);
        const match = wantCompleted
          ? traktSummary.watchedMovies.has(key) ||
            (traktId !== undefined && traktSummary.watchedMovieIds.has(traktId))
          : traktSummary.inProgressMovies[key] !== undefined ||
            (traktId !== undefined && traktSummary.inProgressMovieIds[traktId] !== undefined);
        if (match) {
          const prev = bestByTitle.get(key);
          if (!prev || (isSubtitledVariant(prev.name) && !isSubtitledVariant(m.name))) {
            bestByTitle.set(key, m);
          }
        }
      }
      return [...localList, ...bestByTitle.values()];
    }
    return vodItems;
  }, [vodCategoryId, vodHistory, vodItems, traktSummary, vodCacheTick]);

  const displayedSeriesItems = useMemo<Series[]>(() => {
    if (seriesCategoryId === '__CONTINUE__' || seriesCategoryId === '__REWATCH__') {
      const wantCompleted = seriesCategoryId === '__REWATCH__';
      const localList: Series[] = vodHistory
        .filter((h) => h.kind === 'series' && h.completed === wantCompleted)
        .map((h) => ({
          series_id: h.id,
          name: h.name,
          cover: h.poster,
          rating: h.rating,
          release_date: h.year ? String(h.year) : undefined,
        }));
      if (!traktSummary) return localList;

      const seenIds = new Set(localList.map((s) => s.series_id));
      const seenTitles = new Set(localList.map((s) => normalizeMediaTitle(s.name)));
      const pool = seriesCacheRef.current['__ALL__']?.length
        ? seriesCacheRef.current['__ALL__']
        : Object.values(seriesCacheRef.current).flat();
      const bestByTitle = new Map<string, Series>();
      for (const s of pool) {
        if (seenIds.has(s.series_id)) continue;
        const key = normalizeMediaTitle(s.name);
        if (!key || seenTitles.has(key)) continue;
        const traktId = getCachedTraktId('show', s.name);
        const hasWatched =
          (traktSummary.watchedEpisodesByShow[key]?.size ?? 0) > 0 ||
          (traktId !== undefined &&
            (traktSummary.watchedEpisodesByShowId[traktId]?.size ?? 0) > 0);
        const hasInProgress =
          traktSummary.inProgressShows[key] !== undefined ||
          (traktId !== undefined && traktSummary.inProgressShowIds[traktId] !== undefined);
        const match = wantCompleted ? hasWatched : hasInProgress || hasWatched;
        if (match) {
          const prev = bestByTitle.get(key);
          if (!prev || (isSubtitledVariant(prev.name) && !isSubtitledVariant(s.name))) {
            bestByTitle.set(key, s);
          }
        }
      }
      return [...localList, ...bestByTitle.values()];
    }
    return seriesItems;
  }, [seriesCategoryId, vodHistory, seriesItems, traktSummary, seriesCacheTick]);

  // ─── Tecla BACK para sair do player VOD ───────────────────────────────────
  const stopVod = useCallback(() => {
    setVodPlayback(null);
    setViewMode('guide');
  }, []);

  // ─── Trakt.tv: sincronização e scrobble ─────────────────────────────────
  const updateTraktConfig = useCallback((next: TraktConfig) => {
    setTraktConfig(next);
    saveTraktConfig(next);
  }, []);
  updateTraktConfigRef.current = updateTraktConfig;

  const syncTraktNow = useCallback(
    async (silent = false) => {
      if (!traktConfig.accessToken) return;
      lastTraktSyncRef.current = Date.now();
      setSyncingTrakt(true);
      try {
        const summary = await fetchTraktWatchedSummary(traktConfig, updateTraktConfig);
        if (summary) {
          setTraktSummary(summary);
          if (!silent) showToast('Histórico sincronizado com o Trakt.tv!');
        }
      } catch {
        if (!silent) showToast('Não foi possível sincronizar com o Trakt.tv.');
      } finally {
        setSyncingTrakt(false);
      }
    },
    [traktConfig, updateTraktConfig, showToast],
  );
  syncTraktNowRef.current = syncTraktNow;

  useEffect(() => {
    if (traktConfig.accessToken) {
      syncTraktNow(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [traktConfig.accessToken]);

  useEffect(() => {
    if (!traktConfig.accessToken) return;
    const maybeSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastTraktSyncRef.current > 15_000) {
        syncTraktNow(true);
      }
    };
    window.addEventListener('focus', maybeSync);
    document.addEventListener('visibilitychange', maybeSync);
    return () => {
      window.removeEventListener('focus', maybeSync);
      document.removeEventListener('visibilitychange', maybeSync);
    };
  }, [traktConfig.accessToken, syncTraktNow]);

  useEffect(() => {
    if (
      traktConfig.accessToken &&
      (appMode === 'movies' || appMode === 'series') &&
      Date.now() - lastTraktSyncRef.current > 15_000
    ) {
      syncTraktNow(true);
    }
  }, [appMode, traktConfig.accessToken, syncTraktNow]);

  useEffect(() => {
    if (!selectedSeries || !traktConfig.clientId) {
      setSelectedSeriesTraktId(null);
      return;
    }
    const cached = getCachedTraktId('show', selectedSeries.name);
    if (cached) {
      setSelectedSeriesTraktId(cached);
      return;
    }
    let cancelled = false;
    void resolveTraktId('show', selectedSeries.name, traktConfig.clientId).then((id) => {
      if (!cancelled) setSelectedSeriesTraktId(id);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSeries, traktConfig.clientId]);

  const handleVodScrobble = useCallback(
    (action: 'start' | 'pause' | 'stop', progressPct: number) => {
      if (!vodPlayback || !traktConfig.accessToken) return;
      void scrobbleTrakt(traktConfig, action, vodPlayback, progressPct, updateTraktConfig).then(
        (res) => {
          setLastTraktScrobble(res.message);
          if (res.ok && (action === 'stop' || action === 'pause')) {
            window.setTimeout(() => {
              syncTraktNow(true);
            }, 1200);
          }
        },
      );
    },
    [traktConfig, updateTraktConfig, vodPlayback, syncTraktNow],
  );

  // ─── Setup Wizard & Reset de Fábrica ──────────────────────────────────────
  const handleCompleteSetup = useCallback(
    (playlist: PlaylistSource | null) => {
      markSetupCompleted();
      if (playlist) {
        setPlaylists((prev) => {
          const withoutDemo = prev.filter((p) => p.type !== 'demo');
          const next = [playlist, ...withoutDemo];
          savePlaylists(next);
          return next;
        });
        setActivePlaylistId(playlist.id);
        saveActivePlaylistId(playlist.id);
      }
      setActiveModal('none');
    },
    [],
  );

  const handleFactoryReset = useCallback(() => {
    factoryResetApp();
    liveCacheRef.current = {};
    vodCacheRef.current = {};
    seriesCacheRef.current = {};
    setLiveCategories([]);
    setVodCategories([]);
    setVodItems([]);
    setVodCategoryId('');
    setVodError(null);
    setSeriesCategories([]);
    setSeriesItems([]);
    setSeriesCategoryId('');
    setSeriesError(null);
    setSelectedSeries(null);
    setVodPlayback(null);

    setPlaylists([DEFAULT_DEMO_PLAYLIST]);
    setActivePlaylistId(DEFAULT_DEMO_PLAYLIST.id);
    setSettings(DEFAULT_SETTINGS);
    setFavorites([]);
    setFavoriteChannels([]);
    setRestoredLastChannel(null);
    setRecents([]);
    setRecentChannels([]);
    setVodHistory([]);
    setWatchedEpisodes({});
    setTraktConfig({ clientId: '', clientSecret: '' });
    setTraktSummary(null);
    setSelectedGroup('ALL');
    setAppMode('live');
    setViewMode('guide');
    setFocusedColumn('channels');
    setActiveModal('setup');
    showToast('App restaurado para o padrão de fábrica.');
  }, [showToast]);

  // ─── Deep-link webOS (webOSLaunch / webOSRelaunch / launchParams) ────────
  useEffect(() => {
    return subscribeWebOSDeepLink((params) => {
      setPendingDeepLink(params);
    });
  }, []);

  useEffect(() => {
    if (!pendingDeepLink) return;
    if (activeModal === 'setup') return;

    // Se o deep-link pedir uma playlist específica diferente da ativa, troca primeiro
    if (pendingDeepLink.playlistId && pendingDeepLink.playlistId !== activePlaylistId) {
      const targetPl = playlists.find((p) => p.id === pendingDeepLink.playlistId);
      if (targetPl) {
        setPendingDeepLink((prev) => {
          if (!prev) return null;
          const { playlistId: _ignored, ...rest } = prev;
          return rest;
        });
        setActivePlaylistId(targetPl.id);
        saveActivePlaylistId(targetPl.id);
        return;
      }
    }

    if (loadingPlaylist || !hasLoadedInitialPlaylist) return;

    const params = pendingDeepLink;
    setPendingDeepLink(null);

    let cancelled = false;

    const findChannelInPool = (pool: Channel[]): Channel | null => {
      if (params.channelId) {
        const rawId = params.channelId.trim();
        const byId = pool.find(
          (c) => c.id === rawId || c.id === `xt-${rawId}` || c.tvgId === rawId,
        );
        if (byId) return byId;
      }
      if (params.channelNumber) {
        const byNum = pool.find((c) => c.number === params.channelNumber);
        if (byNum) return byNum;
      }
      if (params.channelName) {
        const q = params.channelName.trim().toLowerCase();
        const exact = pool.find((c) => c.name.toLowerCase() === q);
        if (exact) return exact;
        const partial = pool.find((c) => c.name.toLowerCase().includes(q));
        if (partial) return partial;
      }
      return null;
    };

    const run = async () => {
      setVodPlayback(null);
      setSelectedSeries(null);
      setActiveModal('none');

      const openFullscreen = params.fullscreen !== false;

      // 1) Reprodução direta por URL de stream
      if (params.streamUrl) {
        const directChannel: Channel = {
          id: params.channelId || `deeplink-${Date.now()}`,
          number: params.channelNumber || 0,
          name: params.title || params.channelName || 'Transmissão Direta',
          url: params.streamUrl,
          logo: params.logo,
          group: params.group || 'Deep-Link',
          streamType: 'auto',
        };
        setAppMode('live');
        tuneChannel(directChannel, openFullscreen);
        showToast(`Abrindo ${directChannel.name}`);
        return;
      }

      // 2) Retomar último canal assistido
      if (params.action === 'last') {
        setAppMode('live');
        const target =
          loadLastChannel() ||
          restoredLastChannel ||
          recentChannelsTop6[0] ||
          channels[0] ||
          null;
        if (target) {
          if (
            target.group &&
            (liveCategories.length === 0 ||
              liveCategories.some((c) => c.category_name === target.group))
          ) {
            setSelectedGroup(target.group);
          }
          tuneChannel(target, openFullscreen);
          showToast(`Retomando ${target.name}`);
        } else {
          showToast('Nenhum canal recente encontrado para retomar.');
        }
        return;
      }

      // 3) Troca direta de modo (Filmes / Séries) quando não há alvo de canal ao vivo
      const hasChannelQuery = Boolean(
        params.channelId || params.channelNumber || params.channelName,
      );
      if ((params.mode === 'movies' || params.mode === 'series') && !hasChannelQuery) {
        setViewMode('guide');
        setAppMode(params.mode);
        setFocusedColumn('groups');
        return;
      }

      // 4) Busca de canal específico ou grupo em TV ao Vivo
      setAppMode('live');

      const seen = new Set<string>();
      const basePool: Channel[] = [];
      for (const ch of [
        ...channels,
        ...favoriteChannelsOrdered,
        ...recentChannels,
        ...(restoredLastChannel ? [restoredLastChannel] : []),
      ]) {
        if (!seen.has(ch.id)) {
          seen.add(ch.id);
          basePool.push(ch);
        }
      }

      let matched = hasChannelQuery ? findChannelInPool(basePool) : null;

      // Em listas Xtream sob demanda, busca na categoria pedida ou na lista completa
      if (!matched && hasChannelQuery && activePlaylist?.type === 'xtream') {
        try {
          if (params.group && liveCategories.length > 0) {
            const cat = liveCategories.find(
              (c) => c.category_name.toLowerCase() === params.group!.toLowerCase(),
            );
            if (cat) {
              const catChannels = await loadXtreamChannelsByCategory(
                activePlaylist,
                cat.category_id,
                cat.category_name,
                settings.corsProxy,
              );
              if (cancelled) return;
              liveCacheRef.current[cat.category_name] = catChannels;
              setChannels((prev) => {
                const existing = new Set(prev.map((c) => c.id));
                const additions = catChannels.filter((c) => !existing.has(c.id));
                return additions.length ? [...prev, ...additions] : prev;
              });
              matched = findChannelInPool(catChannels);
            }
          }

          if (!matched) {
            const allRes = await loadXtreamChannels(activePlaylist, settings.corsProxy);
            if (cancelled) return;
            matched = findChannelInPool(allRes.channels);
            if (matched) {
              const found = matched;
              setChannels((prev) =>
                prev.some((c) => c.id === found.id) ? prev : [...prev, found],
              );
            }
          }
        } catch {
          // Ignora falha de fallback
        }
      }

      if (cancelled) return;

      if (matched) {
        if (params.group) {
          const upper = params.group.toUpperCase();
          if (upper === 'FAV' || upper === 'RECENT' || upper === 'ALL') {
            setSelectedGroup(upper);
          } else {
            const grpMatch = groups.find(
              (g) => g.name.toLowerCase() === params.group!.toLowerCase(),
            );
            setSelectedGroup(grpMatch ? getGroupKey(grpMatch) : matched.group);
          }
        } else if (
          matched.group &&
          (liveCategories.length === 0 ||
            liveCategories.some((c) => c.category_name === matched!.group))
        ) {
          setSelectedGroup(matched.group);
        }
        tuneChannel(matched, openFullscreen);
        showToast(`Deep-link: ${matched.name}`);
        return;
      }

      // Se informou apenas grupo/categoria
      if (params.group) {
        const upper = params.group.toUpperCase();
        if (upper === 'FAV' || upper === 'RECENT' || upper === 'ALL') {
          setSelectedGroup(upper);
        } else {
          const grpMatch = groups.find(
            (g) => g.name.toLowerCase() === params.group!.toLowerCase(),
          );
          if (grpMatch) setSelectedGroup(getGroupKey(grpMatch));
        }
        setViewMode('guide');
        setFocusedColumn('channels');
        return;
      }

      if (hasChannelQuery) {
        showToast('Canal do deep-link não encontrado na lista ativa.');
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [
    activeModal,
    activePlaylist,
    activePlaylistId,
    channels,
    favoriteChannelsOrdered,
    groups,
    hasLoadedInitialPlaylist,
    liveCategories,
    loadingPlaylist,
    pendingDeepLink,
    playlists,
    recentChannels,
    recentChannelsTop6,
    restoredLastChannel,
    settings.corsProxy,
    showToast,
    tuneChannel,
  ]);

  // ─── Toolbar oculta retrátil (canto esquerdo) ─────────────────────────────
  const openToolbar = useCallback(() => {
    const defaultIdx = appMode === 'live' ? 0 : appMode === 'movies' ? 1 : 2;
    setToolbarIndex(defaultIdx);
    setFocusedColumn('toolbar');
  }, [appMode]);

  const activateToolbarItem = useCallback(
    (idx: number) => {
      setToolbarIndex(idx);
      if (idx === 0) {
        setAppMode('live');
        setFocusedColumn('groups');
      } else if (idx === 1) {
        setViewMode('guide');
        setAppMode('movies');
        setFocusedColumn('groups');
        if (activePlaylist) loadVodData(activePlaylist, vodCategoryId);
      } else if (idx === 2) {
        setViewMode('guide');
        setAppMode('series');
        setFocusedColumn('groups');
        if (activePlaylist) loadSeriesData(activePlaylist, seriesCategoryId);
      } else if (idx === 3) {
        setFocusedColumn('groups');
        setActiveModal('playlists');
      } else if (idx === 4) {
        setFocusedColumn('groups');
        setActiveModal('search');
      } else if (idx === 5) {
        setFocusedColumn('groups');
        setActiveModal('settings');
      }
    },
    [activePlaylist, loadSeriesData, loadVodData, seriesCategoryId, vodCategoryId],
  );

  // ─── Navegação por teclado / controle remoto ──────────────────────────────
  // (os modos VOD delegam para VodBrowser e SeriesDetailModal, que têm seus próprios handlers)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTypingInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      // ── VOD player fullscreen (VodPlayerOverlay trata tudo via capture) ───
      if (vodPlayback && viewMode === 'fullscreen') {
        return;
      }

      // ── Modal aberto ─────────────────────────────────────────────────────
      if (activeModal !== 'none') {
        if (
          activeModal !== 'setup' &&
          (e.keyCode === WEBOS_KEYS.BACK || e.key === 'Escape' || (isBackKey(e) && !isTypingInput))
        ) {
          e.preventDefault();
          setActiveModal('none');
          return;
        }
        const modalEl = document.querySelector('.modal-card');
        if (
          modalEl &&
          (isDownKey(e) || isUpKey(e) || (!isTypingInput && (isRightKey(e) || isLeftKey(e))))
        ) {
          if (tag === 'SELECT' && (isDownKey(e) || isUpKey(e))) return;
          const focusables = Array.from(
            modalEl.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not([type="hidden"]):not(:disabled), select:not(:disabled), label.file-upload-btn',
            ),
          ).filter((el) => el.offsetParent !== null);
          if (focusables.length > 0) {
            e.preventDefault();
            const currentIdx = focusables.indexOf(document.activeElement as HTMLElement);
            const delta = isDownKey(e) || isRightKey(e) ? 1 : -1;
            const nextIdx =
              currentIdx === -1 ? 0 : (currentIdx + delta + focusables.length) % focusables.length;
            focusables[nextIdx].focus();
            focusables[nextIdx].scrollIntoView({ block: 'nearest' });
          }
        } else if (isEnterKey(e)) {
          const activeEl = document.activeElement as HTMLElement | null;
          if (activeEl?.tagName === 'INPUT' && (activeEl as HTMLInputElement).type === 'checkbox') {
            e.preventDefault();
            activeEl.click();
          } else if (activeEl?.classList.contains('file-upload-btn')) {
            e.preventDefault();
            activeEl.click();
          }
        }
        return;
      }

      // ── Série detalhe aberto ──────────────────────────────────────────────
      if (selectedSeries) return; // SeriesDetailModal tem seu próprio handler

      if (isTypingInput) return;

      // ── Teclas coloridas (válidas em todos os modos) ───────────────────────
      if (e.keyCode === WEBOS_KEYS.RED || e.key === 'ColorF0Red') {
        if (activePlaylist && appMode === 'live') {
          e.preventDefault();
          loadSource(activePlaylist);
        } else if (appMode === 'movies' && activePlaylist) {
          e.preventDefault();
          loadVodData(activePlaylist, vodCategoryId || undefined, true);
        } else if (appMode === 'series' && activePlaylist) {
          e.preventDefault();
          loadSeriesData(activePlaylist, seriesCategoryId || undefined, true);
        }
        return;
      }
      if (e.keyCode === WEBOS_KEYS.GREEN || e.key === 'ColorF1Green') {
        e.preventDefault();
        setActiveModal('search');
        return;
      }
      if (e.keyCode === WEBOS_KEYS.YELLOW || e.key === 'ColorF2Yellow') {
        if (appMode === 'live') {
          const targetChannel = viewMode === 'fullscreen' ? playingChannel : selectedChannel;
          if (targetChannel) {
            e.preventDefault();
            toggleFavorite(targetChannel.id);
            if (viewMode === 'fullscreen') refreshOsdTimer();
          }
        }
        return;
      }
      if (e.keyCode === WEBOS_KEYS.BLUE || e.key === 'ColorF3Blue') {
        e.preventDefault();
        setActiveModal('playlists');
        return;
      }

      // ─── Modos VOD: navegação entre toolbar, sidebar de categorias e grid ──
      if (appMode === 'movies' || appMode === 'series') {
        if (e.keyCode === WEBOS_KEYS.MENU) {
          e.preventDefault();
          openToolbar();
          return;
        }
        if (focusedColumn === 'toolbar') {
          if (isUpKey(e)) {
            e.preventDefault();
            setToolbarIndex((i) => Math.max(0, i - 1));
          } else if (isDownKey(e)) {
            e.preventDefault();
            setToolbarIndex((i) => Math.min(5, i + 1));
          } else if (isRightKey(e) || isBackKey(e)) {
            e.preventDefault();
            setFocusedColumn('groups');
          } else if (isLeftKey(e)) {
            e.preventDefault();
          } else if (isEnterKey(e)) {
            e.preventDefault();
            activateToolbarItem(toolbarIndex);
          }
          return;
        }

        if (focusedColumn === 'groups') {
          const cats = appMode === 'movies' ? vodDisplayCategories : seriesDisplayCategories;
          const activeCatId = appMode === 'movies' ? vodCategoryId : seriesCategoryId;
          const idx = cats.findIndex((c) => c.category_id === activeCatId);

          if (isUpKey(e)) {
            e.preventDefault();
            if (idx > 0) {
              const nextCat = cats[idx - 1];
              if (nextCat && activePlaylist) {
                if (appMode === 'movies') {
                  setVodCategoryId(nextCat.category_id);
                  setVodFocusedIdx(0);
                  loadVodData(activePlaylist, nextCat.category_id);
                } else {
                  setSeriesCategoryId(nextCat.category_id);
                  setSeriesFocusedIdx(0);
                  loadSeriesData(activePlaylist, nextCat.category_id);
                }
              }
            }
          } else if (isDownKey(e)) {
            e.preventDefault();
            if (idx < cats.length - 1) {
              const nextCat = cats[idx + 1];
              if (nextCat && activePlaylist) {
                if (appMode === 'movies') {
                  setVodCategoryId(nextCat.category_id);
                  setVodFocusedIdx(0);
                  loadVodData(activePlaylist, nextCat.category_id);
                } else {
                  setSeriesCategoryId(nextCat.category_id);
                  setSeriesFocusedIdx(0);
                  loadSeriesData(activePlaylist, nextCat.category_id);
                }
              }
            }
          } else if (isLeftKey(e)) {
            e.preventDefault();
            openToolbar();
          } else if (isRightKey(e) || isEnterKey(e)) {
            e.preventDefault();
            if (appMode === 'movies') setVodFocusedIdx(0);
            else setSeriesFocusedIdx(0);
            setFocusedColumn('channels');
          } else if (isBackKey(e)) {
            e.preventDefault();
            setAppMode('live');
            setFocusedColumn('groups');
          }
          return;
        }

        // Grid focado (focusedColumn === 'channels'): BACK volta para categorias
        if (isBackKey(e)) {
          e.preventDefault();
          setFocusedColumn('groups');
        }
        return;
      }

      // ─── Modo LIVE: fullscreen ────────────────────────────────────────────
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const nextDigits = (numericEntry + e.key).slice(0, 4);
        setNumericEntry(nextDigits);
        if (viewMode === 'fullscreen') refreshOsdTimer();
        if (numericTimerRef.current) window.clearTimeout(numericTimerRef.current);
        numericTimerRef.current = window.setTimeout(() => {
          const targetNo = Number(nextDigits);
          const match = channels.find((c) => c.number === targetNo);
          if (match) {
            tuneChannel(match, viewMode === 'fullscreen');
          } else {
            showToast(`Canal ${targetNo} não encontrado.`);
          }
          setNumericEntry('');
        }, 1400);
        return;
      }

      if (e.keyCode === WEBOS_KEYS.CHANNEL_UP || e.key === 'PageUp') {
        e.preventDefault();
        zapRelativeChannel(-1);
        return;
      }
      if (e.keyCode === WEBOS_KEYS.CHANNEL_DOWN || e.key === 'PageDown') {
        e.preventDefault();
        zapRelativeChannel(1);
        return;
      }
      if (e.keyCode === WEBOS_KEYS.PLAY || e.keyCode === WEBOS_KEYS.PAUSE || e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
        if (viewMode === 'fullscreen') refreshOsdTimer();
        return;
      }

      if (viewMode === 'fullscreen') {
        if (isBackKey(e) || e.keyCode === WEBOS_KEYS.GUIDE) {
          e.preventDefault();
          setViewMode('epg_overlay');
          return;
        }
        if (e.keyCode === WEBOS_KEYS.INFO) {
          e.preventDefault();
          if (osdVisible) {
            setOsdVisible(false);
          } else {
            setOsdFocusZone('actions');
            setOsdActionIndex(0);
            refreshOsdTimer();
          }
          return;
        }
        if (!osdVisible) {
          if (isUpKey(e)) { e.preventDefault(); zapRelativeChannel(-1); return; }
          if (isDownKey(e)) { e.preventDefault(); zapRelativeChannel(1); return; }
          if (isLeftKey(e)) {
            e.preventDefault();
            setViewMode('epg_overlay');
            return;
          }
          if (isRightKey(e) || isEnterKey(e)) {
            e.preventDefault();
            setOsdFocusZone('actions');
            setOsdActionIndex(0);
            refreshOsdTimer();
            return;
          }
          return;
        }

        // OSD Visível: alternar entre botões de ação e barra de últimos canais
        if (isUpKey(e)) {
          e.preventDefault();
          if (osdFocusZone === 'recents') {
            setOsdFocusZone('actions');
            refreshOsdTimer();
          } else {
            zapRelativeChannel(-1);
          }
          return;
        }
        if (isDownKey(e)) {
          e.preventDefault();
          if (osdFocusZone === 'actions' && recentChannelsTop6.length > 0) {
            setOsdFocusZone('recents');
            setOsdRecentIndex(0);
            refreshOsdTimer();
          } else {
            zapRelativeChannel(1);
          }
          return;
        }
        if (isLeftKey(e)) {
          e.preventDefault();
          if (osdFocusZone === 'recents' && recentChannelsTop6.length > 0) {
            setOsdRecentIndex(
              (i) => (i - 1 + recentChannelsTop6.length) % recentChannelsTop6.length,
            );
          } else {
            setOsdActionIndex((i) => (i - 1 + 4) % 4);
          }
          refreshOsdTimer();
          return;
        }
        if (isRightKey(e)) {
          e.preventDefault();
          if (osdFocusZone === 'recents' && recentChannelsTop6.length > 0) {
            setOsdRecentIndex((i) => (i + 1) % recentChannelsTop6.length);
          } else {
            setOsdActionIndex((i) => (i + 1) % 4);
          }
          refreshOsdTimer();
          return;
        }
        if (isEnterKey(e)) {
          e.preventDefault();
          if (osdFocusZone === 'recents') {
            const target = recentChannelsTop6[osdRecentIndex];
            if (target) tuneChannel(target, true);
            return;
          }
          if (osdActionIndex === 0) setViewMode('epg_overlay');
          else if (osdActionIndex === 1) {
            setPaused((p) => !p);
            refreshOsdTimer();
          } else if (osdActionIndex === 2) {
            setMuted((m) => !m);
            refreshOsdTimer();
          } else if (osdActionIndex === 3) {
            if (playingChannel) toggleFavorite(playingChannel.id);
            refreshOsdTimer();
          }
          return;
        }
        return;
      }

      // Modo GUIDE
      if (e.keyCode === WEBOS_KEYS.MENU) {
        e.preventDefault();
        openToolbar();
        return;
      }
      if (isBackKey(e) || (viewMode === 'epg_overlay' && e.keyCode === WEBOS_KEYS.GUIDE)) {
        e.preventDefault();
        if (viewMode === 'epg_overlay' && e.keyCode === WEBOS_KEYS.GUIDE) {
          setViewMode('fullscreen');
          return;
        }
        if (focusedColumn === 'epg') {
          setFocusedColumn('channels');
          setInspectedProgram(null);
        } else if (focusedColumn === 'channels') {
          setFocusedColumn('groups');
        } else if (focusedColumn === 'toolbar') {
          setFocusedColumn('groups');
        } else if (viewMode === 'epg_overlay') {
          setViewMode('fullscreen');
        } else {
          triggerPlatformBack();
        }
        return;
      }
      if (isLeftKey(e)) {
        e.preventDefault();
        if (focusedColumn === 'toolbar') {
          return;
        } else if (focusedColumn === 'groups') {
          openToolbar();
        } else if (focusedColumn === 'epg') {
          if (focusedProgramIndex > 0 && selectedChannel) {
            const nextIdx = focusedProgramIndex - 1;
            const progs = getVisibleProgramsInWindow(epgMap, selectedChannel, nowMs);
            setFocusedProgramIndex(nextIdx);
            setInspectedProgram(progs[nextIdx] || null);
          } else {
            setFocusedColumn('channels');
            setInspectedProgram(null);
          }
        } else if (focusedColumn === 'channels') {
          setFocusedColumn('groups');
        }
        return;
      }
      if (isRightKey(e)) {
        e.preventDefault();
        if (focusedColumn === 'toolbar') {
          setFocusedColumn('groups');
        } else if (focusedColumn === 'groups') {
          setFocusedColumn('channels');
        } else if (focusedColumn === 'channels') {
          setFocusedColumn('epg');
          if (selectedChannel) {
            const progs = getVisibleProgramsInWindow(epgMap, selectedChannel, nowMs);
            const liveIdx = progs.findIndex((p) => nowMs >= p.start && nowMs < p.end);
            const initialIdx = liveIdx >= 0 ? liveIdx : 0;
            setFocusedProgramIndex(initialIdx);
            setInspectedProgram(progs[initialIdx] || null);
          } else {
            setFocusedProgramIndex(0);
          }
        } else if (focusedColumn === 'epg' && selectedChannel) {
          const progs = getVisibleProgramsInWindow(epgMap, selectedChannel, nowMs);
          const nextIdx = Math.min(Math.max(0, progs.length - 1), focusedProgramIndex + 1);
          setFocusedProgramIndex(nextIdx);
          setInspectedProgram(progs[nextIdx] || null);
        }
        return;
      }
      if (isUpKey(e)) {
        e.preventDefault();
        if (focusedColumn === 'toolbar') {
          setToolbarIndex((i) => Math.max(0, i - 1));
          return;
        }
        if (focusedColumn === 'groups') {
          const idx = groups.findIndex((g) => getGroupKey(g) === selectedGroup);
          if (idx > 0) {
            const nextIdx = idx - 1;
            if (groups[nextIdx]) setSelectedGroup(getGroupKey(groups[nextIdx]));
          }
        } else if (filteredChannels.length) {
          const idx = filteredChannels.findIndex((c) => c.id === selectedChannel?.id);
          const nextIdx = Math.max(0, idx - 1);
          const target = filteredChannels[nextIdx];
          if (target) {
            setSelectedChannelId(target.id);
            setFocusedProgramIndex(0);
            setInspectedProgram(null);
          }
        }
        return;
      }
      if (isDownKey(e)) {
        e.preventDefault();
        if (focusedColumn === 'toolbar') {
          setToolbarIndex((i) => Math.min(5, i + 1));
          return;
        }
        if (focusedColumn === 'groups') {
          const idx = groups.findIndex((g) => getGroupKey(g) === selectedGroup);
          const nextIdx = Math.min(groups.length - 1, idx + 1);
          if (groups[nextIdx]) setSelectedGroup(getGroupKey(groups[nextIdx]));
        } else if (filteredChannels.length) {
          const idx = filteredChannels.findIndex((c) => c.id === selectedChannel?.id);
          const nextIdx = Math.min(filteredChannels.length - 1, idx + 1);
          const target = filteredChannels[nextIdx];
          if (target) {
            setSelectedChannelId(target.id);
            setFocusedProgramIndex(0);
            setInspectedProgram(null);
          }
        }
        return;
      }
      if (isEnterKey(e)) {
        e.preventDefault();
        if (focusedColumn === 'toolbar') {
          activateToolbarItem(toolbarIndex);
        } else if (focusedColumn === 'groups') {
          setFocusedColumn('channels');
        } else if (selectedChannel) {
          handleActivateChannel(selectedChannel);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activateToolbarItem,
    activeModal,
    activePlaylist,
    appMode,
    channels,
    epgMap,
    filteredChannels,
    focusedColumn,
    focusedProgramIndex,
    groups,
    handleActivateChannel,
    loadSource,
    loadVodData,
    loadSeriesData,
    numericEntry,
    openToolbar,
    osdActionIndex,
    osdFocusZone,
    osdRecentIndex,
    osdVisible,
    playingChannel,
    recentChannelsTop6,
    refreshOsdTimer,
    selectedChannel,
    selectedGroup,
    selectedSeries,
    showToast,
    stopVod,
    toggleFavorite,
    toolbarIndex,
    tuneChannel,
    viewMode,
    vodPlayback,
    zapRelativeChannel,
  ]);

  // ─── EPG / info ───────────────────────────────────────────────────────────
  const infoChannel = viewMode === 'fullscreen' ? playingChannel : selectedChannel;
  const infoPrograms = useMemo(
    () => (infoChannel ? getProgramsForChannel(epgMap, infoChannel) : []),
    [epgMap, infoChannel],
  );
  const { current: currentProg, next: nextProg, progressPct } = useMemo(
    () => getCurrentAndNextProgram(infoPrograms, nowMs),
    [infoPrograms, nowMs],
  );

  const displayedProg =
    (viewMode === 'guide' || viewMode === 'epg_overlay') &&
    focusedColumn === 'epg' &&
    inspectedProgram
      ? inspectedProgram
      : currentProg;

  const isVideoFullscreen = viewMode === 'fullscreen' || viewMode === 'epg_overlay';

  const playerStyle: React.CSSProperties | undefined =
    isVideoFullscreen
      ? undefined
      : previewRect
      ? { top: previewRect.top, left: previewRect.left, width: previewRect.width, height: previewRect.height }
      : { opacity: 0, pointerEvents: 'none' };

  // ─── Toolbar: botões e índices ─────────────────────────────────────────────
  const TOOLBAR_ITEMS = [
    { id: 'live', icon: <Tv size={18} />, label: 'TV ao Vivo' },
    { id: 'movies', icon: <Film size={18} />, label: 'Filmes' },
    { id: 'series', icon: <Tv2 size={18} />, label: 'Séries' },
    { id: 'playlists', icon: <ListVideo size={18} />, label: 'Listas' },
    { id: 'search', icon: <Search size={18} />, label: 'Buscar' },
    { id: 'settings', icon: <Settings size={18} />, label: 'Ajustes' },
  ] as const;

  const isToolbarOpen = focusedColumn === 'toolbar';

  const handleToolbarClick = (idx: number) => {
    activateToolbarItem(idx);
  };

  // ─── RENDER ───────────────────────────────────────────────────────────────
  return (
    <div
      className={`app-shell ${viewMode === 'fullscreen' ? 'is-fullscreen' : 'is-guide'}`}
      onMouseMove={() => { if (viewMode === 'fullscreen') refreshOsdTimer(); }}
    >
      {/* Palco único de vídeo — live ou VOD */}
      <div
        className={`player-stage ${isVideoFullscreen ? 'mode-fullscreen' : 'mode-preview'}`}
        style={
          vodPlayback
            ? undefined
            : appMode !== 'live'
            ? { opacity: 0, pointerEvents: 'none', width: 1, height: 1, top: -10, left: -10 }
            : playerStyle
        }
        onClick={() => {
          if (vodPlayback) return;
          if (viewMode === 'guide' && playingChannel) {
            setViewMode('fullscreen');
            refreshOsdTimer();
          }
        }}
      >
        {vodPlayback ? (
          <VodPlayerOverlay
            playback={vodPlayback}
            autoPlayNextEpisode={settings.autoPlayNextEpisode ?? true}
            onSelectEpisodeIndex={handleSelectVodEpisodeIndex}
            onSaveProgress={handleSaveVodProgress}
            onScrobble={handleVodScrobble}
            onClose={stopVod}
          />
        ) : (
          <>
            <VideoPlayer
              channel={playingChannel}
              preferNativeHlsOnWebOS={settings.preferNativeHlsOnWebOS}
              muted={muted}
              paused={paused}
              onStreamMeta={setStreamMeta}
            />
            {viewMode === 'guide' && playingChannel && (
              <div className="preview-hover-badge">
                <Maximize2 size={14} />
                <span>OK / Clique para Tela Cheia</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* INTERFACE GUIA TV (Normal ou Overlay Transparente sobre Tela Cheia) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {(viewMode === 'guide' || viewMode === 'epg_overlay') && (
        <div
          className={`guide-layout ${
            viewMode === 'epg_overlay' ? 'is-epg-overlay' : ''
          }`}
          style={
            viewMode === 'epg_overlay'
              ? ({
                  '--epg-overlay-alpha': (settings.epgOverlayOpacity ?? 65) / 100,
                } as React.CSSProperties)
              : undefined
          }
        >
          {/* Gatilho discreto no canto esquerdo (mouse / Magic Remote) */}
          {!isToolbarOpen && (
            <button
              type="button"
              className={`left-toolbar-edge-trigger ${
                focusedColumn === 'groups' ? 'is-hint-active' : ''
              }`}
              onClick={openToolbar}
              title="Abrir menu lateral (◀)"
              aria-label="Abrir menu lateral"
            >
              <span className="left-toolbar-edge-pill" />
            </button>
          )}

          {/* Backdrop e Toolbar oculta retrátil no canto esquerdo */}
          <div
            className={`left-toolbar-backdrop ${isToolbarOpen ? 'is-open' : ''}`}
            onClick={() => setFocusedColumn('groups')}
            aria-hidden={!isToolbarOpen}
          />
          <nav
            className={`left-toolbar-drawer ${isToolbarOpen ? 'is-open' : ''}`}
            aria-label="Menu principal"
            aria-hidden={!isToolbarOpen}
          >
            <div className="left-toolbar-header">
              <div className="brand-logo">
                <Tv size={20} />
                <span>PkPlayer</span>
                <small>{Capacitor.isNativePlatform() ? 'Android' : 'webOS'}</small>
              </div>
              <span className="left-toolbar-subtitle">Menu</span>
            </div>

            <div className="sidebar-actions">
              {TOOLBAR_ITEMS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={isToolbarOpen ? 0 : -1}
                  className={`sidebar-tool-btn ${
                    isToolbarOpen && toolbarIndex === idx ? 'has-focus' : ''
                  } ${
                    (item.id === 'live' && appMode === 'live') ||
                    (item.id === 'movies' && appMode === 'movies') ||
                    (item.id === 'series' && appMode === 'series')
                      ? 'is-mode-active'
                      : ''
                  }`}
                  onMouseEnter={() => setToolbarIndex(idx)}
                  onClick={() => handleToolbarClick(idx)}
                  title={item.label}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="left-toolbar-footer">
              <span>▲▼ Navegar</span>
              <span>OK Abrir</span>
              <span>▶ Fechar</span>
            </div>
          </nav>

          {/* Coluna 1: Sidebar */}
          <aside className={`groups-sidebar ${focusedColumn === 'groups' ? 'is-zone-active' : ''}`}>
            <div className="brand-header">
              <div className="brand-logo">
                <Tv size={20} />
                <span>PkPlayer</span>
                <small>{Capacitor.isNativePlatform() ? 'Android' : 'webOS'}</small>
              </div>
              <span className="clock-pill">
                <Clock size={13} />
                {formatClock(nowMs)}
              </span>
            </div>

            <div className="active-playlist-chip">
              <span>{activePlaylist?.name}</span>
              {loadingLiveGroup && <Loader2 size={13} className="spin-icon" />}
            </div>

            {/* Lista de grupos: TV ao Vivo, Filmes ou Séries */}
            {appMode === 'live' && (
              <div className="groups-scroll" ref={groupsScrollRef}>
                {groups.map((grp) => {
                  const key = getGroupKey(grp);
                  const isSelected = selectedGroup === key;
                  return (
                    <button
                      key={key}
                      ref={isSelected ? selectedGroupRef : undefined}
                      type="button"
                      className={`group-item ${isSelected ? 'is-selected' : ''} ${
                        isSelected && focusedColumn === 'groups' ? 'has-focus' : ''
                      }`}
                      onClick={() => {
                        setSelectedGroup(key);
                        setFocusedColumn('channels');
                      }}
                    >
                      <span className="group-item-left">
                        {grp.kind === 'favorites' && <Star size={14} />}
                        {grp.kind === 'recent' && <History size={14} />}
                        {grp.kind === 'all' && <FolderHeart size={14} />}
                        <span className="group-name">{grp.name}</span>
                      </span>
                      <span className="group-count">{grp.count < 0 ? '•••' : grp.count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {appMode === 'movies' && (
              <div className="groups-scroll" ref={groupsScrollRef}>
                {vodDisplayCategories.map((cat) => {
                  const isSelected = vodCategoryId === cat.category_id;
                  return (
                    <button
                      key={cat.category_id}
                      ref={isSelected ? selectedGroupRef : undefined}
                      type="button"
                      className={`group-item ${isSelected ? 'is-selected' : ''} ${
                        isSelected && focusedColumn === 'groups' ? 'has-focus' : ''
                      }`}
                      onClick={() => {
                        setVodCategoryId(cat.category_id);
                        setVodFocusedIdx(0);
                        setFocusedColumn('channels');
                        if (activePlaylist) loadVodData(activePlaylist, cat.category_id);
                      }}
                    >
                      <span className="group-item-left">
                        {cat.category_id === '__CONTINUE__' ? (
                          <History size={14} />
                        ) : cat.category_id === '__REWATCH__' ? (
                          <FolderHeart size={14} />
                        ) : (
                          <Film size={14} />
                        )}
                        <span className="group-name">{cat.category_name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {appMode === 'series' && (
              <div className="groups-scroll" ref={groupsScrollRef}>
                {seriesDisplayCategories.map((cat) => {
                  const isSelected = seriesCategoryId === cat.category_id;
                  return (
                    <button
                      key={cat.category_id}
                      ref={isSelected ? selectedGroupRef : undefined}
                      type="button"
                      className={`group-item ${isSelected ? 'is-selected' : ''} ${
                        isSelected && focusedColumn === 'groups' ? 'has-focus' : ''
                      }`}
                      onClick={() => {
                        setSeriesCategoryId(cat.category_id);
                        setSeriesFocusedIdx(0);
                        setFocusedColumn('channels');
                        if (activePlaylist) loadSeriesData(activePlaylist, cat.category_id);
                      }}
                    >
                      <span className="group-item-left">
                        {cat.category_id === '__CONTINUE__' ? (
                          <History size={14} />
                        ) : cat.category_id === '__REWATCH__' ? (
                          <FolderHeart size={14} />
                        ) : (
                          <Tv2 size={14} />
                        )}
                        <span className="group-name">{cat.category_name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Área direita: Live TV ou VOD */}
          <main className="guide-main">
            {/* Barra superior compacta para Smartphone e Tablet */}
            <header className="mobile-topbar">
              <button
                type="button"
                className="mobile-topbar-icon-btn"
                onClick={openToolbar}
                aria-label="Menu"
              >
                <Menu size={18} />
              </button>
              <div className="mobile-mode-tabs">
                <button
                  type="button"
                  className={appMode === 'live' ? 'is-active' : ''}
                  onClick={() => activateToolbarItem(0)}
                >
                  TV
                </button>
                <button
                  type="button"
                  className={appMode === 'movies' ? 'is-active' : ''}
                  onClick={() => activateToolbarItem(1)}
                >
                  Filmes
                </button>
                <button
                  type="button"
                  className={appMode === 'series' ? 'is-active' : ''}
                  onClick={() => activateToolbarItem(2)}
                >
                  Séries
                </button>
              </div>
              <div className="mobile-topbar-actions">
                <button
                  type="button"
                  className="mobile-topbar-icon-btn"
                  onClick={() => setActiveModal('search')}
                  aria-label="Buscar"
                >
                  <Search size={17} />
                </button>
                <button
                  type="button"
                  className="mobile-topbar-icon-btn"
                  onClick={() => setActiveModal('playlists')}
                  aria-label="Listas"
                >
                  <ListVideo size={17} />
                </button>
                <button
                  type="button"
                  className="mobile-topbar-icon-btn"
                  onClick={() => setActiveModal('settings')}
                  aria-label="Configurações"
                >
                  <Settings size={17} />
                </button>
              </div>
            </header>

            {/* ── LIVE TV ── */}
            {appMode === 'live' && (
              <>
                <section className="guide-hero">
                  <div className="hero-program-details">
                    {infoChannel ? (
                      <>
                        <div className="hero-ch-header">
                          <ChannelLogo name={infoChannel.name} logo={infoChannel.logo} size="md" />
                          <div>
                            <div className="hero-ch-title">
                              <span className="hero-ch-num">{infoChannel.number}</span>
                              <h1>{infoChannel.name}</h1>
                              <span className="hero-group-badge">{infoChannel.group}</span>
                            </div>
                            <div className="hero-meta-row">
                              {streamMeta && playingChannelId === infoChannel.id && (
                                <span className="badge-meta">
                                  {streamMeta.height >= 1080
                                    ? '1080p FHD'
                                    : streamMeta.height >= 720
                                    ? '720p HD'
                                    : `${streamMeta.width}x${streamMeta.height}`}{' '}
                                  • {streamMeta.engine}
                                </span>
                              )}
                              <button
                                type="button"
                                className="inline-icon-btn"
                                onClick={() => setMuted((m) => !m)}
                              >
                                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                                {muted ? 'Som desativado' : 'Som ativo'}
                              </button>
                              {selectedGroup === 'FAV' && favoriteChannelsOrdered.length > 0 && (
                                <button
                                  type="button"
                                  className="inline-icon-btn"
                                  onClick={() => setActiveModal('favorites')}
                                >
                                  <ArrowUpDown size={14} />
                                  Reordenar Favoritos
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="hero-prog-block">
                          <div className="hero-prog-title-row">
                            <h2>{displayedProg?.title || 'Programação não informada'}</h2>
                            {displayedProg && (
                              <span className="hero-prog-time">
                                {formatTimeRange(displayedProg.start, displayedProg.end)}
                                {nowMs >= displayedProg.start && nowMs < displayedProg.end
                                  ? ` • ${formatRemaining(displayedProg.end, nowMs)}`
                                  : ''}
                              </span>
                            )}
                          </div>
                          {currentProg && displayedProg?.id === currentProg.id && (
                            <div className="hero-progress-track">
                              <div
                                className="hero-progress-fill"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          )}
                          <p className="hero-prog-desc">
                            {displayedProg?.description ||
                              'Selecione um canal com OK para iniciar o preview ou clique novamente para abrir em tela cheia.'}
                          </p>
                          {nextProg && (
                            <div className="hero-next-line">
                              <strong>A seguir ({formatClock(nextProg.start)}):</strong>{' '}
                              {nextProg.title}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="hero-empty">
                        <h1>Nenhum canal selecionado</h1>
                        <p>Adicione uma lista Xtream Codes ou M3U no botão Listas.</p>
                      </div>
                    )}
                  </div>
                  {viewMode === 'guide' && (
                    <div
                      className="preview-anchor"
                      ref={previewAnchorRef}
                      onClick={() => playingChannel && setViewMode('fullscreen')}
                      title="Toque para abrir em tela cheia"
                    />
                  )}
                </section>

                <section className="guide-epg-section">
                  <EpgTimeline
                    channels={filteredChannels}
                    epgMap={epgMap}
                    nowMs={nowMs}
                    selectedChannelId={selectedChannel?.id ?? null}
                    playingChannelId={playingChannelId}
                    focusedColumn={focusedColumn}
                    focusedProgramIndex={focusedProgramIndex}
                    favoritesSet={favoritesSet}
                    onSelectChannel={(ch) => {
                      setSelectedChannelId(ch.id);
                      setFocusedColumn('channels');
                      setInspectedProgram(null);
                      tuneChannel(ch, false);
                    }}
                    onActivateChannel={handleActivateChannel}
                    onSelectProgram={(ch, idx, prog) => {
                      setSelectedChannelId(ch.id);
                      setFocusedColumn('epg');
                      setFocusedProgramIndex(idx);
                      setInspectedProgram(prog || null);
                    }}
                    onToggleFavorite={toggleFavorite}
                  />
                </section>
              </>
            )}

            {/* ── FILMES (VOD) ── */}
            {appMode === 'movies' && (
              <div className="vod-container">
                <VodBrowser
                  mode="movies"
                  items={displayedVodItems}
                  loading={vodLoading}
                  error={vodError}
                  selectedCategoryId={vodCategoryId}
                  onSelectItem={(item) => {
                    const vod = item as VodStream;
                    const url = buildVodStreamUrl(activePlaylist!, vod);
                    const saved = vodHistory.find(
                      (h) => h.key === `movie-${vod.stream_id}` && !h.completed,
                    );
                    const movieTraktId = getCachedTraktId('movie', vod.name);
                    const traktPct =
                      traktSummary?.inProgressMovies[normalizeMediaTitle(vod.name)] ??
                      (movieTraktId !== undefined
                        ? traktSummary?.inProgressMovieIds[movieTraktId]
                        : undefined);
                    playVod({
                      url,
                      title: vod.name,
                      poster: vod.stream_icon,
                      kind: 'movie',
                      itemId: vod.stream_id,
                      rating: vod.rating,
                      year: vod.release_date || vod.year,
                      containerExtension: vod.container_extension,
                      initialTime: vodCategoryId === '__REWATCH__' ? 0 : saved?.currentTime,
                      initialProgressPct:
                        vodCategoryId === '__REWATCH__' || saved?.currentTime
                          ? undefined
                          : traktPct,
                    });
                  }}
                  isGridFocused={
                    focusedColumn === 'channels' &&
                    !selectedSeries &&
                    !vodPlayback &&
                    activeModal === 'none'
                  }
                  onExitToCategories={() => setFocusedColumn('groups')}
                  focusedIndex={vodFocusedIdx}
                  onFocusedIndexChange={setVodFocusedIdx}
                />
              </div>
            )}

            {/* ── SÉRIES ── */}
            {appMode === 'series' && (
              <div className="vod-container">
                <VodBrowser
                  mode="series"
                  items={displayedSeriesItems}
                  loading={seriesLoading}
                  error={seriesError}
                  selectedCategoryId={seriesCategoryId}
                  onSelectItem={(item) => {
                    setSelectedSeries(item as Series);
                  }}
                  isGridFocused={
                    focusedColumn === 'channels' &&
                    !selectedSeries &&
                    !vodPlayback &&
                    activeModal === 'none'
                  }
                  onExitToCategories={() => setFocusedColumn('groups')}
                  focusedIndex={seriesFocusedIdx}
                  onFocusedIndexChange={setSeriesFocusedIdx}
                />
              </div>
            )}

            {/* Footer */}
            <footer className="guide-footer-bar">
              {appMode === 'live' && (
                <span className="footer-hint">
                  <i className="color-dot dot-yellow" />
                  <b>Amarelo</b>: Favoritos
                </span>
              )}
              <span className="footer-hint">
                <i className="color-dot dot-green" />
                <b>Verde</b>: Buscar
              </span>
              <span className="footer-hint">
                <i className="color-dot dot-red" />
                <b>Vermelho</b>: Atualizar
              </span>
              <span className="footer-hint">
                <i className="color-dot dot-blue" />
                <b>Azul</b>: Listas
              </span>
              {(appMode === 'movies' || appMode === 'series') && (
                <span className="footer-hint">
                  <b>◀ Voltar</b>: TV ao Vivo
                </span>
              )}
              {appMode === 'live' && (
                <span className="footer-hint"><b>OK</b>: Assistir / Tela Cheia</span>
              )}
            </footer>
          </main>
        </div>
      )}

      {/* OSD tela cheia LIVE */}
      {viewMode === 'fullscreen' && !vodPlayback && (
        <FullscreenOsd
          visible={osdVisible || Boolean(numericEntry)}
          channel={playingChannel}
          currentProgram={currentProg}
          nextProgram={nextProg}
          progressPct={progressPct}
          nowMs={nowMs}
          streamMeta={streamMeta}
          isFavorite={playingChannel ? favoritesSet.has(playingChannel.id) : false}
          muted={muted}
          paused={paused}
          numericEntry={numericEntry}
          focusedActionIndex={osdActionIndex}
          osdFocusZone={osdFocusZone}
          recentChannels={recentChannelsTop6}
          focusedRecentIndex={osdRecentIndex}
          onSelectRecentChannel={(ch) => tuneChannel(ch, true)}
          onOpenGuide={() => setViewMode('epg_overlay')}
          onToggleFavorite={() => playingChannel && toggleFavorite(playingChannel.id)}
          onToggleMute={() => setMuted((m) => !m)}
          onTogglePause={() => setPaused((p) => !p)}
        />
      )}

      {/* Modal de detalhe de série */}
      {selectedSeries && activePlaylist && (
        <SeriesDetailModal
          series={selectedSeries}
          source={activePlaylist}
          corsProxy={settings.corsProxy}
          watchedEpisodes={watchedEpisodes}
          traktWatchedKeys={
            traktSummary?.watchedEpisodesByShow[normalizeMediaTitle(selectedSeries.name)] ||
            (selectedSeriesTraktId
              ? traktSummary?.watchedEpisodesByShowId[selectedSeriesTraktId]
              : undefined)
          }
          traktInProgressEpisode={
            traktSummary?.inProgressShows[normalizeMediaTitle(selectedSeries.name)] ||
            (selectedSeriesTraktId
              ? traktSummary?.inProgressShowIds[selectedSeriesTraktId]
              : undefined)
          }
          onClose={() => setSelectedSeries(null)}
          onPlay={playVod}
        />
      )}

      {/* Modais */}
      {activeModal === 'playlists' && (
        <PlaylistModal
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          loading={loadingPlaylist}
          error={playlistError}
          onClose={() => setActiveModal('none')}
          onSelectPlaylist={(pl) => {
            setActivePlaylistId(pl.id);
            saveActivePlaylistId(pl.id);
            setActiveModal('none');
          }}
          onAddPlaylist={(pl) => {
            setPlaylists((prev) => {
              const withoutDemo = prev.filter((p) => p.type !== 'demo');
              const next = [pl, ...withoutDemo];
              savePlaylists(next);
              return next;
            });
            setActivePlaylistId(pl.id);
            saveActivePlaylistId(pl.id);
            setActiveModal('none');
          }}
          onDeletePlaylist={(id) => {
            setPlaylists((prev) => {
              const next = prev.filter((p) => p.id !== id);
              savePlaylists(next);
              if (activePlaylistId === id && next[0]) {
                setActivePlaylistId(next[0].id);
                saveActivePlaylistId(next[0].id);
              }
              return next;
            });
          }}
          onRefreshActive={() => activePlaylist && loadSource(activePlaylist)}
          onImportLocalM3U={handleImportLocalM3U}
        />
      )}
      {activeModal === 'search' && (
        <SearchModal
          initialTab={appMode}
          channels={channels}
          epgMap={epgMap}
          nowMs={nowMs}
          movies={
            vodCacheRef.current['__ALL__']?.length
              ? vodCacheRef.current['__ALL__']
              : Object.values(vodCacheRef.current).flat()
          }
          series={
            seriesCacheRef.current['__ALL__']?.length
              ? seriesCacheRef.current['__ALL__']
              : Object.values(seriesCacheRef.current).flat()
          }
          loadingMovies={vodLoading}
          loadingSeries={seriesLoading}
          hasXtreamVod={activePlaylist?.type === 'xtream'}
          onRequestLoadMovies={() => activePlaylist && void ensureAllMovies(activePlaylist)}
          onRequestLoadSeries={() => activePlaylist && void ensureAllSeries(activePlaylist)}
          onClose={() => setActiveModal('none')}
          onSelectChannel={(ch) => tuneChannel(ch, viewMode === 'fullscreen')}
          onSelectMovie={(vod) => {
            if (!activePlaylist) return;
            const url = buildVodStreamUrl(activePlaylist, vod);
            const saved = vodHistory.find(
              (h) => h.key === `movie-${vod.stream_id}` && !h.completed,
            );
            const movieTraktId = getCachedTraktId('movie', vod.name);
            const traktPct =
              traktSummary?.inProgressMovies[normalizeMediaTitle(vod.name)] ??
              (movieTraktId !== undefined
                ? traktSummary?.inProgressMovieIds[movieTraktId]
                : undefined);
            playVod({
              url,
              title: vod.name,
              poster: vod.stream_icon,
              kind: 'movie',
              itemId: vod.stream_id,
              rating: vod.rating,
              year: vod.release_date || vod.year,
              containerExtension: vod.container_extension,
              initialTime: saved?.currentTime,
              initialProgressPct: saved?.currentTime ? undefined : traktPct,
            });
          }}
          onSelectSeries={(s) => setSelectedSeries(s)}
        />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={(next) => { setSettings(next); saveSettings(next); }}
          onClose={() => setActiveModal('none')}
          onFactoryReset={handleFactoryReset}
          onOpenFavoritesOrder={() => setActiveModal('favorites')}
          traktConfig={traktConfig}
          onUpdateTraktConfig={updateTraktConfig}
          onSyncTraktNow={() => syncTraktNow(false)}
          syncingTrakt={syncingTrakt}
          traktSummaryText={
            traktSummary
              ? `Nuvem Trakt: ${traktSummary.watchedMovies.size} filme(s) concluído(s), ${Object.keys(traktSummary.inProgressMovies).length} em andamento • ${Object.keys(traktSummary.watchedEpisodesByShow).length} série(s) assistida(s), ${Object.keys(traktSummary.inProgressShows).length} em andamento${lastTraktScrobble ? ` | Último envio: ${lastTraktScrobble}` : ''}`
              : lastTraktScrobble
                ? `Último envio: ${lastTraktScrobble}`
                : undefined
          }
        />
      )}
      {activeModal === 'favorites' && (
        <FavoritesOrderModal
          favoriteChannels={favoriteChannelsOrdered}
          onReorder={(nextIds) => {
            setFavorites(nextIds);
            saveFavorites(nextIds);
            const map = new Map(favoriteChannelsOrdered.map((c) => [c.id, c]));
            const nextObjs = nextIds
              .map((id) => map.get(id))
              .filter((c): c is Channel => Boolean(c));
            setFavoriteChannels(nextObjs);
            saveFavoriteChannels(nextObjs);
          }}
          onRemove={(id) => toggleFavorite(id)}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'setup' && (
        <SetupWizardModal
          settings={settings}
          onUpdateSettings={(next) => { setSettings(next); saveSettings(next); }}
          onCompleteWithPlaylist={handleCompleteSetup}
        />
      )}

      {/* Overlay de carregamento */}
      {loadingPlaylist && (
        <div className="loading-overlay" role="status" aria-live="polite">
          <div className="loading-card">
            <div className="loading-brand">
              <Tv size={26} />
              <span>WebOS-PkPlayer</span>
            </div>
            <Loader2 size={44} className="spin-icon loading-spinner" />
            <h3>{loadingSourceName || 'Carregando lista IPTV...'}</h3>
            <p className="loading-stage">{loadingStage}</p>
            <span className="loading-subhint">Aguarde — listas grandes podem levar alguns segundos.</span>
          </div>
        </div>
      )}

      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
};

export default App;
