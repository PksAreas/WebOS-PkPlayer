import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Channel, EpgMap } from '../types/iptv';
import { getCurrentAndNextProgram, getProgramsForChannel } from '../services/xmltvParser';
import { ChannelLogo } from './ChannelLogo';

interface SearchModalProps {
  channels: Channel[];
  epgMap: EpgMap;
  nowMs: number;
  onClose: () => void;
  onSelectChannel: (channel: Channel) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  channels,
  epgMap,
  nowMs,
  onClose,
  onSelectChannel,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? channels.slice(0, 40)
      : channels.filter((ch) => {
          if (ch.name.toLowerCase().includes(q)) return true;
          if (ch.group.toLowerCase().includes(q)) return true;
          const progs = getProgramsForChannel(epgMap, ch);
          const { current } = getCurrentAndNextProgram(progs, nowMs);
          return Boolean(current?.title.toLowerCase().includes(q));
        });
    return list.slice(0, 50);
  }, [channels, epgMap, nowMs, query]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Search size={20} />
            <h2>Buscar Canais ou Programas</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="search-input-wrap">
          <Search size={18} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Digite o nome do canal, categoria ou programa atual..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) {
                onSelectChannel(results[0]);
                onClose();
              }
            }}
          />
        </div>

        <div className="search-results-list">
          {results.length === 0 ? (
            <div className="search-empty">Nenhum canal correspondente encontrado.</div>
          ) : (
            results.map((ch) => {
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
          )}
        </div>
      </div>
    </div>
  );
};
