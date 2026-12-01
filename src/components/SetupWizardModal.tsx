import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Link2,
  Play,
  Server,
  Sparkles,
  Tv,
} from 'lucide-react';
import { AppSettings, PlaylistSource } from '../types/iptv';

interface SetupWizardModalProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onCompleteWithPlaylist: (playlist: PlaylistSource | null) => void;
}

type WizardSourceChoice = 'xtream' | 'm3u' | 'demo';

export const SetupWizardModal: React.FC<SetupWizardModalProps> = ({
  settings,
  onUpdateSettings,
  onCompleteWithPlaylist,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [choice, setChoice] = useState<WizardSourceChoice>('xtream');

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [epgUrl, setEpgUrl] = useState('');
  const [streamFormat, setStreamFormat] = useState<'m3u8' | 'ts'>('m3u8');
  const [formError, setFormError] = useState<string | null>(null);

  // Move foco para o primeiro controle interativo sempre que mudar de etapa
  useEffect(() => {
    const t = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(
        '.setup-wizard-card [data-modal-autofocus="true"]',
      );
      target?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [step]);

  const handleSelectSource = (selected: WizardSourceChoice) => {
    setChoice(selected);
    setFormError(null);
    if (selected === 'demo') {
      setStep(3);
    } else {
      setStep(2);
    }
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      setFormError('Informe a URL do servidor ou da lista M3U.');
      return;
    }
    if (choice === 'xtream' && (!username.trim() || !password.trim())) {
      setFormError('Informe usuário e senha do Xtream Codes.');
      return;
    }
    setFormError(null);
    setStep(3);
  };

  const handleFinish = () => {
    if (choice === 'demo') {
      onCompleteWithPlaylist(null);
      return;
    }

    const newPlaylist: PlaylistSource = {
      id: `pl-${Date.now()}`,
      name:
        name.trim() ||
        (choice === 'xtream' ? 'Minha Lista Xtream' : 'Minha Lista M3U'),
      type: choice,
      url: url.trim(),
      username: choice === 'xtream' ? username.trim() : undefined,
      password: choice === 'xtream' ? password.trim() : undefined,
      epgUrl: epgUrl.trim() || undefined,
      streamFormat: choice === 'xtream' ? streamFormat : undefined,
    };

    onCompleteWithPlaylist(newPlaylist);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-lg setup-wizard-card" onClick={(e) => e.stopPropagation()}>
        {/* Cabeçalho do Wizard */}
        <div className="wizard-header">
          <div className="wizard-brand">
            <Tv size={26} />
            <div>
              <h2>Bem-vindo ao WebOS-PkPlayer</h2>
              <p>Configuração inicial rápida pelo controle remoto</p>
            </div>
          </div>

          <div className="wizard-steps-indicator">
            <span className={`wizard-step-pill ${step === 1 ? 'is-active' : 'is-done'}`}>
              1. Fonte
            </span>
            <span
              className={`wizard-step-pill ${
                step === 2 ? 'is-active' : step > 2 ? 'is-done' : ''
              }`}
            >
              2. Acesso
            </span>
            <span className={`wizard-step-pill ${step === 3 ? 'is-active' : ''}`}>
              3. Preferências
            </span>
          </div>
        </div>

        {/* ETAPA 1: Escolha do tipo de fonte */}
        {step === 1 && (
          <div className="wizard-body">
            <div className="wizard-intro">
              <h3>Como você deseja carregar seus canais?</h3>
              <p>
                Escolha sua lista IPTV abaixo. Você poderá adicionar ou alterar listas a
                qualquer momento pelo <b>Botão Azul</b>.
              </p>
            </div>

            <div className="wizard-source-grid">
              <button
                type="button"
                data-modal-autofocus="true"
                className={`wizard-source-card ${choice === 'xtream' ? 'is-selected' : ''}`}
                onClick={() => handleSelectSource('xtream')}
              >
                <div className="wizard-source-icon">
                  <Server size={26} />
                </div>
                <strong>Xtream Codes API</strong>
                <span>
                  Servidor, usuário e senha. Libera TV ao Vivo, Guia EPG, Filmes (VOD) e
                  Séries.
                </span>
              </button>

              <button
                type="button"
                className={`wizard-source-card ${choice === 'm3u' ? 'is-selected' : ''}`}
                onClick={() => handleSelectSource('m3u')}
              >
                <div className="wizard-source-icon">
                  <Link2 size={26} />
                </div>
                <strong>Link M3U / M3U8</strong>
                <span>
                  URL direta da sua playlist M3U com suporte opcional a guia EPG XMLTV.
                </span>
              </button>

              <button
                type="button"
                className={`wizard-source-card ${choice === 'demo' ? 'is-selected' : ''}`}
                onClick={() => handleSelectSource('demo')}
              >
                <div className="wizard-source-icon">
                  <Sparkles size={26} />
                </div>
                <strong>Testar com Lista Demo</strong>
                <span>
                  Carrega canais públicos HLS gratuitos para conhecer o guia e o player
                  agora.
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: Credenciais / URL */}
        {step === 2 && (
          <form className="wizard-body" onSubmit={handleStep2Next}>
            <div className="wizard-intro">
              <h3>
                {choice === 'xtream'
                  ? 'Conectar servidor Xtream Codes'
                  : 'Adicionar Link M3U / M3U8'}
              </h3>
              <p>Preencha os dados da sua lista. Ao concluir, a lista demo inicial será removida.</p>
            </div>

            {formError && <div className="modal-alert is-error">{formError}</div>}

            <div className="form-grid">
              <label>
                Nome da Lista (opcional)
                <input
                  type="text"
                  data-modal-autofocus="true"
                  placeholder="Ex: TV Sala"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <label>
                {choice === 'xtream' ? 'URL do Servidor (http://...)' : 'URL da Playlist M3U/M3U8'}
                <input
                  type="url"
                  placeholder={
                    choice === 'xtream'
                      ? 'http://servidor.exemplo.com:8080'
                      : 'http://servidor.com/lista.m3u8'
                  }
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>

              {choice === 'xtream' && (
                <>
                  <label>
                    Usuário
                    <input
                      type="text"
                      placeholder="seu_usuario"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </label>
                  <label>
                    Senha
                    <input
                      type="password"
                      placeholder="sua_senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <div className="form-field-block">
                    <span className="form-field-label">Formato de Stream</span>
                    <div className="segmented-btn-group">
                      <button
                        type="button"
                        className={`seg-btn ${streamFormat === 'm3u8' ? 'is-active' : ''}`}
                        onClick={() => setStreamFormat('m3u8')}
                      >
                        HLS (.m3u8) — Recomendado
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${streamFormat === 'ts' ? 'is-active' : ''}`}
                        onClick={() => setStreamFormat('ts')}
                      >
                        MPEG-TS (.ts)
                      </button>
                    </div>
                  </div>
                </>
              )}

              {choice === 'm3u' && (
                <label className="form-full">
                  URL do EPG XMLTV (opcional)
                  <input
                    type="url"
                    placeholder="http://servidor.com/epg.xml"
                    value={epgUrl}
                    onChange={(e) => setEpgUrl(e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="wizard-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={16} />
                Voltar
              </button>
              <button type="submit" className="btn-primary">
                Continuar
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}

        {/* ETAPA 3: Preferências e Conclusão */}
        {step === 3 && (
          <div className="wizard-body">
            <div className="wizard-intro">
              <h3>Quase pronto! Ajuste suas preferências</h3>
              <p>
                Fonte selecionada:{' '}
                <b>
                  {choice === 'demo'
                    ? 'Lista Demo (Canais Públicos HLS)'
                    : name.trim() || (choice === 'xtream' ? 'Minha Lista Xtream' : 'Minha Lista M3U')}
                </b>
              </p>
            </div>

            <div className="settings-list">
              <label className="setting-row">
                <div>
                  <strong>Tela cheia no 2º OK</strong>
                  <p>No guia, o 1º OK abre o preview e o 2º OK abre em tela cheia.</p>
                </div>
                <input
                  type="checkbox"
                  data-modal-autofocus="true"
                  checked={settings.defaultFullscreenOnSelect}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      defaultFullscreenOnSelect: e.target.checked,
                    })
                  }
                />
              </label>

              <label className="setting-row">
                <div>
                  <strong>Reproduzir último canal ao abrir</strong>
                  <p>Sintoniza automaticamente o último canal assistido ao iniciar o app.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoPlayLastChannel}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, autoPlayLastChannel: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="wizard-summary-box">
              <CheckCircle2 size={18} />
              <span>
                Dica rápida: use o <b>Botão Amarelo</b> para favoritar canais e o{' '}
                <b>Botão Azul</b> para gerenciar listas.
              </span>
            </div>

            <div className="wizard-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setStep(choice === 'demo' ? 1 : 2)}
              >
                <ArrowLeft size={16} />
                Voltar
              </button>
              <button type="button" className="btn-primary" onClick={handleFinish}>
                <Play size={16} />
                Começar a Assistir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
