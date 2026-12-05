import { calendarDateKey } from './zurich-calendar';

export const developmentPlanPath = '/mitglieder/entwicklungsplan';
export const developmentGoalTable = 'runa_development_goals';
export const developmentCheckInTable = 'runa_development_check_ins';
export const developmentTaskTable = 'runa_development_tasks';
export const developmentPageSize = 20;
export const goalFields = 'id,title,next_step,target_on,source_title,learning_slug,revision,created_at';
export const checkInFields = 'id,recorded_on,progress,note,created_at';
export const taskFields = 'id,title,due_on,completed,revision';

export type DevelopmentCheckIn = {
  id: string; recorded_on: string; progress: number; note: string; created_at: string;
};
export type DevelopmentGoal = {
  id: string; title: string; next_step: string; target_on: string | null; source_title: string | null;
  learning_slug: string | null; revision: number; created_at: string; runa_development_check_ins?: DevelopmentCheckIn[];
};
export type DevelopmentTask = { id: string; title: string; due_on: string | null; completed: boolean; revision: number };

export function developmentId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}

function formText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : null;
}

export function isDevelopmentDate(value: string) {
  if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function readDevelopmentGoal(form: FormData) {
  const title = formText(form.get('title'), 160);
  const next_step = formText(form.get('nextStep'), 500);
  const date = formText(form.get('target'), 10);
  if (!title || next_step === null || date === null || (date && !isDevelopmentDate(date))) return null;
  return { title, next_step, target_on: date || null };
}

export function readDevelopmentCheckIn(form: FormData) {
  const note = formText(form.get('note'), 1200);
  const recorded_on = formText(form.get('recordedOn'), 10);
  const progress = formText(form.get('progress'), 3);
  if (note === null || !recorded_on || !isDevelopmentDate(recorded_on) || recorded_on > calendarDateKey(new Date())
    || progress === null || !/^(100|[0-9]{1,2})$/.test(progress)) return null;
  return { note, recorded_on, progress: Number(progress) };
}

export function readDevelopmentTask(form: FormData) {
  const title = formText(form.get('title'), 160);
  const date = formText(form.get('dueOn'), 10);
  if (!title || date === null || (date && !isDevelopmentDate(date))) return null;
  return { title, due_on: date || null };
}

export function developmentPage(value: unknown) {
  return typeof value === 'string' && /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : 1;
}

const displayDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatDevelopmentDate = (value: string) => displayDate.format(new Date(value + 'T12:00:00Z'));
