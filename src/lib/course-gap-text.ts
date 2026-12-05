export type CourseGapText = {
  gaps: { before: string; answer: string }[];
  tail: string;
};

export const courseGapLimits = { count: 6, text: 480, answer: 120 };

export function readCourseGapText(value: unknown, allowIncomplete = false): CourseGapText | null {
  if (!value || typeof value !== 'object') return null;
  const { gaps, tail } = value as Partial<CourseGapText>;
  if (typeof tail !== 'string' || (!allowIncomplete && tail.length > courseGapLimits.text) || !Array.isArray(gaps)
      || gaps.length < 1 || gaps.length > courseGapLimits.count) return null;

  const entries: CourseGapText['gaps'] = [];
  for (const gap of gaps) {
    const { before, answer } = gap ?? {};
    if (typeof before !== 'string' || typeof answer !== 'string' ||
      (!allowIncomplete && (before.length > courseGapLimits.text || answer.length > courseGapLimits.answer
        || /[\r\n]/.test(answer) || !answer.trim()))) return null;
    entries.push({ before, answer: allowIncomplete ? answer : answer.trim() });
  }
  if (!allowIncomplete && !tail.trim() && !entries.some(gap => gap.before.trim())) return null;
  return { gaps: entries, tail };
}

export function courseGapWorksheetText({ gaps, tail }: CourseGapText) {
  return gaps.map((gap, index) => `${gap.before} [${index + 1}] __________ `).join('') + tail;
}

export function courseGapAnswerKey(value: string) {
  return value.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('de-CH');
}
