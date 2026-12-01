import { Channel } from '../types/iptv';

export interface ParsedM3U {
  channels: Channel[];
  epgUrl?: string;
}

const ATTR_REGEX = /([a-zA-Z0-9_-]+)="([^"]*)"/g;

function inferStreamType(url: string): Channel['streamType'] {
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8')) return 'hls';
  if (lower.endsWith('.ts') || lower.includes('.ts?')) return 'ts';
  if (lower.endsWith('.mp4') || lower.includes('.mp4?')) return 'mp4';
  return 'auto';
}

/**
 * Faz o parse de playlists M3U / M3U8 estendidas (#EXTINF, #EXTGRP, url-tvg / x-tvg-url).
 */
export function parseM3U(content: string): ParsedM3U {
  const lines = content.split(/\r?\n/);
  const channels: Channel[] = [];
  let epgUrl: string | undefined;

  let pendingAttrs: Record<string, string> = {};
  let pendingName = '';
  let pendingGroup = '';
  let hasExtInf = false;
  let seq = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTM3U')) {
      ATTR_REGEX.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = ATTR_REGEX.exec(line)) !== null) {
        const key = match[1].toLowerCase();
        if ((key === 'url-tvg' || key === 'x-tvg-url') && match[2].trim()) {
          epgUrl = match[2].split(',')[0].trim();
        }
      }
      continue;
    }

    if (line.startsWith('#EXTGRP:')) {
      pendingGroup = line.slice(8).trim();
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      hasExtInf = true;
      pendingAttrs = {};
      ATTR_REGEX.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = ATTR_REGEX.exec(line)) !== null) {
        pendingAttrs[match[1].toLowerCase()] = match[2].trim();
      }
      const commaIdx = line.lastIndexOf(',');
      pendingName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    // Linha de URL do stream
    if (hasExtInf || /^https?:\/\//i.test(line)) {
      const chnoRaw = pendingAttrs['tvg-chno'] || pendingAttrs['channel-id'];
      const parsedNo = chnoRaw ? parseInt(chnoRaw, 10) : NaN;
      const number = Number.isFinite(parsedNo) && parsedNo > 0 ? parsedNo : seq;
      const name = pendingName || pendingAttrs['tvg-name'] || `Canal ${number}`;
      const group = pendingAttrs['group-title'] || pendingGroup || 'Sem Categoria';

      channels.push({
        id: `m3u-${seq}-${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}`,
        number,
        name,
        url: line,
        logo: pendingAttrs['tvg-logo'] || undefined,
        group,
        tvgId: pendingAttrs['tvg-id'] || undefined,
        tvgName: pendingAttrs['tvg-name'] || name,
        streamType: inferStreamType(line),
      });

      seq += 1;
      hasExtInf = false;
      pendingAttrs = {};
      pendingName = '';
      pendingGroup = '';
    }
  }

  return { channels, epgUrl };
}
