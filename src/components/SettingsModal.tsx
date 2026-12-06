import React, { useState } from 'react';
import { AlertTriangle, ArrowUpDown, Keyboard, RotateCcw, Settings, X } from 'lucide-react';
import { AppSettings } from '../types/iptv';

interface SettingsModalProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onClose: () => void;
  onFactoryReset: () => void;
  onOpenFavoritesOrder?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
  onFactoryReset,
  onOpenFavoritesOrder,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Settings size={20} />
            <h2>Configurações & Controle Remoto</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="settings-list">
          <label className="setting-row-col">
            <div>
              <strong>Proxy CORS (opcional para navegador PC)</strong>
              <p>
                No navegador desktop, servidores IPTV sem cabeçalho CORS podem exigir um
                proxy local (ex: <code>http://localhost:8080/</code>). Na TV LG webOS
                empacotada, deixe vazio.
              </p>
            </div>
            <input
              type="text"
              data-modal-autofocus="true"
              placeholder="Deixe vazio na TV LG"
              value={settings.corsProxy}
              onChange={(e) => onChange({ ...settings, corsProxy: e.target.value })}
            />
          </label>

          <div className="setting-row">
            <div>
              <strong>Ajuste de Fuso do EPG (horas)</strong>
              <p>Corrige diferença de horário entre o XMLTV e o horário local da TV.</p>
            </div>
            <div className="stepper-control">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() =>
                  onChange({
                    ...settings,
                    epgOffsetHours: Math.max(-12, settings.epgOffsetHours - 1),
                  })
                }
              >
                -1h
              </button>
              <span className="stepper-value">
                {settings.epgOffsetHours > 0
                  ? `+${settings.epgOffsetHours}h`
                  : `${settings.epgOffsetHours}h`}
              </span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() =>
                  onChange({
                    ...settings,
                    epgOffsetHours: Math.min(12, settings.epgOffsetHours + 1),
                  })
                }
              >
                +1h
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <strong>Opacidade do EPG sobreposto (Tela Cheia)</strong>
              <p>Define o nível de transparência do Guia EPG quando aberto sobre o canal.</p>
            </div>
            <div className="stepper-control">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() =>
                  onChange({
                    ...settings,
                    epgOverlayOpacity: Math.max(20, (settings.epgOverlayOpacity ?? 65) - 5),
                  })
                }
              >
                -5%
              </button>
              <span className="stepper-value">{settings.epgOverlayOpacity ?? 65}%</span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() =>
                  onChange({
                    ...settings,
                    epgOverlayOpacity: Math.min(95, (settings.epgOverlayOpacity ?? 65) + 5),
                  })
                }
              >
                +5%
              </button>
            </div>
          </div>

          <label className="setting-row">
            <div>
              <strong>Usar player HLS nativo na TV webOS</strong>
              <p>Usa decodificador de hardware da LG quando disponível para HLS.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.preferNativeHlsOnWebOS}
              onChange={(e) =>
                onChange({ ...settings, preferNativeHlsOnWebOS: e.target.checked })
              }
            />
          </label>

          <label className="setting-row">
            <div>
              <strong>Reproduzir último canal ao abrir</strong>
              <p>Inicia automaticamente o último canal assistido ao carregar a lista.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayLastChannel}
              onChange={(e) =>
                onChange({ ...settings, autoPlayLastChannel: e.target.checked })
              }
            />
          </label>

          <label className="setting-row">
            <div>
              <strong>Tela cheia no 2º clique / OK</strong>
              <p>
                No guia, o 1º OK inicia o preview do canal e o 2º OK abre em tela cheia.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.defaultFullscreenOnSelect}
              onChange={(e) =>
                onChange({ ...settings, defaultFullscreenOnSelect: e.target.checked })
              }
            />
          </label>

          <label className="setting-row">
            <div>
              <strong>Autoplay no próximo episódio (Séries)</strong>
              <p>
                Inicia automaticamente o próximo episódio ao terminar o episódio atual.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayNextEpisode ?? true}
              onChange={(e) =>
                onChange({ ...settings, autoPlayNextEpisode: e.target.checked })
              }
            />
          </label>

          {onOpenFavoritesOrder && (
            <div className="setting-row">
              <div>
                <strong>Ordem dos Canais Favoritos</strong>
                <p>Reordene livremente ou remova canais da sua lista de Favoritos.</p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={onOpenFavoritesOrder}
              >
                <ArrowUpDown size={15} />
                Organizar Favoritos
              </button>
            </div>
          )}
        </div>

        <div className="remote-legend">
          <div className="remote-legend-title">
            <Keyboard size={16} />
            <strong>Atalhos do Controle Remoto LG / Teclado</strong>
          </div>
          <div className="remote-legend-grid">
            <span><b>Setas</b>: Navegar Menu (◀), Grupos, Canais e EPG</span>
            <span><b>OK / Enter</b>: Preview / Tela Cheia / OSD</span>
            <span><b>Voltar / Esc</b>: Guia TV / Sair da Tela Cheia</span>
            <span><b>Ch+ / Ch- (PgUp/PgDn)</b>: Trocar canal</span>
            <span><b>0 - 9</b>: Digitar número do canal</span>
            <span><b>Botão Amarelo</b>: Salvar canal nos Favoritos</span>
            <span><b>Botão Vermelho</b>: Atualizar Lista e EPG</span>
            <span><b>Botão Verde</b>: Buscar canais</span>
            <span><b>Botão Azul</b>: Gerenciar Listas</span>
          </div>
        </div>

        <div className="factory-reset-box">
          <div>
            <strong>Restaurar Padrão de Fábrica</strong>
            <p>
              Remove todas as listas salvas, favoritos, recentes e configurações, e
              reabre o assistente de configuração inicial.
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              className="btn-danger-outline"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={15} />
              Resetar App
            </button>
          ) : (
            <div className="factory-confirm-actions">
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  setConfirmReset(false);
                  onFactoryReset();
                }}
              >
                <AlertTriangle size={15} />
                Confirmar Reset
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setConfirmReset(false)}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
