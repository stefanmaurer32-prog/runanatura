export function emailFaqSegments(body: string, origins: readonly string[]) {
  return body.split(/(https:\/\/[^\s<>"']+\/faq#frage-[a-z0-9-]{1,80}(?=\s|$))/gi).map(text => {
    if (!text.startsWith('https://')) return { text };
    try {
      const url = new URL(text);
      if (origins.includes(url.origin) && url.pathname === '/faq' && !url.search &&
          /^#frage-[a-z0-9-]{1,80}$/i.test(url.hash) && !url.username && !url.password) return { text, url: url.href };
    } catch {
      // Leave other text untouched.
    }
    return { text };
  });
}
