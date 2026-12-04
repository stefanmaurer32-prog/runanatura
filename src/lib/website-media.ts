type MediaPath = { file_path: string; file_url: string | null; folder?: string | null };

export function isWebsiteOriginal(item: MediaPath) {
  return item.folder === 'cms-media' && item.file_path.startsWith('/images/') && item.file_path === item.file_url;
}
