import { workbookTableAnswerText, type WorkbookTableAnswer } from './workbook-table-answers';

export function privacyReportWorkbook(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    if (item.kind !== 'text' && item.kind !== 'table') return [];
    const table = item.kind === 'table';
    const name = table ? item.table_title : item.lesson_title;
    const label = table ? 'Ausgefüllte Arbeitsbuchtabelle' : 'Arbeitsbuchantwort';
    const title = typeof name === 'string' && name.trim() ? `${label} · ${name.replace(/\s+/g, ' ').trim()}` : label;
    const date = typeof item.updated_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.updated_on)
      ? item.updated_on.split('-').reverse().join('.') : '';
    const header = [
      title,
      typeof item.id === 'string' && `Antwortreferenz: ${item.id}`,
      typeof item.workbook_title === 'string' && `Arbeitsbuch: ${item.workbook_title}`,
      date && `Zuletzt bearbeitet am: ${date}`,
    ].filter(Boolean).join('\n');

    let answer = typeof item.answer === 'string' ? item.answer : '';
    if (table) {
      const tableData = item as unknown as Pick<WorkbookTableAnswer, 'table_title' | 'layout' | 'entries'>;
      try {
        answer = workbookTableAnswerText(tableData);
      } catch {
        answer = `Gespeicherte Tabellenantworten:\n${JSON.stringify(item.entries ?? {}, null, 2)}`;
      }
    }
    return [{ title, text: [header, answer].filter(Boolean).join('\n\n') }];
  });
}
