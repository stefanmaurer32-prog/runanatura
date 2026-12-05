import type { CourseChapter } from './course-curriculum';
import { createCourseWorksheet, type CourseWorksheetKey } from './course-worksheet-templates';

type StarterLesson = {
  title: string;
  text: string;
  exercise: string;
  worksheet?: CourseWorksheetKey;
};

type StarterTemplate = {
  title: string;
  workbook: boolean;
  chapters: { title: string; lessons: StarterLesson[] }[];
};

export const courseStarterTemplates = {
  kompaktkurs: {
    title: 'Kompaktkurs', workbook: false,
    chapters: [{
      title: 'Einstieg und Umsetzung',
      lessons: [
        { title: 'Ankommen und Lernziel wählen', text: 'Überlege dir, was du aus diesem Kurs mitnehmen möchtest.',
          exercise: 'Formuliere dein Lernziel in einem Satz.' },
        { title: 'Üben und nächsten Schritt planen', text: 'Wende einen Gedanken aus dem Kurs auf eine konkrete Alltagssituation an.',
          exercise: 'Halte fest, was du ausprobieren willst und wann du damit beginnst.' }
      ]
    }]
  },
  kursreihe: {
    title: 'Kursreihe', workbook: false,
    chapters: [
      { title: 'Orientierung', lessons: [
        { title: 'Ziel und Ausgangslage', text: 'Nimm dir Zeit, deine Ausgangslage und dein Ziel zu beschreiben.',
          exercise: 'Notiere, woran du Fortschritte erkennen würdest.' }
      ] },
      { title: 'Vertiefung', lessons: [
        { title: 'Beobachten', text: 'Achte bewusst darauf, was dir im Alltag in Bezug auf dein Ziel auffällt.',
          exercise: 'Notiere ein konkretes Beispiel.' },
        { title: 'Ausprobieren', text: 'Wähle einen kleinen Schritt, den du im Alltag erproben kannst.',
          exercise: 'Beschreibe, was beim Ausprobieren passiert ist.' }
      ] },
      { title: 'Transfer in den Alltag', lessons: [
        { title: 'Rückblick und nächster Schritt', text: 'Schau auf deine Beobachtungen und Erfahrungen zurück.',
          exercise: 'Wähle einen nächsten Schritt, den du beibehalten oder anpassen möchtest.' }
      ] }
    ]
  },
  wochenreflexion: {
    title: 'Wochenreflexion', workbook: true,
    chapters: [{
      title: 'Meine Woche',
      lessons: [{
        title: 'Die Woche planen und auswerten', text: 'Nutze den Wochenplan für Ziele, nächste Schritte und Beobachtungen.',
        exercise: 'Wähle für die kommende Woche ein Ziel und notiere deinen ersten Schritt.', worksheet: 'week'
      }]
    }]
  },
  monatsrueckblick: {
    title: 'Monatsrückblick', workbook: true,
    chapters: [{
      title: 'Mein Monat',
      lessons: [{
        title: 'Den Monat reflektieren', text: 'Nutze die Übersicht, um deine Beobachtungen und Fortschritte festzuhalten.',
        exercise: 'Schreibe auf, was du aus diesem Monat mitnimmst und im nächsten Monat ausprobieren willst.', worksheet: 'month'
      }]
    }]
  },
  dankbarkeit: {
    title: 'Dankbarkeitsreflexion', workbook: true,
    chapters: [{
      title: 'Dankbarkeit im Alltag',
      lessons: [{
        title: 'Drei Momente festhalten', text: 'Nimm dir einen Moment, um auf deinen Tag zurückzublicken.',
        exercise: 'Beschreibe einen Moment der Dankbarkeit und was ihn besonders gemacht hat.', worksheet: 'gratitude'
      }]
    }]
  },
  zielplanung: {
    title: 'Zielplanung', workbook: true,
    chapters: [{
      title: 'Mein nächster Schritt',
      lessons: [{
        title: 'Ein Ziel greifbar machen', text: 'Halte dein Ziel fest und plane einen Schritt, den du im Alltag umsetzen kannst.',
        exercise: 'Formuliere dein Ziel und notiere, woran du den ersten Fortschritt erkennen wirst.', worksheet: 'goal'
      }]
    }]
  }
} satisfies Record<string, StarterTemplate>;

export type CourseStarterKey = keyof typeof courseStarterTemplates;

export function createCourseStarter(key: CourseStarterKey): CourseChapter[] {
  const template: StarterTemplate = courseStarterTemplates[key];
  return template.chapters.map(chapter => ({
    id: crypto.randomUUID(),
    title: chapter.title,
    lessons: chapter.lessons.map(({ title, text, exercise, worksheet }) => ({
      id: crypto.randomUUID(), title, text, exercise, minutes: null,
      ...(worksheet && { blocks: createCourseWorksheet(worksheet, { fillable: template.workbook }) })
    }))
  }));
}
