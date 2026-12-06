export function emailFaqSegments(body: string, origins: readonly string[], includeCompass = false) {
  const links = includeCompass
    ? /(https:\/\/[^\s<>"']+(?:\/faq#frage-[a-z0-9-]{1,80}|\/natur-kompass(?:\/[a-z0-9-]{1,80})?)(?=\s|$))/gi
    : /(https:\/\/[^\s<>"']+\/faq#frage-[a-z0-9-]{1,80}(?=\s|$))/gi;
  return body.split(links).map(text => {
    if (!text.startsWith('https://')) return { text };
    try {
      const url = new URL(text);
      const faq = url.pathname === '/faq' && /^#frage-[a-z0-9-]{1,80}$/i.test(url.hash);
      const compass = includeCompass && !url.hash && /^\/natur-kompass(?:\/[a-z0-9-]{1,80})?$/.test(url.pathname);
      if (origins.includes(url.origin) && !url.search && !url.username && !url.password && (faq || compass)) {
        return { text, url: url.href };
      }
    } catch {
      // Leave other text untouched.
    }
    return { text };
  });
}

export function emailFaqQuestionIds(body: string, buttonUrl: string, origin: string) {
  const target = buttonUrl.trim();
  const button = /^\/faq#frage-[a-z0-9-]{1,80}$/i.test(target) ? origin + target : target;
  return [...new Set(emailFaqSegments(`${body}\n${button}`, [origin]).flatMap(part =>
    part.url ? [new URL(part.url).hash.slice('#frage-'.length)] : []
  ))];
}
