import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Film, Loader2, Search, Tv, Tv2, X } from 'lucide-react';
import { AppMode, Channel, EpgMap, Series, VodStream } from '../types/iptv';
import { getCurrentAndNextProgram, getProgramsForChannel } from '../services/xmltvParser';
import { ChannelLogo } from './ChannelLogo';

interface SearchModalProps {
  initialTab?: AppMode;
  channels: Channel[];
  epgMap: EpgMap;
  nowMs: number;
  movies: VodStream[];
  series: Series[];
  loadingMovies?: boolean;
  loadingSeries?: boolean;
  hasXtreamVod?: boolean;
  onRequestLoadMovies?: () => void;
  onRequestLoadSeries?: () => void;
  onClose: () => void;
  onSelectChannel: (channel: Channel) => void;
  onSelectMovie: (movie: VodStream) => void;
  onSelectSeries: (series: Series) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  initialTab = 'live',
  channels,
  epgMap,
  nowMs,
  movies,
  series,
  loadingMovies = false,
  loadingSeries = false,
  hasXtreamVod = false,
  onRequestLoadMovies,
  onRequestLoadSeries,
  onClose,
  onSelectChannel,
  onSelectMovie,
  onSelectSeries,
}) => {
  const [tab, setTab] = useState<AppMode>(initialTab);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestedMoviesRef = useRef(false);
  const requestedSeriesRef = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, [tab]);

  useEffect(() => {
    if (tab === 'movies' && hasXtreamVod && movies.length === 0 && !requestedMoviesRef.current) {
      requestedMoviesRef.current = true;
      onRequestLoadMovies?.();
    } else if (
      tab === 'series' &&
      hasXtreamVod &&
      series.length === 0 &&
      !requestedSeriesRef.current
    ) {
      requestedSeriesRef.current = true;
      onRequestLoadSeries?.();
    }
  }, [tab, hasXtreamVod, movies.length, series.length, onRequestLoadMovies, onRequestLoadSeries]);

  const normalizeSearch = (raw?: string | number | null): string =>
    String(raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const uniqueMovies = useMemo(() => {
    const seen = new Set<number>();
    const out: VodStream[] = [];
    for (const m of movies) {
      if (!m || seen.has(m.stream_id)) continue;
      seen.add(m.stream_id);
      out.push(m);
    }
    return out;
  }, [movies]);

  const uniqueSeries = useMemo(() => {
    const seen = new Set<number>();
    const out: Series[] = [];
    for (const s of series) {
      if (!s || seen.has(s.series_id)) continue;
      seen.add(s.series_id);
      out.push(s);
    }
    return out;
  }, [series]);

  const channelResults = useMemo(() => {
    if (tab !== 'live') return [];
    const q = normalizeSearch(query.trim());
    if (!q) return channels.slice(0, 40);
    const out: Channel[] = [];
    for (const ch of channels) {
      if (
        normalizeSearch(ch.name).includes(q) ||
        normalizeSearch(ch.group).includes(q)
      ) {
        out.push(ch);
      } else {
        const progs = getProgramsForChannel(epgMap, ch);
        const { current } = getCurrentAndNextProgram(progs, nowMs);
        if (current && normalizeSearch(current.title).includes(q)) {
          out.push(ch);
        }
      }
      if (out.length >= 50) break;
    }
    return out;
  }, [tab, channels, epgMap, nowMs, query]);

  const movieResults = useMemo(() => {
    if (tab !== 'movies') return [];
    const q = normalizeSearch(query.trim());
    if (!q) return uniqueMovies.slice(0, 40);
    const out: VodStream[] = [];
    for (const m of uniqueMovies) {
      if (
        normalizeSearch(m.name).includes(q) ||
        normalizeSearch(m.year || m.release_date).includes(q)
      ) {
        out.push(m);
        if (out.length >= 50) break;
      }
    }
    return out;
  }, [tab, uniqueMovies, query]);

  const seriesResults = useMemo(() => {
    if (tab !== 'series') return [];
    const q = normalizeSearch(query.trim());
    if (!q) return uniqueSeries.slice(0, 40);
    const out: Series[] = [];
    for (const s of uniqueSeries) {
      if (
        normalizeSearch(s.name).includes(q) ||
        normalizeSearch(s.release_date).includes(q)
      ) {
        out.push(s);
        if (out.length >= 50) break;
      }
    }
    return out;
  }, [tab, uniqueSeries, query]);

  const handleEnterFirst = () => {
    if (tab === 'live' && channelResults[0]) {
      onSelectChannel(channelResults[0]);
      onClose();
    } else if (tab === 'movies' && movieResults[0]) {
      onSelectMovie(movieResults[0]);
      onClose();
    } else if (tab === 'series' && seriesResults[0]) {
      onSelectSeries(seriesResults[0]);
      onClose();
    }
  };

  const placeholder =
    tab === 'live'
      ? 'Digite o nome do canal, categoria ou programa atual...'
      : tab === 'movies'
        ? 'Digite o nome do filme ou ano...'
        : 'Digite o nome da série ou ano...';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Search size={20} />
            <h2>Buscar Conteúdo</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="search-tabs">
          <button
            type="button"
            className={`search-tab-btn ${tab === 'live' ? 'is-active' : ''}`}
            onClick={() => setTab('live')}
          >
            <Tv size={15} />
            <span>Canais ({channels.length})</span>
          </button>
          <button
            type="button"
            className={`search-tab-btn ${tab === 'movies' ? 'is-active' : ''}`}
            onClick={() => setTab('movies')}
          >
            <Film size={15} />
            <span>Filmes{uniqueMovies.length > 0 ? ` (${uniqueMovies.length})` : ''}</span>
          </button>
          <button
            type="button"
            className={`search-tab-btn ${tab === 'series' ? 'is-active' : ''}`}
            onClick={() => setTab('series')}
          >
            <Tv2 size={15} />
            <span>Séries{uniqueSeries.length > 0 ? ` (${uniqueSeries.length})` : ''}</span>
          </button>
        </div>

        <div className="search-input-wrap">
          <Search size={18} />
          <input
            ref={inputRef}
            type="text"
            placeholder={placeholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleEnterFirst();
              }
            }}
          />
        </div>

        <div className="search-results-list">
          {tab === 'live' &&
            (channelResults.length === 0 ? (
              <div className="search-empty">Nenhum canal correspondente encontrado.</div>
            ) : (
              channelResults.map((ch) => {
                const { current } = getCurrentAndNextProgram(
                  getProgramsForChannel(epgMap, ch),
                  nowMs,
                );
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className="search-result-row"
                    onClick={() => {
                      onSelectChannel(ch);
                      onClose();
                    }}
                  >
                    <span className="epg-ch-num">{ch.number}</span>
                    <ChannelLogo name={ch.name} logo={ch.logo} size="sm" />
                    <div className="search-result-meta">
                      <strong>{ch.name}</strong>
                      <span>
                        {ch.group} {current ? `• ${current.title}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            ))}

          {tab === 'movies' &&
            (!hasXtreamVod ? (
              <div className="search-empty">
                Filmes disponíveis apenas em listas Xtream Codes.
              </div>
            ) : loadingMovies && movies.length === 0 ? (
              <div className="search-empty">
                <Loader2 size={18} className="spin-icon" style={{ marginRight: 8 }} />
                Carregando catálogo completo de filmes...
              </div>
            ) : movieResults.length === 0 ? (
              <div className="search-empty">Nenhum filme correspondente encontrado.</div>
            ) : (
              movieResults.map((m) => {
                const year = m.release_date || m.year;
                return (
                  <button
                    key={`movie-${m.stream_id}`}
                    type="button"
                    className="search-result-row"
                    onClick={() => {
                      onSelectMovie(m);
                      onClose();
                    }}
                  >
                    {m.stream_icon ? (
                      <img
                        src={m.stream_icon}
                        alt={m.name}
                        className="search-vod-thumb"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="search-vod-thumb is-fallback">
                        <Film size={16} />
                      </span>
                    )}
                    <div className="search-result-meta">
                      <strong>{m.name}</strong>
                      <span>
                        Filme{year ? ` • ${String(year).slice(0, 4)}` : ''}
                        {m.rating ? ` • ★ ${Number(m.rating).toFixed(1)}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            ))}

          {tab === 'series' &&
            (!hasXtreamVod ? (
              <div className="search-empty">
                Séries disponíveis apenas em listas Xtream Codes.
              </div>
            ) : loadingSeries && series.length === 0 ? (
              <div className="search-empty">
                <Loader2 size={18} className="spin-icon" style={{ marginRight: 8 }} />
                Carregando catálogo completo de séries...
              </div>
            ) : seriesResults.length === 0 ? (
              <div className="search-empty">Nenhuma série correspondente encontrada.</div>
            ) : (
              seriesResults.map((s) => (
                <button
                  key={`series-${s.series_id}`}
                  type="button"
                  className="search-result-row"
                  onClick={() => {
                    onSelectSeries(s);
                    onClose();
                  }}
                >
                  {s.cover ? (
                    <img
                      src={s.cover}
                      alt={s.name}
                      className="search-vod-thumb"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span className="search-vod-thumb is-fallback">
                      <Tv2 size={16} />
                    </span>
                  )}
                  <div className="search-result-meta">
                    <strong>{s.name}</strong>
                    <span>
                      Série{s.release_date ? ` • ${s.release_date.slice(0, 4)}` : ''}
                      {s.rating ? ` • ★ ${Number(s.rating).toFixed(1)}` : ''}
                    </span>
                  </div>
                </button>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};
