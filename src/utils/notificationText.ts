const entities: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’',
  lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•', copy: '©', zwnj: '\u200c', zwj: '\u200d',
};

export function notificationText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let value = raw.slice(0, 12000).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let round = 0; round < 3; round++) {
    value = value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
      if (!name.startsWith('#')) return entities[name.toLowerCase()] ?? match;
      const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '';
    });
  }
  return value.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<(?:[^"'<>]|"[^"]*"|'[^']*')*>/g, ' ')
    .replace(/\b(?:href|src)\s*=\s*(?:"[^"]*"|'[^']*'|\S+)/gi, '')
    .replace(/https?:\/\/[^\s<>]+/gi, '')
    .replace(/\s+/g, ' ').trim();
}

export function safeNotificationUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length > 2500) return undefined;
  try {
    const url = new URL(raw);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return undefined;
}
