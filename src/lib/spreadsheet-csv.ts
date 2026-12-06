function csvCell(value: string | number) {
  if (typeof value === 'number') return String(value);
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
  // Quoting alone does not prevent spreadsheets from evaluating a formula.
  const safeText = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function spreadsheetCsv(rows: readonly (readonly (string | number)[])[]) {
  return `\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
