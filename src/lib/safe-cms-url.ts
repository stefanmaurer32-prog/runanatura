export function safeCmsUrl(
  value?: string | null
): string | null {

  if (!value) return null;

  const url = value.trim();

  if (!url) return null;

  if (/[\u0000-\u001F\u007F\\]/.test(url)) {
    return null;
  }

  if (
    url.startsWith('/') &&
    !url.startsWith('//')
  ) {
    return url;
  }

  try {

    const parsed = new URL(url);

    if (
      (
        parsed.protocol === 'https:' ||
        parsed.protocol === 'http:'
      ) &&
      !parsed.username &&
      !parsed.password
    ) {
      return url;
    }

  } catch {
    return null;
  }

  return null;

}
