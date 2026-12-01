/**
 * Utilitários de integração com LG webOS TV (controle remoto, botão Voltar e detecção de ambiente).
 */

interface WebOSSystem {
  platformBack?: () => void;
  close?: () => void;
  stageReady?: () => void;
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
