/**
 * Wrapper de fetch com suporte opcional a proxy CORS (útil para testes no navegador desktop).
 * Na TV LG webOS empacotada, requisições diretas costumam funcionar sem proxy.
 */
export function buildProxiedUrl(targetUrl: string, corsProxy?: string): string {
  const proxy = corsProxy?.trim();
  if (!proxy) return targetUrl;

  if (proxy.includes('{url}')) {
    return proxy.replace('{url}', encodeURIComponent(targetUrl));
  }
  const normalized = proxy.endsWith('/') || proxy.endsWith('=') || proxy.endsWith('?')
    ? proxy
    : `${proxy}/`;
  return `${normalized}${encodeURIComponent(targetUrl)}`;
}

export async function fetchText(url: string, corsProxy?: string, timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const finalUrl = buildProxiedUrl(url, corsProxy);
    const res = await fetch(finalUrl, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao carregar ${url}`);
    }
    return await res.text();
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchJson<T>(url: string, corsProxy?: string, timeoutMs = 20000): Promise<T> {
  const text = await fetchText(url, corsProxy, timeoutMs);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Resposta inválida do servidor (JSON malformado).');
  }
}
