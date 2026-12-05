import { developmentId, isDevelopmentDate, type DevelopmentTask } from './runa-development-plan';

const encoder = new TextEncoder();

function foldLine(line: string) {
  let output = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      output += '\r\n ';
      bytes = 1;
    }
    output += character;
    bytes += size;
  }
  return output;
}

function escapeText(text: string) {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
}

export function developmentTasksCalendar(tasks: readonly DevelopmentTask[], now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const datedTasks = tasks.filter((task): task is DevelopmentTask & { due_on: string } =>
    !task.completed && developmentId(task.id) && task.due_on !== null && isDevelopmentDate(task.due_on)
  ).sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id.localeCompare(b.id));
  if (!datedTasks.length) return null;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Runa Natura//Entwicklungsplan//DE',
    ...datedTasks.flatMap(task => [
      'BEGIN:VEVENT',
      `UID:${task.id}@runanatura.ch`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${task.due_on.replace(/-/g, '')}`,
      `SEQUENCE:${task.revision}`,
      `SUMMARY:${escapeText(task.title)}`,
      'TRANSP:TRANSPARENT',
      'CLASS:PRIVATE',
      'END:VEVENT'
    ]),
    'END:VCALENDAR',
    ''
  ].map(foldLine).join('\r\n');
}
