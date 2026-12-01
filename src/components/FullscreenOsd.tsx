import React from 'react';
import {
  LayoutGrid,
  Pause,
  Play,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Channel, EpgProgram } from '../types/iptv';
import { StreamMeta } from './VideoPlayer';
import { ChannelLogo } from './ChannelLogo';
import { formatClock, formatRemaining, formatTimeRange } from '../utils/time';

interface FullscreenOsdProps {
  visible: boolean;
  channel: Channel | null;
  currentProgram?: EpgProgram;
  nextProgram?: EpgProgram;
  progressPct: number;
  nowMs: number;
  streamMeta: StreamMeta | null;
  isFavorite: boolean;
  muted: boolean;
  paused: boolean;
  numericEntry: string;
  focusedActionIndex: number;
  osdFocusZone: 'actions' | 'recents';
  recentChannels: Channel[];
  focusedRecentIndex: number;
  onSelectRecentChannel: (channel: Channel) => void;
  onOpenGuide: () => void;
  onToggleFavorite: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
}

export const FullscreenOsd: React.FC<FullscreenOsdProps> = ({
  visible,
  channel,
  currentProgram,
  nextProgram,
  progressPct,
  nowMs,
  streamMeta,
  isFavorite,
  muted,
  paused,
  numericEntry,
  focusedActionIndex,
  osdFocusZone,
  recentChannels,
  focusedRecentIndex,
  onSelectRecentChannel,
  onOpenGuide,
  onToggleFavorite,
  onToggleMute,
  onTogglePause,
}) => {
  if (!channel) return null;

  return (
    <div className={`fs-osd-layer ${visible ? 'is-visible' : ''}`}>
      {/* Entrada numérica de canal (0-9) no canto superior direito */}
      {numericEntry && (
        <div className="fs-numeric-badge">
          <span className="fs-numeric-label">Ir para canal</span>
          <strong>{numericEntry}</strong>
        </div>
      )}

      {/* Barra superior discreta */}
      <div className="fs-top-bar">
        <div className="fs-top-badges">
          <span className="badge-live">AO VIVO</span>
          {streamMeta && (
            <span className="badge-meta">
              {streamMeta.height >= 1080
                ? 'FHD 1080p'
                : streamMeta.height >= 720
                ? 'HD 720p'
                : `${streamMeta.width}x${streamMeta.height}`}{' '}
              • {streamMeta.engine}
            </span>
          )}
        </div>
        <div className="fs-clock">{formatClock(nowMs)}</div>
      </div>

      {/* Banner inferior */}
      <div className="fs-bottom-banner">
        <div className="fs-banner-main">
          <div className="fs-ch-identity">
            <span className="fs-ch-number">{channel.number}</span>
            <ChannelLogo name={channel.name} logo={channel.logo} size="lg" />
            <div>
              <div className="fs-ch-title-row">
                <h2>{channel.name}</h2>
                <span className="fs-group-pill">{channel.group}</span>
              </div>
              <div className="fs-current-prog">
                <strong>{currentProgram?.title || 'Transmissão ao Vivo'}</strong>
                {currentProgram && (
                  <span className="fs-prog-time">
                    {formatTimeRange(currentProgram.start, currentProgram.end)} •{' '}
                    {formatRemaining(currentProgram.end, nowMs)}
                  </span>
                )}
              </div>
              <div className="fs-progress-track">
                <div className="fs-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              {nextProgram && (
                <div className="fs-next-prog">
                  <span>A seguir ({formatClock(nextProgram.start)}):</span> {nextProgram.title}
                </div>
              )}
            </div>
          </div>

          {/* Ações rápidas */}
          <div className="fs-actions">
            <button
              type="button"
              className={`osd-btn is-primary ${
                visible && osdFocusZone === 'actions' && focusedActionIndex === 0 ? 'has-focus' : ''
              }`}
              onClick={onOpenGuide}
            >
              <LayoutGrid size={17} />
              Guia TV
            </button>
            <button
              type="button"
              className={`osd-btn ${
                visible && osdFocusZone === 'actions' && focusedActionIndex === 1 ? 'has-focus' : ''
              }`}
              onClick={onTogglePause}
            >
              {paused ? <Play size={17} /> : <Pause size={17} />}
              {paused ? 'Retomar' : 'Pausar'}
            </button>
            <button
              type="button"
              className={`osd-btn ${
                visible && osdFocusZone === 'actions' && focusedActionIndex === 2 ? 'has-focus' : ''
              }`}
              onClick={onToggleMute}
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              {muted ? 'Ativar Som' : 'Mudo'}
            </button>
            <button
              type="button"
              className={`osd-btn ${isFavorite ? 'is-fav' : ''} ${
                visible && osdFocusZone === 'actions' && focusedActionIndex === 3 ? 'has-focus' : ''
              }`}
              onClick={onToggleFavorite}
            >
              <Star size={17} fill={isFavorite ? 'currentColor' : 'none'} />
              {isFavorite ? 'Favorito' : 'Favoritar'}
            </button>
          </div>
        </div>

        {/* Últimos canais assistidos (até 6) */}
        {recentChannels.length > 0 && (
          <div className="fs-recents-section">
            <span className="fs-recents-label">Últimos canais assistidos</span>
            <div className="fs-recents-row">
              {recentChannels.slice(0, 6).map((ch, idx) => {
                const isCurrent = ch.id === channel.id;
                const isFocused =
                  visible && osdFocusZone === 'recents' && focusedRecentIndex === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`fs-recent-card ${isCurrent ? 'is-current' : ''} ${
                      isFocused ? 'has-focus' : ''
                    }`}
                    onClick={() => onSelectRecentChannel(ch)}
                    title={ch.name}
                  >
                    <ChannelLogo name={ch.name} logo={ch.logo} size="md" />
                    <span className="fs-recent-name">{ch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="fs-hint-strip">
          <span>{recentChannels.length > 0 ? '▲▼ Botões / Recentes' : '▲▼ Trocar Canal'}</span>
          <span>◀▶ Selecionar</span>
          <span>OK Executar / Trocar</span>
          <span>Voltar Abrir Guia EPG</span>
          <span className="footer-hint">
            <i className="color-dot dot-yellow" />
            Amarelo: Favoritos
          </span>
          <span>0-9 Canal Direto</span>
        </div>
      </div>
    </div>
  );
};
