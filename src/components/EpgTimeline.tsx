import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { Channel, EpgMap, EpgProgram, FocusColumn } from '../types/iptv';
import { getCurrentAndNextProgram, getProgramsForChannel } from '../services/xmltvParser';
import { formatClock } from '../utils/time';
import { ChannelLogo } from './ChannelLogo';

interface EpgTimelineProps {
  channels: Channel[];
  epgMap: EpgMap;
  nowMs: number;
  selectedChannelId: string | null;
  playingChannelId: string | null;
  focusedColumn: FocusColumn;
  focusedProgramIndex: number;
  favoritesSet: Set<string>;
  onSelectChannel: (channel: Channel) => void;
  onActivateChannel: (channel: Channel) => void;
  onSelectProgram: (channel: Channel, programIndex: number, program?: EpgProgram) => void;
  onToggleFavorite: (channelId: string) => void;
}

const PX_PER_MIN = 4.5; // 135px por 30 min -> legível em 1080p TV
const WINDOW_HOURS = 6;
const CHANNEL_PAGE_SIZE = 24;
const CHANNEL_COL_WIDTH = 320;

export function getEpgWindowBounds(nowMs: number): { windowStart: number; windowEnd: number } {
  const d = new Date(nowMs);
  const mins = d.getMinutes() >= 30 ? 30 : 0;
  const windowStart =
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), mins, 0, 0).getTime() -
    30 * 60_000;
  const windowEnd = windowStart + WINDOW_HOURS * 3_600_000;
  return { windowStart, windowEnd };
}

export function getVisibleProgramsInWindow(
  epgMap: EpgMap,
  channel: Channel,
  nowMs: number,
): EpgProgram[] {
  const { windowStart, windowEnd } = getEpgWindowBounds(nowMs);
  return getProgramsForChannel(epgMap, channel).filter(
    (p) => p.end > windowStart && p.start < windowEnd,
  );
}

export const EpgTimeline: React.FC<EpgTimelineProps> = ({
  channels,
  epgMap,
  nowMs,
  selectedChannelId,
  playingChannelId,
  focusedColumn,
  focusedProgramIndex,
  favoritesSet,
  onSelectChannel,
  onActivateChannel,
  onSelectProgram,
  onToggleFavorite,
}) => {
  const rowsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const timeRulerRef = useRef<HTMLDivElement | null>(null);
  const focusedProgramRef = useRef<HTMLButtonElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(CHANNEL_PAGE_SIZE);

  // Reseta lote visível ao mudar de grupo/lista de canais
  const firstChannelId = channels[0]?.id ?? '';
  useEffect(() => {
    setVisibleCount(CHANNEL_PAGE_SIZE);
    if (rowsContainerRef.current) rowsContainerRef.current.scrollTop = 0;
  }, [firstChannelId, channels.length]);

  // Expande lote sob demanda quando o canal selecionado avança pelo D-pad
  useEffect(() => {
    if (!selectedChannelId) return;
    const idx = channels.findIndex((c) => c.id === selectedChannelId);
    if (idx >= visibleCount - 6 && visibleCount < channels.length) {
      setVisibleCount((prev) => Math.min(channels.length, Math.max(prev + CHANNEL_PAGE_SIZE, idx + 10)));
    }
  }, [selectedChannelId, channels, visibleCount]);

  const handleRowsScroll = useCallback(() => {
    const el = rowsContainerRef.current;
    if (!el) return;

    if (timeRulerRef.current) {
      timeRulerRef.current.style.transform = `translate3d(-${el.scrollLeft}px, 0, 0)`;
    }

    if (visibleCount < channels.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 220) {
      setVisibleCount((prev) => Math.min(channels.length, prev + CHANNEL_PAGE_SIZE));
    }
  }, [visibleCount, channels.length]);

  const visibleChannels = useMemo(
    () => channels.slice(0, visibleCount),
    [channels, visibleCount],
  );

  // Alinha janela da timeline à meia hora anterior ao horário atual
  const { windowStart, windowEnd, slots, totalWidth } = useMemo(() => {
    const { windowStart: start, windowEnd: end } = getEpgWindowBounds(nowMs);
    const tickSlots: number[] = [];
    for (let t = start; t < end; t += 30 * 60_000) {
      tickSlots.push(t);
    }
    const width = ((end - start) / 60_000) * PX_PER_MIN;
    return { windowStart: start, windowEnd: end, slots: tickSlots, totalWidth: width };
  }, [Math.floor(nowMs / 60_000)]);

  const nowOffsetPx = Math.max(0, ((nowMs - windowStart) / 60_000) * PX_PER_MIN);

  useEffect(() => {
    if (activeRowRef.current) {
      activeRowRef.current.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [selectedChannelId]);

  // Auto-scroll horizontal ao navegar pelos blocos de programação com ▶ / ◀
  useEffect(() => {
    const container = rowsContainerRef.current;
    if (!container) return;

    if (focusedColumn !== 'epg') {
      if (container.scrollLeft > 0) {
        container.scrollTo({ left: 0, behavior: 'smooth' });
      }
      return;
    }

    const progEl = focusedProgramRef.current;
    if (!progEl) return;

    const progLeft = progEl.offsetLeft;
    const progWidth = progEl.offsetWidth;
    const visibleTrackWidth = Math.max(200, container.clientWidth - CHANNEL_COL_WIDTH);

    if (progLeft < container.scrollLeft) {
      container.scrollTo({ left: Math.max(0, progLeft - 24), behavior: 'smooth' });
    } else if (progLeft + progWidth > container.scrollLeft + visibleTrackWidth) {
      container.scrollTo({
        left: Math.max(0, progLeft + progWidth - visibleTrackWidth + 24),
        behavior: 'smooth',
      });
    }
  }, [focusedColumn, focusedProgramIndex, selectedChannelId]);

  if (!channels.length) {
    return (
      <div className="epg-empty-state">
        Nenhum canal encontrado neste grupo ou filtro.
      </div>
    );
  }

  return (
    <div className="epg-board">
      {/* Cabeçalho de horários */}
      <div className="epg-header-row">
        <div className="epg-channel-col-header">
          <span>Canais ({channels.length})</span>
        </div>
        <div className="epg-time-ruler" ref={timeRulerRef} style={{ width: totalWidth }}>
          {slots.map((slot) => (
            <div
              key={slot}
              className="epg-time-slot"
              style={{ width: 30 * PX_PER_MIN }}
            >
              <span>{formatClock(slot)}</span>
            </div>
          ))}
          <div className="epg-now-pill" style={{ left: nowOffsetPx }}>
            Agora
          </div>
        </div>
      </div>

      {/* Linhas sincronizadas: canal à esquerda + programação à direita */}
      <div className="epg-rows-scroll" ref={rowsContainerRef} onScroll={handleRowsScroll}>
        <div className="epg-rows-inner" style={{ minWidth: 320 + totalWidth }}>
          {/* Linha vertical contínua do horário atual */}
          <div
            className="epg-now-line"
            style={{ left: 320 + nowOffsetPx }}
          />

          {visibleChannels.map((channel) => {
            const isSelected = channel.id === selectedChannelId;
            const isPlaying = channel.id === playingChannelId;
            const isFav = favoritesSet.has(channel.id);

            const allPrograms = getProgramsForChannel(epgMap, channel);
            const visiblePrograms = allPrograms.filter(
              (p) => p.end > windowStart && p.start < windowEnd,
            );
            const { current, progressPct } = getCurrentAndNextProgram(allPrograms, nowMs);

            return (
              <div
                key={channel.id}
                ref={isSelected ? activeRowRef : undefined}
                className={`epg-row ${isSelected ? 'is-selected' : ''} ${
                  isSelected && focusedColumn === 'channels' ? 'is-channel-focused' : ''
                }`}
              >
                {/* Coluna do Canal */}
                <button
                  type="button"
                  className={`epg-channel-cell ${
                    isSelected && focusedColumn === 'channels' ? 'has-focus' : ''
                  }`}
                  onClick={() => {
                    if (isSelected) {
                      onActivateChannel(channel);
                    } else {
                      onSelectChannel(channel);
                    }
                  }}
                  onDoubleClick={() => onActivateChannel(channel)}
                >
                  <span className="epg-ch-num">{channel.number}</span>
                  <ChannelLogo name={channel.name} logo={channel.logo} size="sm" />
                  <div className="epg-ch-meta">
                    <div className="epg-ch-name-row">
                      <span className="epg-ch-name">{channel.name}</span>
                      {isPlaying && <span className="live-dot" title="Reproduzindo" />}
                    </div>
                    <span className="epg-ch-now">
                      {current ? current.title : channel.group}
                    </span>
                    {current && (
                      <div className="epg-ch-progress-track">
                        <div
                          className="epg-ch-progress-fill"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <span
                    className={`epg-fav-btn ${isFav ? 'is-fav' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(channel.id);
                    }}
                    title="Favoritar canal"
                  >
                    <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
                  </span>
                </button>

                {/* Linha da Grade EPG */}
                <div className="epg-programs-track" style={{ width: totalWidth }}>
                  {visiblePrograms.length === 0 ? (
                    <button
                      type="button"
                      className={`epg-program-block is-empty ${
                        isSelected && focusedColumn === 'epg' ? 'has-focus' : ''
                      }`}
                      style={{ left: 0, width: totalWidth }}
                      onClick={() => onActivateChannel(channel)}
                    >
                      <span className="epg-prog-title">Sem informações de EPG disponíveis</span>
                    </button>
                  ) : (
                    visiblePrograms.map((prog, idx) => {
                      const clampedStart = Math.max(prog.start, windowStart);
                      const clampedEnd = Math.min(prog.end, windowEnd);
                      const left = ((clampedStart - windowStart) / 60_000) * PX_PER_MIN;
                      const width = Math.max(40, ((clampedEnd - clampedStart) / 60_000) * PX_PER_MIN - 3);
                      const isLive = nowMs >= prog.start && nowMs < prog.end;
                      const isProgFocused =
                        isSelected &&
                        focusedColumn === 'epg' &&
                        idx === focusedProgramIndex;

                      return (
                        <button
                          key={prog.id}
                          ref={isProgFocused ? focusedProgramRef : undefined}
                          type="button"
                          className={`epg-program-block ${isLive ? 'is-live' : ''} ${
                            isProgFocused ? 'has-focus' : ''
                          }`}
                          style={{ left, width }}
                          onClick={() => {
                            onSelectProgram(channel, idx, prog);
                            if (isSelected && isLive) {
                              onActivateChannel(channel);
                            }
                          }}
                          onDoubleClick={() => onActivateChannel(channel)}
                        >
                          <span className="epg-prog-title">{prog.title}</span>
                          <span className="epg-prog-time">
                            {formatClock(prog.start)} - {formatClock(prog.end)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
