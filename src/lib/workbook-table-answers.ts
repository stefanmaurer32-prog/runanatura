import { courseTableText, type CourseTable } from './course-curriculum';

export type WorkbookTableEntries = Record<string, string>;
export type WorkbookTableAnswer = {
  id: string;
  slug: string;
  lesson_id: string;
  block_id: string;
  workbook_title: string;
  table_title: string;
  layout: CourseTable;
  entries: WorkbookTableEntries;
  revision: string;
};

export const workbookTableAnswerFields = 'id,slug,lesson_id,block_id,workbook_title,table_title,layout,entries,revision';

export function workbookTableRows(table: CourseTable, entries: WorkbookTableEntries) {
  return table.rows.map((row, rowIndex) => row.map((cell, columnIndex) =>
    cell || entries[`${rowIndex}-${columnIndex}`] || ''
  ));
}


export function workbookTableAnswerText(answer: Pick<WorkbookTableAnswer, 'table_title' | 'layout' | 'entries'>) {
  return courseTableText(answer.table_title, {
    ...answer.layout, rows: workbookTableRows(answer.layout, answer.entries)
  });
}

export function sameWorkbookTableLayout(previous: CourseTable, current: CourseTable) {
  return JSON.stringify(previous.columns) === JSON.stringify(current.columns) &&
    JSON.stringify(previous.rows) === JSON.stringify(current.rows) &&
    JSON.stringify(previous.choices ?? []) === JSON.stringify(current.choices ?? []);
}
