export const waitlistModes = { manual: 'Manuell', automatic: 'Automatisch' } as const;
export const waitlistOrders = {
  arrival: 'Nach Eingang der Anmeldung',
  first_fitting: 'Früheste Anmeldung, die auf die freien Plätze passt'
} as const;

type Settings = {
  allocation_mode: keyof typeof waitlistModes;
  queue_order: keyof typeof waitlistOrders;
  hold_hours: number;
  reminder_hours: number | null;
  pass_on_expiry: boolean;
};

export type WaitlistSettings = Settings & { revision: number };

export const defaultWaitlistSettings: WaitlistSettings = {
  allocation_mode: 'manual',
  queue_order: 'arrival',
  hold_hours: 24,
  reminder_hours: null,
  pass_on_expiry: false,
  revision: 0
};

export type WaitlistPreview = Settings & {
  id: string;
  offer_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  free_places: number;
  waiting_count: number;
  result_code: 'disabled' | 'inactive' | 'empty' | 'full' | 'group_too_large' | 'ready';
  candidate: { booking_number: string; participants: number } | null;
  simulated_expiry: string;
  reminder_at: string | null;
};
