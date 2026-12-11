import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  FastForward,
  List,
  Loader2,
  Pause,
  Play,
  Rewind,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { VodPlaybackState } from '../types/iptv';
import {
  isBackKey,
  isDownKey,
  isEnterKey,
  isLeftKey,
  isRightKey,
  isUpKey,
  WEBOS_KEYS,
} from '../utils/webos';

interface VodPlayerOverlayProps {
  playback: VodPlaybackState;
  autoPlayNextEpisode?: boolean;
  onSelectEpisodeIndex: (index: number) => void;
  onSaveProgress?: (
    currentTime: number,
    duration: number,
    completed: boolean,
    episodeCompleted?: boolean,
  ) => void;
  onScrobble?: (action: 'start' | 'pause' | 'stop', progressPct: number) => void;
  onClose: () => void;
}

type ControlId =
  | 'prev_ep'
  | 'rewind'
  | 'playpause'
  | 'forward'
  | 'next_ep'
  | 'ep_list'
  | 'back';

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${h}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

export const VodPlayerOverlay: React.FC<VodPlayerOverlayProps> = ({
  playback,
  autoPlayNextEpisode = true,
  onSelectEpisodeIndex,
  onSaveProgress,
  onScrobble,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const osdTimerRef = useRef<number | null>(null);
  const focusedEpRef = useRef<HTMLButtonElement | null>(null);
  const lastSavedAtRef = useRef<number>(0);
  const appliedInitialTimeRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [osdVisible, setOsdVisible] = useState(true);
  const [focusZone, setFocusZone] = useState<'progress' | 'controls'>('controls');
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [focusedControl, setFocusedControl] = useState<ControlId>('playpause');

  const [episodesDrawerOpen, setEpisodesDrawerOpen] = useState(false);
  const [drawerEpisodeIdx, setDrawerEpisodeIdx] = useState(playback.currentEpisodeIndex ?? 0);
  const [nextEpCountdown, setNextEpCountdown] = useState<number | null>(null);
  const [nextEpFocusBtn, setNextEpFocusBtn] = useState<'play' | 'cancel'>('play');

  const isSeries = playback.kind === 'series' && (playback.episodes?.length ?? 0) > 0;
  const episodes = playback.episodes ?? [];
  const currentEpIdx = playback.currentEpisodeIndex ?? 0;
  const hasPrevEp = isSeries && currentEpIdx > 0;
  const hasNextEp = isSeries && currentEpIdx < episodes.length - 1;

  // Lista ordenada dos botões disponíveis no OSD
  const controlsList = useMemo<ControlId[]>(() => {
    const list: ControlId[] = [];
    if (isSeries) list.push('prev_ep');
    list.push('rewind', 'playpause', 'forward');
    if (isSeries) list.push('next_ep', 'ep_list');
    list.push('back');
    return list;
  }, [isSeries]);

  const showOsd = useCallback((keepOpen = false) => {
    setOsdVisible(true);
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    if (!keepOpen) {
      osdTimerRef.current = window.setTimeout(() => {
        setOsdVisible(false);
      }, 5000);
    }
  }, []);

  // Reseta estado ao trocar de URL (novo episódio ou filme)
  useEffect(() => {
    appliedInitialTimeRef.current = false;
    lastSavedAtRef.current = 0;
    setNextEpCountdown(null);
    setNextEpFocusBtn('play');
    setCurrentTime(playback.initialTime ?? 0);
    setDuration(0);
    setScrubTime(null);
    setFocusZone('controls');
    setBuffering(true);
    setIsPlaying(true);
    setEpisodesDrawerOpen(false);
    setDrawerEpisodeIdx(playback.currentEpisodeIndex ?? 0);
    setFocusedControl('playpause');
    showOsd();
    const video = videoRef.current;
    if (video) {
      video.load();
      video.play().catch(() => {});
    }
  }, [playback.url, playback.currentEpisodeIndex, playback.initialTime, showOsd]);

  // Timer de contagem regressiva do Autoplay para o próximo episódio
  useEffect(() => {
    if (nextEpCountdown === null) return;
    if (nextEpCountdown <= 0) {
      setNextEpCountdown(null);
      if (hasNextEp) {
        switchEpisodeTo(currentEpIdx + 1);
      }
      return;
    }
    const t = window.setTimeout(() => {
      setNextEpCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [nextEpCountdown, hasNextEp, currentEpIdx, onSelectEpisodeIndex]);

  const emitProgress = useCallback(
    (force = false, completedOverride?: boolean) => {
      const video = videoRef.current;
      if (!video || !onSaveProgress) return;
      const t = video.currentTime || 0;
      const d = Number.isFinite(video.duration) ? video.duration : duration;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 4500) return;
      lastSavedAtRef.current = now;

      const isLastItem = !isSeries || !hasNextEp;
      const reachedSeriesEnd = d > 0 && t / d >= 0.9 && isLastItem;
      const completed = completedOverride ?? reachedSeriesEnd;
      const episodeCompleted =
        completedOverride === true || (d > 0 && t / d >= 0.95) || (isSeries && completedOverride !== undefined);
      if (t >= 5 || completed || episodeCompleted) {
        onSaveProgress(t, d, completed, episodeCompleted);
      }
    },
    [duration, hasNextEp, isSeries, onSaveProgress],
  );

  const switchEpisodeTo = useCallback(
    (index: number) => {
      emitProgress(true);
      const video = videoRef.current;
      if (video && onScrobble) {
        const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
        const pct = d > 0 ? (video.currentTime / d) * 100 : 0;
        onScrobble('stop', pct);
      }
      onSelectEpisodeIndex?.(index);
    },
    [duration, emitProgress, onScrobble, onSelectEpisodeIndex],
  );

  const handleClosePlayer = useCallback(() => {
    emitProgress(true);
    const video = videoRef.current;
    if (video && onScrobble) {
      const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
      const pct = d > 0 ? (video.currentTime / d) * 100 : 0;
      onScrobble('stop', pct);
    }
    onClose();
  }, [duration, emitProgress, onClose, onScrobble]);
  useEffect(() => {
    if (!isPlaying || episodesDrawerOpen) {
      showOsd(true);
    } else {
      showOsd(false);
    }
    return () => {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    };
  }, [isPlaying, episodesDrawerOpen, showOsd]);

  // Auto-scroll no drawer de episódios
  useEffect(() => {
    if (episodesDrawerOpen && focusedEpRef.current) {
      focusedEpRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [episodesDrawerOpen, drawerEpisodeIdx]);

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    showOsd();
  }, [showOsd]);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : Infinity;
      const nextTime = Math.max(0, Math.min(maxDur, video.currentTime + deltaSeconds));
      video.currentTime = nextTime;
      setCurrentTime(nextTime);
      showOsd(!isPlaying);
    },
    [isPlaying, showOsd],
  );

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    video.currentTime = ratio * duration;
    setCurrentTime(video.currentTime);
    showOsd(!isPlaying);
  };

  const executeControl = useCallback(
    (ctrl: ControlId) => {
      if (ctrl === 'playpause') {
        togglePlayPause();
      } else if (ctrl === 'rewind') {
        seekBy(-15);
      } else if (ctrl === 'forward') {
        seekBy(15);
      } else if (ctrl === 'prev_ep' && hasPrevEp) {
        switchEpisodeTo(currentEpIdx - 1);
      } else if (ctrl === 'next_ep' && hasNextEp) {
        switchEpisodeTo(currentEpIdx + 1);
      } else if (ctrl === 'ep_list' && isSeries) {
        setDrawerEpisodeIdx(currentEpIdx);
        setEpisodesDrawerOpen((v) => !v);
      } else if (ctrl === 'back') {
        handleClosePlayer();
      }
    },
    [
      togglePlayPause,
      seekBy,
      hasPrevEp,
      hasNextEp,
      currentEpIdx,
      isSeries,
      onSelectEpisodeIndex,
      onClose,
    ],
  );

  // Navegação completa pelo controle remoto LG
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Se contagem regressiva de próximo episódio estiver ativa
      if (nextEpCountdown !== null) {
        if (isBackKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setNextEpCountdown(null);
          return;
        }
        if (isLeftKey(e) || isRightKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setNextEpFocusBtn((b) => (b === 'play' ? 'cancel' : 'play'));
          return;
        }
        if (isEnterKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          if (nextEpFocusBtn === 'play' && hasNextEp) {
            setNextEpCountdown(null);
            switchEpisodeTo(currentEpIdx + 1);
          } else {
            setNextEpCountdown(null);
          }
          return;
        }
        return;
      }

      // Se lista de episódios estiver aberta
      if (episodesDrawerOpen) {
        if (isBackKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setEpisodesDrawerOpen(false);
          return;
        }
        if (isUpKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setDrawerEpisodeIdx((i) => Math.max(0, i - 1));
          return;
        }
        if (isDownKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setDrawerEpisodeIdx((i) => Math.min(episodes.length - 1, i + 1));
          return;
        }
        if (isEnterKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setEpisodesDrawerOpen(false);
          switchEpisodeTo(drawerEpisodeIdx);
          return;
        }
        return;
      }

      if (isBackKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        handleClosePlayer();
        return;
      }

      // Teclas dedicadas de mídia do controle LG
      if (e.keyCode === WEBOS_KEYS.PLAY || e.keyCode === WEBOS_KEYS.PAUSE || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        togglePlayPause();
        return;
      }
      if (e.keyCode === WEBOS_KEYS.REWIND) {
        e.preventDefault();
        e.stopPropagation();
        seekBy(-15);
        return;
      }
      if (e.keyCode === WEBOS_KEYS.FAST_FORWARD) {
        e.preventDefault();
        e.stopPropagation();
        seekBy(15);
        return;
      }
      if (e.keyCode === WEBOS_KEYS.STOP) {
        e.preventDefault();
        e.stopPropagation();
        handleClosePlayer();
        return;
      }
      if (e.keyCode === WEBOS_KEYS.INFO) {
        e.preventDefault();
        e.stopPropagation();
        if (osdVisible) setOsdVisible(false);
        else showOsd(!isPlaying);
        return;
      }

      // Se OSD oculto, qualquer direcional ou OK revela o OSD
      if (!osdVisible) {
        if (isEnterKey(e) || isLeftKey(e) || isRightKey(e) || isUpKey(e) || isDownKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          showOsd(!isPlaying);
        }
        return;
      }

      if (focusZone === 'progress') {
        const baseTime = scrubTime ?? currentTime;
        const maxTime = duration > 0 ? duration : baseTime + 3600;
        if (isLeftKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setScrubTime(Math.max(0, baseTime - 15));
          showOsd(!isPlaying);
        } else if (isRightKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setScrubTime(Math.min(maxTime, baseTime + 15));
          showOsd(!isPlaying);
        } else if (isEnterKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          const video = videoRef.current;
          if (video && scrubTime !== null) {
            video.currentTime = scrubTime;
            setCurrentTime(scrubTime);
          }
          setScrubTime(null);
          showOsd(!isPlaying);
        } else if (isDownKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          setScrubTime(null);
          setFocusZone('controls');
          showOsd(!isPlaying);
        } else if (isUpKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          showOsd(!isPlaying);
        }
        return;
      }

      if (isLeftKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        const idx = controlsList.indexOf(focusedControl);
        const nextIdx = (idx - 1 + controlsList.length) % controlsList.length;
        setFocusedControl(controlsList[nextIdx]);
        showOsd(!isPlaying);
      } else if (isRightKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        const idx = controlsList.indexOf(focusedControl);
        const nextIdx = (idx + 1) % controlsList.length;
        setFocusedControl(controlsList[nextIdx]);
        showOsd(!isPlaying);
      } else if (isEnterKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        executeControl(focusedControl);
      } else if (isUpKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        setFocusZone('progress');
        setScrubTime(currentTime);
        showOsd(!isPlaying);
      } else if (isDownKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        showOsd(!isPlaying);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [
    episodesDrawerOpen,
    nextEpCountdown,
    nextEpFocusBtn,
    hasNextEp,
    currentEpIdx,
    episodes.length,
    drawerEpisodeIdx,
    osdVisible,
    isPlaying,
    focusZone,
    scrubTime,
    currentTime,
    duration,
    controlsList,
    focusedControl,
    togglePlayPause,
    seekBy,
    showOsd,
    executeControl,
    onSelectEpisodeIndex,
    onClose,
  ]);

  const displayedTime = focusZone === 'progress' && scrubTime !== null ? scrubTime : currentTime;
  const progressPct = duration > 0 ? Math.min(100, (displayedTime / duration) * 100) : 0;

  return (
    <div
      className="vod-player-wrap"
      onMouseMove={() => showOsd(!isPlaying)}
      onClick={() => {
        if (!episodesDrawerOpen && !osdVisible) showOsd(!isPlaying);
      }}
    >
      <video
        ref={videoRef}
        src={playback.url}
        autoPlay
        controls={false}
        className="vod-player-video"
        onPlay={() => {
          setIsPlaying(true);
          const v = videoRef.current;
          if (v && onScrobble) {
            const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
            const pct = d > 0 ? (v.currentTime / d) * 100 : 0;
            onScrobble('start', pct);
          }
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
          if (!appliedInitialTimeRef.current) {
            const targetTime =
              playback.initialTime && playback.initialTime > 5
                ? playback.initialTime
                : playback.initialProgressPct &&
                    playback.initialProgressPct > 1 &&
                    playback.initialProgressPct < 95 &&
                    Number.isFinite(d) &&
                    d > 0
                  ? (playback.initialProgressPct / 100) * d
                  : 0;
            if (targetTime > 5 && (!Number.isFinite(d) || targetTime < d - 10)) {
              e.currentTarget.currentTime = targetTime;
              setCurrentTime(targetTime);
            }
          }
          appliedInitialTimeRef.current = true;
          setBuffering(false);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
          if (!duration && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
          emitProgress(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          emitProgress(true);
          const v = videoRef.current;
          if (v && onScrobble) {
            const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
            const pct = d > 0 ? (v.currentTime / d) * 100 : 0;
            onScrobble('pause', pct);
          }
        }}
        onEnded={() => {
          onScrobble?.('stop', 100);
          if (hasNextEp && autoPlayNextEpisode) {
            emitProgress(true, false);
            setNextEpFocusBtn('play');
            setNextEpCountdown(5);
          } else if (hasNextEp) {
            emitProgress(true, false);
          } else {
            emitProgress(true, true);
            onClose();
          }
        }}
      />

      {buffering && (
        <div className="vod-buffering-badge">
          <Loader2 size={36} className="spin-icon" />
        </div>
      )}

      {/* Barra superior + Controles inferiores */}
      <div className={`vod-osd-layer ${osdVisible ? 'is-visible' : 'is-hidden'}`}>
        <div className="vod-osd-top">
          <div className="vod-osd-title-group">
            {playback.poster && (
              <img src={playback.poster} alt="" className="vod-player-poster-mini" />
            )}
            <div>
              <h2>{playback.title}</h2>
              {isSeries && (
                <span>
                  {playback.seriesName} • Temporada {playback.seasonNumber} ({currentEpIdx + 1}/
                  {episodes.length})
                </span>
              )}
            </div>
          </div>
          <span className="vod-osd-back-hint">Voltar para sair</span>
        </div>

        <div className="vod-osd-bottom" onClick={(e) => e.stopPropagation()}>
          {/* Barra de Progresso */}
          {focusZone === 'progress' && (
            <div className="vod-progress-seek-hint">
              <span>◀ ▶ Retroceder / Avançar (±15s) • <b>OK</b> Ir para {formatMediaTime(displayedTime)} • ▼ Controles</span>
            </div>
          )}
          <div className="vod-progress-row">
            <span className="vod-time-label">{formatMediaTime(displayedTime)}</span>
            <div
              className={`vod-progress-bar ${focusZone === 'progress' ? 'is-focused' : ''}`}
              onClick={handleProgressBarClick}
            >
              <div className="vod-progress-fill" style={{ width: `${progressPct}%` }}>
                <span className="vod-progress-thumb">
                  {focusZone === 'progress' && (
                    <span className="vod-progress-bubble">{formatMediaTime(displayedTime)}</span>
                  )}
                </span>
              </div>
            </div>
            <span className="vod-time-label">{formatMediaTime(duration)}</span>
          </div>

          {/* Botões de Controle */}
          <div className="vod-controls-row">
            {isSeries && (
              <button
                type="button"
                disabled={!hasPrevEp}
                className={`vod-ctrl-btn ${
                  focusZone === 'controls' && focusedControl === 'prev_ep' ? 'has-focus' : ''
                }`}
                onClick={() => executeControl('prev_ep')}
                title="Episódio Anterior"
              >
                <SkipBack size={18} />
                <span>Ep. Anterior</span>
              </button>
            )}

            <button
              type="button"
              className={`vod-ctrl-btn ${
                focusZone === 'controls' && focusedControl === 'rewind' ? 'has-focus' : ''
              }`}
              onClick={() => executeControl('rewind')}
              title="Retroceder 15s"
            >
              <Rewind size={18} />
              <span>-15s</span>
            </button>

            <button
              type="button"
              className={`vod-ctrl-btn is-primary ${
                focusZone === 'controls' && focusedControl === 'playpause' ? 'has-focus' : ''
              }`}
              onClick={() => executeControl('playpause')}
              title={isPlaying ? 'Pausar' : 'Reproduzir'}
            >
              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
              <span>{isPlaying ? 'Pausar' : 'Reproduzir'}</span>
            </button>

            <button
              type="button"
              className={`vod-ctrl-btn ${
                focusZone === 'controls' && focusedControl === 'forward' ? 'has-focus' : ''
              }`}
              onClick={() => executeControl('forward')}
              title="Avançar 15s"
            >
              <FastForward size={18} />
              <span>+15s</span>
            </button>

            {isSeries && (
              <>
                <button
                  type="button"
                  disabled={!hasNextEp}
                  className={`vod-ctrl-btn ${
                    focusZone === 'controls' && focusedControl === 'next_ep' ? 'has-focus' : ''
                  }`}
                  onClick={() => executeControl('next_ep')}
                  title="Próximo Episódio"
                >
                  <SkipForward size={18} />
                  <span>Próx. Ep.</span>
                </button>

                <button
                  type="button"
                  className={`vod-ctrl-btn ${
                    focusZone === 'controls' && focusedControl === 'ep_list' ? 'has-focus' : ''
                  }`}
                  onClick={() => executeControl('ep_list')}
                  title="Lista de Episódios"
                >
                  <List size={18} />
                  <span>Episódios</span>
                </button>
              </>
            )}

            <button
              type="button"
              className={`vod-ctrl-btn ${
                focusZone === 'controls' && focusedControl === 'back' ? 'has-focus' : ''
              }`}
              onClick={() => executeControl('back')}
              title="Sair do Player"
            >
              <ArrowLeft size={18} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>

      {/* Card de Autoplay para o próximo episódio */}
      {nextEpCountdown !== null && hasNextEp && episodes[currentEpIdx + 1] && (
        <div className="vod-next-ep-card" onClick={(e) => e.stopPropagation()}>
          <div className="vod-next-ep-meta">
            <span className="vod-next-ep-eyebrow">
              Próximo episódio em <b>{nextEpCountdown}s</b>
            </span>
            <strong>
              E{episodes[currentEpIdx + 1].episodeNum} — {episodes[currentEpIdx + 1].title}
            </strong>
          </div>
          <div className="vod-next-ep-actions">
            <button
              type="button"
              className={`vod-ctrl-btn is-primary ${nextEpFocusBtn === 'play' ? 'has-focus' : ''}`}
              onClick={() => {
                setNextEpCountdown(null);
                switchEpisodeTo(currentEpIdx + 1);
              }}
            >
              <Play size={16} />
              <span>Reproduzir Agora</span>
            </button>
            <button
              type="button"
              className={`vod-ctrl-btn ${nextEpFocusBtn === 'cancel' ? 'has-focus' : ''}`}
              onClick={() => setNextEpCountdown(null)}
            >
              <X size={16} />
              <span>Cancelar</span>
            </button>
          </div>
        </div>
      )}

      {/* Painel rápido: Lista de Episódios */}
      {episodesDrawerOpen && isSeries && (
        <div
          className="vod-episodes-drawer-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setEpisodesDrawerOpen(false);
          }}
        >
          <div className="vod-episodes-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="vod-episodes-drawer-header">
              <div>
                <strong>{playback.seriesName}</strong>
                <span>
                  Temporada {playback.seasonNumber} • {episodes.length} episódios
                </span>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setEpisodesDrawerOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="vod-episodes-drawer-list">
              {episodes.map((ep, idx) => {
                const isCurrent = idx === currentEpIdx;
                const isFocused = idx === drawerEpisodeIdx;
                return (
                  <button
                    key={ep.id}
                    ref={isFocused ? focusedEpRef : undefined}
                    type="button"
                    className={`vod-drawer-ep-item ${isCurrent ? 'is-current' : ''} ${
                      isFocused ? 'has-focus' : ''
                    }`}
                    onClick={() => {
                      setEpisodesDrawerOpen(false);
                      switchEpisodeTo(idx);
                    }}
                  >
                    <span className="series-ep-num">E{ep.episodeNum}</span>
                    <span className="vod-drawer-ep-title">{ep.title}</span>
                    {isCurrent && <span className="pill-active">REPRODUZINDO</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
