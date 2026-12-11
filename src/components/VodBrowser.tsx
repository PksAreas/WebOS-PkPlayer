/**
 * VodBrowser — Grade de cartões para Filmes (VOD) e Séries.
 * As categorias ficam na sidebar esquerda principal (App.tsx).
 * Navegável completamente pelo D-pad do controle LG webOS.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Tv2, Star, Loader2, AlertCircle } from 'lucide-react';
import { VodStream, Series, AppMode } from '../types/iptv';

// ─── Props ──────────────────────────────────────────────────────────────────

interface VodBrowserProps {
  mode: 'movies' | 'series';
  items: (VodStream | Series)[];
  loading: boolean;
  error: string | null;
  selectedCategoryId: string;
  onSelectItem: (item: VodStream | Series) => void;
  /** Quando true, o foco do D-pad está neste grid de pôsteres */
  isGridFocused: boolean;
  /** Chamado quando o usuário navega para a esquerda saindo da primeira coluna do grid */
  onExitToCategories: () => void;
  /** Índice no grid com foco */
  focusedIndex: number;
  onFocusedIndexChange: (i: number) => void;
}

// ─── Poster de item ──────────────────────────────────────────────────────────

const VodPoster = React.memo<{
  item: VodStream | Series;
  mode: AppMode;
  isFocused: boolean;
  onSelect: (item: VodStream | Series) => void;
  itemRef?: React.Ref<HTMLButtonElement>;
}>(({ item, mode, isFocused, onSelect, itemRef }) => {
  const isMovie = mode === 'movies';
  const title = item.name;
  const cover = isMovie
    ? (item as VodStream).stream_icon
    : (item as Series).cover;
  const rating = item.rating;
  const year = isMovie
    ? ((item as VodStream).release_date || (item as VodStream).year || '')
        .toString()
        .slice(0, 4)
    : (item as Series).release_date?.slice(0, 4) || '';

  const [imgError, setImgError] = useState(false);

  const initials = title
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

  return (
    <button
      ref={itemRef}
      type="button"
      className={`vod-poster-btn ${isFocused ? 'is-focused' : ''}`}
      onClick={() => onSelect(item)}
      tabIndex={isFocused ? 0 : -1}
    >
      <div className="vod-poster-img-wrap">
        {cover && !imgError ? (
          <img
            src={cover}
            alt={title}
            className="vod-poster-img"
            onError={() => setImgError(true)}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="vod-poster-placeholder">
            {isMovie ? <Film size={32} /> : <Tv2 size={32} />}
            <span className="vod-poster-initials">{initials}</span>
          </div>
        )}
        {rating && (
          <span className="vod-poster-badge">
            <Star size={10} />
            {Number(rating).toFixed(1)}
          </span>
        )}
      </div>
      <div className="vod-poster-info">
        <span className="vod-poster-title">{title}</span>
        {year && <span className="vod-poster-year">{year}</span>}
      </div>
    </button>
  );
});

// ─── Componente principal ────────────────────────────────────────────────────

export const VodBrowser: React.FC<VodBrowserProps> = ({
  mode,
  items,
  loading,
  error,
  selectedCategoryId,
  onSelectItem,
  isGridFocused,
  onExitToCategories,
  focusedIndex,
  onFocusedIndexChange,
}) => {
  const focusedItemRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const PAGE_SIZE = 36;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Reseta a paginação ao trocar de categoria ou lista
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    if (gridRef.current) gridRef.current.scrollTop = 0;
  }, [selectedCategoryId, items]);

  // Carrega mais itens sob demanda ao navegar com o controle remoto perto do final do lote
  useEffect(() => {
    if (isGridFocused && focusedIndex >= visibleCount - 12 && visibleCount < items.length) {
      setVisibleCount((prev) => Math.min(items.length, prev + PAGE_SIZE));
    }
  }, [focusedIndex, isGridFocused, visibleCount, items.length]);

  const handleGridScroll = useCallback(() => {
    const el = gridRef.current;
    if (!el || visibleCount >= items.length) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
      setVisibleCount((prev) => Math.min(items.length, prev + PAGE_SIZE));
    }
  }, [visibleCount, items.length]);

  const visibleItems = React.useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount],
  );

  // Auto-scroll do grid ao mover foco
  useEffect(() => {
    if (isGridFocused && focusedItemRef.current) {
      focusedItemRef.current.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      focusedItemRef.current.focus();
    }
  }, [focusedIndex, isGridFocused]);

  const COLS = 6; // colunas no grid

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isGridFocused) return;
      const { key, keyCode } = e;
      const isUp = key === 'ArrowUp' || keyCode === 38;
      const isDown = key === 'ArrowDown' || keyCode === 40;
      const isLeft = key === 'ArrowLeft' || keyCode === 37;
      const isRight = key === 'ArrowRight' || keyCode === 39;
      const isEnter = key === 'Enter' || keyCode === 13;

      const total = items.length;
      if (isLeft) {
        e.preventDefault();
        if (focusedIndex % COLS === 0) {
          onExitToCategories();
        } else {
          onFocusedIndexChange(focusedIndex - 1);
        }
      } else if (isRight) {
        e.preventDefault();
        if (focusedIndex < total - 1) onFocusedIndexChange(focusedIndex + 1);
      } else if (isUp) {
        e.preventDefault();
        if (focusedIndex - COLS >= 0) {
          onFocusedIndexChange(focusedIndex - COLS);
        } else {
          onExitToCategories();
        }
      } else if (isDown) {
        e.preventDefault();
        if (focusedIndex + COLS < total) onFocusedIndexChange(focusedIndex + COLS);
      } else if (isEnter) {
        e.preventDefault();
        const item = items[focusedIndex];
        if (item) onSelectItem(item);
      }
    },
    [
      isGridFocused,
      focusedIndex,
      items,
      onExitToCategories,
      onFocusedIndexChange,
      onSelectItem,
    ],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="vod-browser">
      <div
        className={`vod-grid-area ${isGridFocused ? 'is-zone-active' : ''}`}
        ref={gridRef}
        onScroll={handleGridScroll}
      >
        {loading ? (
          <div className="vod-state-box">
            <Loader2 size={40} className="spin-icon" />
            <span>Carregando {mode === 'movies' ? 'filmes' : 'séries'}…</span>
          </div>
        ) : error ? (
          <div className="vod-state-box vod-error">
            <AlertCircle size={36} />
            <span>{error}</span>
            <small>Verifique se a lista é do tipo Xtream Codes e tem VOD habilitado.</small>
          </div>
        ) : items.length === 0 ? (
          <div className="vod-state-box">
            {mode === 'movies' ? <Film size={40} /> : <Tv2 size={40} />}
            <span>Nenhum título disponível nesta categoria.</span>
          </div>
        ) : (
          <>
            <div className="vod-grid">
              {visibleItems.map((item, idx) => {
                const id = 'stream_id' in item ? item.stream_id : (item as Series).series_id;
                const isFocused = isGridFocused && idx === focusedIndex;
                return (
                  <VodPoster
                    key={`${mode}-${id}`}
                    item={item}
                    mode={mode}
                    isFocused={isFocused}
                    onSelect={onSelectItem}
                    itemRef={isFocused ? focusedItemRef : undefined}
                  />
                );
              })}
            </div>
            {visibleCount < items.length && (
              <div className="vod-load-more-hint">
                Exibindo {visibleItems.length} de {items.length} títulos — desça para carregar mais
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
