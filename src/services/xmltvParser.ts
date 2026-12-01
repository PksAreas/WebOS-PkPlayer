import { Channel, EpgMap, EpgProgram } from '../types/iptv';

/**
 * Converte timestamp XMLTV ("20261130143000 -0300" ou "20261130143000") para epoch ms.
 */
export function parseXmltvTimestamp(raw: string, offsetHours = 0): number {
  const cleaned = raw.trim();
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/.exec(cleaned);
  if (!match) return 0;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  let utcMs = Date.UTC(year, month, day, hour, minute, second);
  if (match[7]) {
    const sign = match[7] === '+' ? 1 : -1;
    const tzHours = Number(match[8]);
    const tzMinutes = Number(match[9]);
    const tzOffsetMs = sign * (tzHours * 60 + tzMinutes) * 60_000;
    utcMs -= tzOffsetMs;
  }

  return utcMs + offsetHours * 3_600_000;
}

export function normalizeEpgKey(value?: string): string {
  if (!value) return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Faz o parse de arquivo XMLTV e indexa programas por channelId (e também por display-name normalizado).
 */
export function parseXmltv(xmlText: string, offsetHours = 0): EpgMap {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const map: EpgMap = {};

  const channelAliases = new Map<string, string[]>();
  const channelEls = doc.getElementsByTagName('channel');
  for (let i = 0; i < channelEls.length; i++) {
    const el = channelEls[i];
    const id = normalizeEpgKey(el.getAttribute('id') || '');
    if (!id) continue;
    const aliases: string[] = [id];
    const displayNames = el.getElementsByTagName('display-name');
    for (let j = 0; j < displayNames.length; j++) {
      const dn = normalizeEpgKey(displayNames[j].textContent || '');
      if (dn && !aliases.includes(dn)) aliases.push(dn);
    }
    channelAliases.set(id, aliases);
  }

  const now = Date.now();
  const minWindow = now - 6 * 3_600_000;  // mantém últimas 6h
  const maxWindow = now + 36 * 3_600_000; // e próximas 36h

  const programmeEls = doc.getElementsByTagName('programme');
  for (let i = 0; i < programmeEls.length; i++) {
    const el = programmeEls[i];
    const rawChannel = normalizeEpgKey(el.getAttribute('channel') || '');
    const startRaw = el.getAttribute('start') || '';
    const stopRaw = el.getAttribute('stop') || '';
    if (!rawChannel || !startRaw || !stopRaw) continue;

    const start = parseXmltvTimestamp(startRaw, offsetHours);
    const end = parseXmltvTimestamp(stopRaw, offsetHours);
    if (!start || !end || end <= start) continue;
    if (end < minWindow || start > maxWindow) continue;

    const titleEl = el.getElementsByTagName('title')[0];
    const descEl = el.getElementsByTagName('desc')[0];
    const catEl = el.getElementsByTagName('category')[0];

    const program: EpgProgram = {
      id: `${rawChannel}-${start}`,
      channelId: rawChannel,
      title: titleEl?.textContent?.trim() || 'Sem título',
      description: descEl?.textContent?.trim() || undefined,
      category: catEl?.textContent?.trim() || undefined,
      start,
      end,
    };

    const keys = channelAliases.get(rawChannel) || [rawChannel];
    for (const key of keys) {
      if (!map[key]) map[key] = [];
      map[key].push(program);
    }
  }

  for (const key of Object.keys(map)) {
    map[key].sort((a, b) => a.start - b.start);
  }

  return map;
}

export function getProgramsForChannel(epgMap: EpgMap, channel: Channel): EpgProgram[] {
  const byId = normalizeEpgKey(channel.tvgId);
  if (byId && epgMap[byId]) return epgMap[byId];

  const byTvgName = normalizeEpgKey(channel.tvgName);
  if (byTvgName && epgMap[byTvgName]) return epgMap[byTvgName];

  const byName = normalizeEpgKey(channel.name);
  if (byName && epgMap[byName]) return epgMap[byName];

  return [];
}

export function getCurrentAndNextProgram(
  programs: EpgProgram[],
  now = Date.now(),
): { current?: EpgProgram; next?: EpgProgram; progressPct: number } {
  if (!programs.length) return { progressPct: 0 };

  for (let i = 0; i < programs.length; i++) {
    const p = programs[i];
    if (now >= p.start && now < p.end) {
      const duration = Math.max(1, p.end - p.start);
      const progressPct = Math.min(100, Math.max(0, ((now - p.start) / duration) * 100));
      return { current: p, next: programs[i + 1], progressPct };
    }
    if (p.start > now) {
      return { next: p, progressPct: 0 };
    }
  }

  return { progressPct: 0 };
}
