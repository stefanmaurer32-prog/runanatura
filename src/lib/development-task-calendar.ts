import { developmentId, isDevelopmentDate, type DevelopmentTask } from './runa-development-plan';

import { calendarTimestamp, escapeCalendarText, serializeCalendar } from './i-calendar';

export function developmentTasksCalendar(tasks: readonly DevelopmentTask[], now = new Date()) {
  const stamp = calendarTimestamp(now);
  const datedTasks = tasks.filter((task): task is DevelopmentTask & { due_on: string } =>
    !task.completed && developmentId(task.id) && task.due_on !== null && isDevelopmentDate(task.due_on)
  ).sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id.localeCompare(b.id));
  if (!datedTasks.length) return null;

  return serializeCalendar('-//Runa Natura//Entwicklungsplan//DE', datedTasks.map(task => [
    `UID:${task.id}@runanatura.ch`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${task.due_on.replace(/-/g, '')}`,
    `SEQUENCE:${task.revision}`,
    `SUMMARY:${escapeCalendarText(task.title)}`,
    'TRANSP:TRANSPARENT',
    'CLASS:PRIVATE'
  ]));
}
