/**
 * SeriesDetailModal — Seletor de temporadas e episódios de uma série.
 * Navegável pelo D-pad do controle LG webOS.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, X, Tv2, ChevronRight, Loader2, Play, Calendar, Clock } from 'lucide-react';
import {
  PlaylistSource,
  Series,
  SeriesEpisode,
  SeriesInfo,
  VodPlaybackState,
  VodPlayEpisodeItem,
} from '../types/iptv';
import { loadSeriesInfo, buildEpisodeStreamUrl } from '../services/xtreamClient';

// ─── Props ──────────────────────────────────────────────────────────────────

interface SeriesDetailModalProps {
  series: Series;
  source: PlaylistSource;
  corsProxy?: string;
  watchedEpisodes?: Record<string, boolean>;
  traktWatchedKeys?: Set<string>;
  traktInProgressEpisode?: { season: number; episode: number; progress: number };
  onClose: () => void;
  onPlay: (playback: VodPlaybackState) => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDuration(secs?: number): string {
  if (!secs) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m}min`;
}

// ─── Componente ──────────────────────────────────────────────────────────────

export const SeriesDetailModal: React.FC<SeriesDetailModalProps> = ({
  series,
  source,
  corsProxy,
  watchedEpisodes = {},
  traktWatchedKeys,
  traktInProgressEpisode,
  onClose,
  onPlay,
}) => {
  const [info, setInfo] = useState<SeriesInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [focusedEpisode, setFocusedEpisode] = useState<number>(0);
  const [focusedZone, setFocusedZone] = useState<'seasons' | 'episodes'>('seasons');

  const episodeListRef = useRef<HTMLDivElement>(null);
  const focusedEpRef = useRef<HTMLButtonElement>(null);
  const selectedSeasonRef = useRef<HTMLButtonElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);

  // Tira o foco do card da tela anterior ao abrir a página da série
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (selectedSeasonRef.current) {
        selectedSeasonRef.current.focus();
      } else {
        backBtnRef.current?.focus();
      }
    }, 20);
    return () => window.clearTimeout(t);
  }, []);

  // Carrega info ao abrir
  useEffect(() => {
    setLoading(true);
    setError(null);
    loadSeriesInfo(source, series.series_id, corsProxy)
      .then((res) => {
        setInfo(res);
        if (res) {
          // seleciona a menor temporada disponível
          const keys = Object.keys(res.episodes ?? res.seasons ?? {}).map(Number);
          if (keys.length > 0) setSelectedSeason(Math.min(...keys));
        }
      })
      .catch(() => setError('Não foi possível carregar os detalhes da série.'))
      .finally(() => setLoading(false));
  }, [series.series_id, source, corsProxy]);

  // Episódios da temporada selecionada
  const episodes = useMemo<SeriesEpisode[]>(() => {
    if (!info) return [];
    const eps = info.episodes ?? info.seasons ?? {};
    return eps[String(selectedSeason)] ?? [];
  }, [info, selectedSeason]);

  const seasons = useMemo<number[]>(() => {
    if (!info) return [];
    const eps = info.episodes ?? info.seasons ?? {};
    return Object.keys(eps)
      .map(Number)
      .sort((a, b) => a - b);
  }, [info]);

  const playEpisodeAt = useCallback(
    (index: number) => {
      const ep = episodes[index];
      if (!ep) return;
      const episodeItems: VodPlayEpisodeItem[] = episodes.map((item) => ({
        id: item.id,
        episodeNum: item.episode_num,
        title: item.title || `Episódio ${item.episode_num}`,
        url: buildEpisodeStreamUrl(source, item.id, item.container_extension ?? 'mp4'),
        poster: item.info?.cover_big ?? item.info?.movie_image ?? series.cover,
        durationSecs: item.info?.duration_secs ?? item.duration_secs,
      }));
      const chosen = episodeItems[index];
      const matchInProgress =
        traktInProgressEpisode &&
        Number(traktInProgressEpisode.season) === Number(selectedSeason) &&
        Number(traktInProgressEpisode.episode) === Number(chosen.episodeNum);
      onPlay({
        url: chosen.url,
        title: `${series.name} — T${selectedSeason} E${chosen.episodeNum}${
          chosen.title ? `: ${chosen.title}` : ''
        }`,
        poster: chosen.poster,
        kind: 'series',
        itemId: series.series_id,
        rating: series.rating,
        year: series.release_date?.slice(0, 4),
        seriesName: series.name,
        seasonNumber: selectedSeason,
        episodes: episodeItems,
        currentEpisodeIndex: index,
        initialProgressPct: matchInProgress ? traktInProgressEpisode.progress : undefined,
      });
    },
    [episodes, onPlay, selectedSeason, series.cover, series.name, series.rating, series.release_date, series.series_id, source],
  );
  useEffect(() => {
    if (loading) return;
    if (focusedZone === 'seasons' && selectedSeasonRef.current) {
      selectedSeasonRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      selectedSeasonRef.current.focus();
    } else if (focusedZone === 'episodes' && focusedEpRef.current) {
      focusedEpRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      focusedEpRef.current.focus();
    }
  }, [loading, focusedEpisode, selectedSeason, focusedZone]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const isUp = e.key === 'ArrowUp' || e.keyCode === 38;
      const isDown = e.key === 'ArrowDown' || e.keyCode === 40;
      const isLeft = e.key === 'ArrowLeft' || e.keyCode === 37;
      const isRight = e.key === 'ArrowRight' || e.keyCode === 39;
      const isEnter = e.key === 'Enter' || e.keyCode === 13;
      const isBack = e.key === 'Escape' || e.keyCode === 8 || e.keyCode === 461;

      if (isBack) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (focusedZone === 'seasons') {
        const idx = seasons.indexOf(selectedSeason);
        if (isDown) {
          e.preventDefault();
          e.stopPropagation();
          if (idx < seasons.length - 1) {
            setSelectedSeason(seasons[idx + 1]);
            setFocusedEpisode(0);
          }
        } else if (isUp) {
          e.preventDefault();
          e.stopPropagation();
          if (idx > 0) {
            setSelectedSeason(seasons[idx - 1]);
            setFocusedEpisode(0);
          }
        } else if (isRight || isEnter) {
          e.preventDefault();
          e.stopPropagation();
          setFocusedZone('episodes');
          setFocusedEpisode(0);
        }
        return;
      }

      if (focusedZone === 'episodes') {
        if (isLeft) {
          e.preventDefault();
          e.stopPropagation();
          setFocusedZone('seasons');
        } else if (isUp) {
          e.preventDefault();
          e.stopPropagation();
          setFocusedEpisode((i) => Math.max(0, i - 1));
        } else if (isDown) {
          e.preventDefault();
          e.stopPropagation();
          setFocusedEpisode((i) => Math.min(episodes.length - 1, i + 1));
        } else if (isEnter) {
          e.preventDefault();
          e.stopPropagation();
          playEpisodeAt(focusedEpisode);
        }
      }
    },
    [
      focusedZone,
      focusedEpisode,
      seasons,
      selectedSeason,
      episodes,
      series,
      source,
      onClose,
      onPlay,
    ],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [handleKeyDown]);

  return (
    <div className="series-page-overlay">
      <div className="series-page-topbar">
        <button ref={backBtnRef} type="button" className="btn-secondary btn-sm" onClick={onClose}>
          <ArrowLeft size={16} />
          Voltar para Séries
        </button>
        <span className="series-page-breadcrumb">Séries / {series.name}</span>
        <button type="button" className="icon-close-btn" onClick={onClose} title="Fechar">
          <X size={20} />
        </button>
      </div>

      <div
        className="modal-card series-detail-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="series-detail-header">
          {series.cover ? (
            <img src={series.cover} alt={series.name} className="series-detail-cover" />
          ) : (
            <div className="series-detail-cover-placeholder">
              <Tv2 size={48} />
            </div>
          )}
          <div className="series-detail-meta">
            <h2>{series.name}</h2>
            {series.genre && <span className="series-badge">{series.genre}</span>}
            {series.rating && (
              <span className="series-badge series-badge-rating">
                ⭐ {Number(series.rating).toFixed(1)}
              </span>
            )}
            {series.release_date && (
              <span className="series-badge">
                <Calendar size={11} /> {series.release_date.slice(0, 4)}
              </span>
            )}
            {series.plot && <p className="series-detail-plot">{series.plot}</p>}
            {series.cast && (
              <p className="series-detail-cast">
                <strong>Elenco:</strong> {series.cast}
              </p>
            )}
          </div>
        </div>

        {/* Corpo */}
        {loading ? (
          <div className="series-loading">
            <Loader2 size={36} className="spin-icon" />
            <span>Carregando temporadas…</span>
          </div>
        ) : error ? (
          <div className="series-loading">{error}</div>
        ) : (
          <div className="series-seasons-body">
            {/* Lista de temporadas */}
            <div
              className={`series-seasons-list ${focusedZone === 'seasons' ? 'is-zone-active' : ''}`}
            >
              <div className="series-section-label">Temporadas</div>
              {seasons.map((s) => (
                <button
                  key={s}
                  ref={selectedSeason === s ? selectedSeasonRef : undefined}
                  type="button"
                  className={`series-season-btn ${selectedSeason === s ? 'is-selected' : ''} ${
                    selectedSeason === s && focusedZone === 'seasons' ? 'has-focus' : ''
                  }`}
                  onClick={() => {
                    setSelectedSeason(s);
                    setFocusedEpisode(0);
                    setFocusedZone('episodes');
                  }}
                >
                  Temporada {s}
                  {selectedSeason === s && <ChevronRight size={13} />}
                </button>
              ))}
            </div>

            {/* Lista de episódios */}
            <div
              className={`series-episodes-list ${focusedZone === 'episodes' ? 'is-zone-active' : ''}`}
              ref={episodeListRef}
            >
              <div className="series-section-label">
                Temporada {selectedSeason} — {episodes.length} episódio(s)
              </div>
              {episodes.length === 0 ? (
                <div className="series-no-episodes">Nenhum episódio disponível.</div>
              ) : (
                episodes.map((ep, idx) => {
                  const isFocused = focusedZone === 'episodes' && idx === focusedEpisode;
                  const dur = ep.info?.duration_secs ?? ep.duration_secs;
                  const plot = ep.info?.plot ?? ep.plot;
                  return (
                    <button
                      key={ep.id}
                      ref={isFocused ? focusedEpRef : undefined}
                      type="button"
                      className={`series-ep-btn ${isFocused ? 'has-focus' : ''}`}
                      onClick={() => playEpisodeAt(idx)}
                    >
                      <div className="series-ep-left">
                        <span className="series-ep-num">E{ep.episode_num}</span>
                        <div className="series-ep-info">
                          <span className="series-ep-title">{ep.title || `Episódio ${ep.episode_num}`}</span>
                          {plot && <span className="series-ep-plot">{plot}</span>}
                        </div>
                      </div>
                      <div className="series-ep-right">
                        {(() => {
                          const epKey = `S${Number(selectedSeason)}E${Number(ep.episode_num)}`;
                          const isWatched =
                            Boolean(watchedEpisodes[String(ep.id)]) ||
                            Boolean(traktWatchedKeys?.has(epKey));
                          const isInProgress =
                            !isWatched &&
                            traktInProgressEpisode &&
                            Number(traktInProgressEpisode.season) === Number(selectedSeason) &&
                            Number(traktInProgressEpisode.episode) === Number(ep.episode_num);
                          if (isWatched) {
                            return <span className="series-ep-watched-tag">Concluído</span>;
                          }
                          if (isInProgress) {
                            return (
                              <span className="series-ep-watched-tag">
                                Em andamento ({Math.round(traktInProgressEpisode.progress)}%)
                              </span>
                            );
                          }
                          return null;
                        })()}
                        {dur && (
                          <span className="series-ep-dur">
                            <Clock size={11} />
                            {formatDuration(dur)}
                          </span>
                        )}
                        <Play size={16} className="series-ep-play-icon" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
