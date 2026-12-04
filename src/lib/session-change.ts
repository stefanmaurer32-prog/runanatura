export const sessionChangeAccountPath = '/mitglieder/buchungen/terminwechsel';

export const sessionChangeStates = {
  pending: 'Rückmeldung offen',
  accepted: 'Neuer Termin bestätigt',
  alternative_requested: 'Alternativtermin gewünscht',
  transferred: 'Alternativtermin bestätigt'
};

type State = keyof typeof sessionChangeStates;

export type AdminSessionChange = {
  session_id: string; title: string; location: string | null; version: string;
  starts_at: string; ends_at: string; can_move: boolean;
  change: { previous_start: string; previous_end: string; new_start: string; new_end: string; current: boolean } | null;
  responses: { id: string; booking_number: string; state: State; revision: number; has_account: boolean;
    option_start: string | null; first_name: string | null; last_name: string | null; email: string | null }[];
};

export type MemberSessionChange = {
  id: string; booking_number: string; title: string; location: string | null;
  previous_start: string; previous_end: string; new_start: string; new_end: string;
  state: State; revision: number; option_start: string | null; can_respond: boolean;
  options: { id: string; starts_at: string; ends_at: string; location: string | null }[];
};

export function sessionChangeAccountHref(responseId?: string) {
  return responseId ? `${sessionChangeAccountPath}?antwort=${responseId}` as const : sessionChangeAccountPath;
}
