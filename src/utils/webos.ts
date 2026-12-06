/**
 * Utilitários de integração com LG webOS TV (controle remoto, botão Voltar e detecção de ambiente).
 */

interface WebOSSystem {
  platformBack?: () => void;
  close?: () => void;
  stageReady?: () => void;
  activate?: () => void;
  launchParams?: string;
}

export interface WebOSDeepLinkParams {
  /** 'last' para retomar imediatamente o último canal assistido */
  action?: 'last';
  /** ID do canal (ex: 'xt-12345', 'demo-1') */
  channelId?: string;
  /** Número do canal (ex: 1, 12) */
  channelNumber?: number;
  /** Nome (ou parte do nome) do canal */
  channelName?: string;
  /** Grupo/categoria alvo (ex: 'FAV', 'RECENT', 'Esportes') */
  group?: string;
  /** Modo do app */
  mode?: 'live' | 'movies' | 'series';
  /** Abrir direto em tela cheia (padrão: true quando sintonizar canal) */
  fullscreen?: boolean;
  /** ID da playlist salva a ativar antes de sintonizar */
  playlistId?: string;
  /** URL direta de stream para reprodução imediata */
  streamUrl?: string;
  /** Título opcional ao usar streamUrl */
  title?: string;
  /** Logo opcional ao usar streamUrl */
  logo?: string;
}

declare global {
  interface Window {
    webOSSystem?: WebOSSystem;
    PalmSystem?: WebOSSystem;
  }
}

export const WEBOS_KEYS = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  ENTER: 13,
  BACK: 461,
  ESCAPE: 27,
  BACKSPACE: 8,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
  PLAY: 415,
  PAUSE: 19,
  STOP: 413,
  REWIND: 412,
  FAST_FORWARD: 417,
  INFO: 457,
  CHANNEL_UP: 427,
  CHANNEL_DOWN: 428,
  GUIDE: 458,
  MENU: 18,
} as const;

export function isWebOS(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.webOSSystem || window.PalmSystem || /web0s|webos/i.test(navigator.userAgent));
}

export function notifyWebOSReady(): void {
  try {
    window.webOSSystem?.stageReady?.();
  } catch {
    // Ignora fora do ambiente webOS
  }
}

export function triggerPlatformBack(): void {
  try {
    if (window.webOSSystem?.platformBack) {
      window.webOSSystem.platformBack();
    } else if (window.PalmSystem?.platformBack) {
      window.PalmSystem.platformBack();
    }
  } catch {
    // Fallback silencioso no navegador desktop
  }
}

export function isBackKey(e: KeyboardEvent): boolean {
  return (
    e.keyCode === WEBOS_KEYS.BACK ||
    e.keyCode === WEBOS_KEYS.ESCAPE ||
    e.keyCode === WEBOS_KEYS.BACKSPACE ||
    e.key === 'Escape' ||
    e.key === 'GoBack' ||
    e.key === 'BrowserBack'
  );
}

export function isUpKey(e: KeyboardEvent): boolean {
  return e.key === 'ArrowUp' || e.key === 'Up' || e.keyCode === WEBOS_KEYS.UP;
}

export function isDownKey(e: KeyboardEvent): boolean {
  return e.key === 'ArrowDown' || e.key === 'Down' || e.keyCode === WEBOS_KEYS.DOWN;
}

export function isLeftKey(e: KeyboardEvent): boolean {
  return e.key === 'ArrowLeft' || e.key === 'Left' || e.keyCode === WEBOS_KEYS.LEFT;
}

export function isRightKey(e: KeyboardEvent): boolean {
  return e.key === 'ArrowRight' || e.key === 'Right' || e.keyCode === WEBOS_KEYS.RIGHT;
}

export function isEnterKey(e: KeyboardEvent): boolean {
  return e.key === 'Enter' || e.keyCode === WEBOS_KEYS.ENTER;
}

function parseBool(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
  }
  return undefined;
}

function parseString(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed || undefined;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  return undefined;
}

/**
 * Converte payload JSON (webOS launchParams / webOSRelaunch) ou objeto em WebOSDeepLinkParams.
 */
export function parseDeepLinkParams(raw: unknown): WebOSDeepLinkParams | null {
  if (!raw) return null;

  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }

  if (!obj) return null;

  // Suporta payload aninhado em "params" ou "target" caso enviado por launchers externos
  const nested =
    obj.params && typeof obj.params === 'object' && !Array.isArray(obj.params)
      ? (obj.params as Record<string, unknown>)
      : null;
  const src: Record<string, unknown> = nested ? { ...obj, ...nested } : obj;

  const result: WebOSDeepLinkParams = {};

  const actionRaw = (parseString(src.action) || parseString(src.target))?.toLowerCase();
  const resumeLast = parseBool(src.resumeLast) ?? parseBool(src.resumePlayback);
  if (actionRaw === 'last' || actionRaw === 'resume' || actionRaw === 'recent' || resumeLast) {
    result.action = 'last';
  }

  const contentId = parseString(src.channelId) || parseString(src.contentId);
  if (contentId) {
    if (contentId.toLowerCase() === 'last') {
      result.action = 'last';
    } else {
      result.channelId = contentId;
    }
  }

  const rawChNum = src.channelNumber ?? src.channelNo ?? src.channel;
  if (rawChNum !== undefined && rawChNum !== null && rawChNum !== '') {
    const asNum = Number(rawChNum);
    if (Number.isInteger(asNum) && asNum > 0) {
      result.channelNumber = asNum;
    } else if (typeof rawChNum === 'string' && rawChNum.trim()) {
      result.channelName = rawChNum.trim();
    }
  }

  const channelName = parseString(src.channelName) || parseString(src.name);
  if (channelName) result.channelName = channelName;

  const group = parseString(src.group) || parseString(src.category);
  if (group) result.group = group;

  const modeRaw = parseString(src.mode)?.toLowerCase();
  if (modeRaw === 'live' || modeRaw === 'movies' || modeRaw === 'series') {
    result.mode = modeRaw;
  }

  const fullscreen = parseBool(src.fullscreen);
  if (fullscreen !== undefined) result.fullscreen = fullscreen;

  const playlistId = parseString(src.playlistId);
  if (playlistId) result.playlistId = playlistId;

  const streamUrl = parseString(src.streamUrl) || parseString(src.url);
  if (streamUrl && /^https?:\/\//i.test(streamUrl)) {
    result.streamUrl = streamUrl;
  }

  const title = parseString(src.title);
  if (title) result.title = title;

  const logo = parseString(src.logo);
  if (logo) result.logo = logo;

  const hasAny = Object.keys(result).length > 0;
  return hasAny ? result : null;
}

/**
 * Lê parâmetros iniciais de deep-link (webOSSystem.launchParams, PalmSystem.launchParams ou URL query).
 */
export function getInitialWebOSLaunchParams(): WebOSDeepLinkParams | null {
  if (typeof window === 'undefined') return null;

  const sysParams = window.webOSSystem?.launchParams || window.PalmSystem?.launchParams;
  const fromSystem = parseDeepLinkParams(sysParams);
  if (fromSystem) return fromSystem;

  // Fallback para testes no navegador desktop via query string (?action=last&fullscreen=true)
  try {
    const search = new URLSearchParams(window.location.search);
    if ([...search.keys()].length > 0) {
      const obj: Record<string, string> = {};
      search.forEach((value, key) => {
        obj[key] = value;
      });
      return parseDeepLinkParams(obj);
    }
  } catch {
    // Ignora
  }

  return null;
}

/**
 * Escuta eventos de lançamento e relançamento do LG webOS (webOSLaunch / webOSRelaunch).
 */
export function subscribeWebOSDeepLink(
  onDeepLink: (params: WebOSDeepLinkParams) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastSerialized = '';
  let lastTimestamp = 0;

  const handleEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<unknown>;
    const raw =
      customEv.detail ??
      window.webOSSystem?.launchParams ??
      window.PalmSystem?.launchParams;
    const parsed = parseDeepLinkParams(raw);
    if (!parsed) return;

    // Evita disparo duplicado quando o mesmo evento chega em document e window
    const serialized = JSON.stringify(parsed);
    const now = Date.now();
    if (serialized === lastSerialized && now - lastTimestamp < 400) return;
    lastSerialized = serialized;
    lastTimestamp = now;

    try {
      window.webOSSystem?.activate?.();
    } catch {
      // Ignora fora do ambiente webOS
    }

    onDeepLink(parsed);
  };

  document.addEventListener('webOSLaunch', handleEvent);
  document.addEventListener('webOSRelaunch', handleEvent);
  window.addEventListener('webOSLaunch', handleEvent);
  window.addEventListener('webOSRelaunch', handleEvent);

  return () => {
    document.removeEventListener('webOSLaunch', handleEvent);
    document.removeEventListener('webOSRelaunch', handleEvent);
    window.removeEventListener('webOSLaunch', handleEvent);
    window.removeEventListener('webOSRelaunch', handleEvent);
  };
}
