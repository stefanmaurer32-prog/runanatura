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

export const courseWorksheetTemplates = {
  week: { title: 'Wochenreflexion', plannerTitle: 'Wochenplan',
    question: 'Wie gut konnte ich meine Ziele diese Woche umsetzen?',
    reflection: 'Was hat mir diese Woche geholfen? Was möchte ich nächste Woche anders machen?' },
  month: { title: 'Monatsrückblick', plannerTitle: 'Monatsplan',
    question: 'Wie zufrieden bin ich mit meinen Fortschritten in diesem Monat?',
    reflection: 'Was habe ich diesen Monat gelernt? Welchen nächsten Schritt möchte ich im kommenden Monat angehen?' }
} as const;

export const courseWorksheetBlockCount = 3;

export function createCourseWorksheet(period: PlannerPeriod): CourseBlock[] {
  const template = courseWorksheetTemplates[period];
  return [
    { id: crypto.randomUUID(), kind: 'table', text: template.plannerTitle, table: createCoursePlannerTable(period) },
    { id: crypto.randomUUID(), kind: 'scale', text: template.question,
      scale: { steps: 5, lowLabel: 'Gar nicht', highLabel: 'Sehr' } },
    { id: crypto.randomUUID(), kind: 'reflection', text: template.reflection }
  ];
}
