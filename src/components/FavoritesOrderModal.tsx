import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Star, Trash2, X } from 'lucide-react';
import { Channel } from '../types/iptv';
import { ChannelLogo } from './ChannelLogo';
import { isBackKey, isDownKey, isEnterKey, isUpKey, WEBOS_KEYS } from '../utils/webos';

interface FavoritesOrderModalProps {
  favoriteChannels: Channel[];
  onReorder: (nextIds: string[]) => void;
  onRemove: (channelId: string) => void;
  onClose: () => void;
}

export const FavoritesOrderModal: React.FC<FavoritesOrderModalProps> = ({
  favoriteChannels,
  onReorder,
  onRemove,
  onClose,
}) => {
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [isMoving, setIsMoving] = useState(false);
  const focusedRowRef = useRef<HTMLDivElement | null>(null);

  // Ajusta o índice se algum item for removido
  useEffect(() => {
    if (focusedIdx >= favoriteChannels.length) {
      setFocusedIdx(Math.max(0, favoriteChannels.length - 1));
    }
  }, [favoriteChannels.length, focusedIdx]);

  useEffect(() => {
    focusedRowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focusedIdx]);

  const moveItem = useCallback(
    (fromIndex: number, delta: -1 | 1) => {
      const toIndex = fromIndex + delta;
      if (toIndex < 0 || toIndex >= favoriteChannels.length) return;
      const next = [...favoriteChannels];
      const [item] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, item);
      onReorder(next.map((c) => c.id));
      setFocusedIdx(toIndex);
    },
    [favoriteChannels, onReorder],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (isMoving) {
          setIsMoving(false);
        } else {
          onClose();
        }
        return;
      }

      if (!favoriteChannels.length) return;

      if (isUpKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (isMoving) {
          moveItem(focusedIdx, -1);
        } else {
          setFocusedIdx((i) => Math.max(0, i - 1));
        }
        return;
      }

      if (isDownKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (isMoving) {
          moveItem(focusedIdx, 1);
        } else {
          setFocusedIdx((i) => Math.min(favoriteChannels.length - 1, i + 1));
        }
        return;
      }

      if (isEnterKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        setIsMoving((m) => !m);
        return;
      }

      if (e.keyCode === WEBOS_KEYS.YELLOW || e.key === 'ColorF2Yellow') {
        e.preventDefault();
        e.stopPropagation();
        const target = favoriteChannels[focusedIdx];
        if (target) {
          setIsMoving(false);
          onRemove(target.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [favoriteChannels, focusedIdx, isMoving, moveItem, onClose, onRemove]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-md fav-order-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Star size={20} className="fav-header-star" />
            <h2>Editar Ordem dos Favoritos</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="fav-order-hint">
          {isMoving ? (
            <span className="is-moving-hint">
              Modo Mover ativo: use <b>▲ / ▼</b> para posicionar e <b>OK</b> para soltar.
            </span>
          ) : (
            <span>
              Selecione um canal com <b>OK</b> para mover com <b>▲ / ▼</b> • <b>Amarelo</b>{' '}
              remove dos favoritos
            </span>
          )}
        </div>

        <div className="fav-order-list">
          {favoriteChannels.length === 0 ? (
            <div className="fav-order-empty">
              Nenhum canal favorito encontrado na lista carregada.
            </div>
          ) : (
            favoriteChannels.map((ch, idx) => {
              const isFocused = idx === focusedIdx;
              const isGrabbed = isFocused && isMoving;
              return (
                <div
                  key={ch.id}
                  ref={isFocused ? focusedRowRef : undefined}
                  className={`fav-order-row ${isFocused ? 'has-focus' : ''} ${
                    isGrabbed ? 'is-grabbed' : ''
                  }`}
                  onClick={() => {
                    setFocusedIdx(idx);
                    setIsMoving((m) => (isFocused ? !m : true));
                  }}
                >
                  <div className="fav-order-left">
                    <GripVertical size={16} className="fav-grip-icon" />
                    <span className="fav-pos-num">{idx + 1}</span>
                    <ChannelLogo name={ch.name} logo={ch.logo} size="sm" />
                    <div className="fav-ch-meta">
                      <strong>{ch.name}</strong>
                      <span>
                        Canal {ch.number} • {ch.group}
                      </span>
                    </div>
                  </div>

                  <div className="fav-order-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      title="Mover para cima"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={idx === favoriteChannels.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      title="Mover para baixo"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-danger-btn"
                      onClick={() => onRemove(ch.id)}
                      title="Remover dos Favoritos"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="fav-order-footer">
          <button type="button" className="btn-primary" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
