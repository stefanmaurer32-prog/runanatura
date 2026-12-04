export const trashPageSize = 30;
export const purgeConfirmation = 'LÖSCHEN';

export type AudioTrashEntry = {
  entry_id: string;
  title: string;
  revision: number;
  file_count: number;
  bytes: number;
  blockers: string[];
};

const fileSize = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });

export function audioFileSummary(count: number, bytes: number) {
  if (count === 0) return 'Keine eigene Datei';
  const size = bytes >= 1024 * 1024 ? `${fileSize.format(bytes / (1024 * 1024))} MB`
    : bytes >= 1024 ? `${fileSize.format(bytes / 1024)} KB` : `${fileSize.format(bytes)} Bytes`;
  return `${count} ${count === 1 ? 'Datei' : 'Dateien'}${bytes ? ` · ${size}` : ''}`;
}
