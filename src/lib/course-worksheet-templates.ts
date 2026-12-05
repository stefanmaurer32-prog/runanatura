import type { CourseBlock, CourseTable } from './course-curriculum';

const plannerRows = {
  week: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
  month: ['Woche 1', 'Woche 2', 'Woche 3', 'Woche 4', 'Woche 5']
};

type PlannerPeriod = keyof typeof plannerRows;

export function createCoursePlannerTable(period: PlannerPeriod): CourseTable {
  return {
    columns: [period === 'week' ? 'Tag' : 'Woche', 'Ziel', 'Nächster Schritt', 'Notizen'],
    rows: plannerRows[period].map(label => [label, '', '', ''])
  };
}

type WorksheetTemplate = {
  title: string;
  blocks: Omit<CourseBlock, 'id'>[];
};

export const courseWorksheetTemplates = {
  week: {
    title: 'Wochenreflexion',
    blocks: [
      { kind: 'table', text: 'Wochenplan', table: createCoursePlannerTable('week') },
      { kind: 'scale', text: 'Wie gut konnte ich meine Ziele diese Woche umsetzen?',
        scale: { steps: 5, lowLabel: 'Gar nicht', highLabel: 'Sehr' } },
      { kind: 'reflection', text: 'Was hat mir diese Woche geholfen? Was möchte ich nächste Woche anders machen?' }
    ]
  },
  month: {
    title: 'Monatsrückblick',
    blocks: [
      { kind: 'table', text: 'Monatsplan', table: createCoursePlannerTable('month') },
      { kind: 'scale', text: 'Wie zufrieden bin ich mit meinen Fortschritten in diesem Monat?',
        scale: { steps: 5, lowLabel: 'Gar nicht', highLabel: 'Sehr' } },
      { kind: 'reflection', text: 'Was habe ich diesen Monat gelernt? Welchen nächsten Schritt möchte ich im kommenden Monat angehen?' }
    ]
  },
  gratitude: {
    title: 'Dankbarkeitsreflexion',
    blocks: [
      { kind: 'table', text: 'Drei Momente der Dankbarkeit', table: {
        columns: ['Moment', 'Wofür bin ich dankbar?', 'Warum war das bedeutsam?'],
        rows: [['1', '', ''], ['2', '', ''], ['3', '', '']]
      } },
      { kind: 'reflection', text: 'Was möchtest du aus diesen Momenten in den nächsten Tag mitnehmen?' }
    ]
  },
  goal: {
    title: 'Zielplanung',
    blocks: [
      { kind: 'goal', text: 'Formuliere ein konkretes Ziel, das du in deinem Alltag verfolgen möchtest.' },
      { kind: 'table', text: 'Mein Zielplan', table: {
        columns: ['Frage', 'Meine Planung'],
        rows: [['Woran erkenne ich Fortschritt?', ''], ['Was ist mein erster Schritt?', ''],
          ['Wann setze ich ihn um?', ''], ['Was kann mir dabei helfen?', '']]
      } },
      { kind: 'reflection', text: 'Welche Aufgabe ist klein genug, damit du sie als Erstes ausprobieren kannst?' }
    ]
  }
} satisfies Record<string, WorksheetTemplate>;

export type CourseWorksheetKey = keyof typeof courseWorksheetTemplates;

export function createCourseWorksheet(key: CourseWorksheetKey, { fillable = false } = {}): CourseBlock[] {
  const template: WorksheetTemplate = courseWorksheetTemplates[key];
  return template.blocks.map(source => {
    const block = structuredClone(source);
    if (block.table && fillable) block.table.fillable = true;
    return { ...block, id: crypto.randomUUID() };
  });
}
