import React, { useState } from 'react';
import { CheckCircle2, FileUp, Plus, RefreshCw, Trash2, Tv, X } from 'lucide-react';
import { PlaylistSource, PlaylistType } from '../types/iptv';

interface PlaylistModalProps {
  playlists: PlaylistSource[];
  activePlaylistId: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onSelectPlaylist: (playlist: PlaylistSource) => void;
  onAddPlaylist: (playlist: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onRefreshActive: () => void;
  onImportLocalM3U: (name: string, content: string) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  playlists,
  activePlaylistId,
  loading,
  error,
  onClose,
  onSelectPlaylist,
  onAddPlaylist,
  onDeletePlaylist,
  onRefreshActive,
  onImportLocalM3U,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<PlaylistType>('xtream');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [epgUrl, setEpgUrl] = useState('');
  const [streamFormat, setStreamFormat] = useState<'m3u8' | 'ts'>('m3u8');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const newPlaylist: PlaylistSource = {
      id: `pl-${Date.now()}`,
      name: name.trim() || (type === 'xtream' ? 'Minha Lista Xtream' : 'Minha Lista M3U'),
      type,
      url: url.trim(),
      username: type === 'xtream' ? username.trim() : undefined,
      password: type === 'xtream' ? password.trim() : undefined,
      epgUrl: epgUrl.trim() || undefined,
      streamFormat: type === 'xtream' ? streamFormat : undefined,
    };

    onAddPlaylist(newPlaylist);
    setShowForm(false);
    setName('');
    setUrl('');
    setUsername('');
    setPassword('');
    setEpgUrl('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportLocalM3U(file.name.replace(/\.(m3u8?|txt)$/i, ''), reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Tv size={22} />
            <h2>Gerenciador de Listas IPTV</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {error && <div className="modal-alert is-error">{error}</div>}

        <div className="modal-toolbar">
          <button
            type="button"
            data-modal-autofocus="true"
            className="btn-primary"
            onClick={() => setShowForm((v) => !v)}
          >
            <Plus size={16} />
            {showForm ? 'Cancelar Nova Lista' : 'Adicionar Xtream / M3U'}
          </button>

          <label tabIndex={0} className="btn-secondary file-upload-btn">
            <FileUp size={16} />
            Importar .M3U Local
            <input type="file" accept=".m3u,.m3u8,.txt" onChange={handleFileChange} hidden />
          </label>

          <button
            type="button"
            className="btn-secondary"
            disabled={loading}
            onClick={onRefreshActive}
          >
            <RefreshCw size={16} className={loading ? 'spin-icon' : ''} />
            Atualizar Lista e EPG
          </button>
        </div>

        {showForm && (
          <form className="playlist-form" onSubmit={handleSubmit}>
            <div className="form-tabs">
              <button
                type="button"
                autoFocus
                className={type === 'xtream' ? 'is-active' : ''}
                onClick={() => setType('xtream')}
              >
                Xtream Codes API
              </button>
              <button
                type="button"
                className={type === 'm3u' ? 'is-active' : ''}
                onClick={() => setType('m3u')}
              >
                Link M3U / M3U8
              </button>
            </div>

            <div className="form-grid">
              <label>
                Nome da Lista
                <input
                  type="text"
                  placeholder="Ex: TV Sala Principal"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <label>
                {type === 'xtream' ? 'URL do Servidor (http://...)' : 'URL da Playlist M3U/M3U8'}
                <input
                  type="url"
                  required
                  placeholder={
                    type === 'xtream'
                      ? 'http://servidor.exemplo.com:8080'
                      : 'http://servidor.com/lista.m3u8'
                  }
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>

              {type === 'xtream' && (
                <>
                  <label>
                    Usuário
                    <input
                      type="text"
                      required
                      placeholder="usuario"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </label>
                  <label>
                    Senha
                    <input
                      type="password"
                      required
                      placeholder="••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <div className="segmented-field">
                    <span>Formato do Stream</span>
                    <div className="form-tabs">
                      <button
                        type="button"
                        className={streamFormat === 'm3u8' ? 'is-active' : ''}
                        onClick={() => setStreamFormat('m3u8')}
                      >
                        HLS (.m3u8)
                      </button>
                      <button
                        type="button"
                        className={streamFormat === 'ts' ? 'is-active' : ''}
                        onClick={() => setStreamFormat('ts')}
                      >
                        MPEG-TS (.ts)
                      </button>
                    </div>
                  </div>
                </>
              )}

              <label>
                URL do EPG XMLTV (opcional)
                <input
                  type="url"
                  placeholder={
                    type === 'xtream'
                      ? 'Automático (xmltv.php do servidor)'
                      : 'Automático via url-tvg ou informe aqui'
                  }
                  value={epgUrl}
                  onChange={(e) => setEpgUrl(e.target.value)}
                />
              </label>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={loading}>
                Salvar e Carregar Lista
              </button>
            </div>
          </form>
        )}

        <div className="playlist-list">
          {playlists.map((pl) => {
            const isActive = pl.id === activePlaylistId;
            return (
              <div key={pl.id} className={`playlist-item ${isActive ? 'is-active' : ''}`}>
                <button
                  type="button"
                  className="playlist-item-info"
                  onClick={() => onSelectPlaylist(pl)}
                >
                  <div className="playlist-item-title">
                    {isActive && <CheckCircle2 size={18} className="active-check-icon" />}
                    <strong>{pl.name}</strong>
                    <span className="pill-tag">{pl.type.toUpperCase()}</span>
                    {isActive && <span className="pill-active">ATIVA</span>}
                  </div>
                  <div className="playlist-item-sub">
                    <span>{pl.url}</span>
                    {typeof pl.channelCount === 'number' && (
                      <span>• {pl.channelCount} canais</span>
                    )}
                  </div>
                </button>
                <div className="playlist-item-actions">
                  {!isActive && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={loading}
                      onClick={() => onSelectPlaylist(pl)}
                    >
                      Ativar
                    </button>
                  )}
                  {playlists.length > 1 && (
                    <button
                      type="button"
                      className="icon-danger-btn"
                      onClick={() => onDeletePlaylist(pl.id)}
                      title="Remover lista"
                    >
                      <Trash2 size={16} />
                    </button>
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
