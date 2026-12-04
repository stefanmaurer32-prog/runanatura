export const courseRunDecisionLabels = {
  proceed: 'Durchführung intern bestätigt',
  cancel_review: 'Absage zur Prüfung vorgemerkt',
  withdraw: 'Entscheid zurückgenommen'
};

type Decision = keyof typeof courseRunDecisionLabels;

export type CourseRunDecision = {
  session_id: string; offer_id: string; title: string; starts_at: string; ends_at: string;
  minimum: number; capacity: number; confirmed: number; eligible: boolean;
  check_version: string; revision: number; decision: Decision | null; needs_review: boolean;
  history?: {
    revision: number; decision: Decision; note: string; starts_at: string;
    recorded_at: string; confirmed: number; minimum: number;
  }[];
};

export function courseRunDecisionStatus(item: Pick<CourseRunDecision, 'decision' | 'needs_review'>) {
  if (item.needs_review) return 'Entscheid erneut prüfen';
  return item.decision ? courseRunDecisionLabels[item.decision] : 'Noch kein interner Entscheid';
}
