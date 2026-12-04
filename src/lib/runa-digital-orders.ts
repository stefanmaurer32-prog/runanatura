import 'server-only';

import { formatPrice } from './public-offers';
import { periodLabels } from './runa-memberships';
import type { requireRunaMember } from './runa-member';

const kinds = { audio: 'Meditation', course: 'Lerninhalt', package: 'Mitgliedschaftspaket' } as const;
export type DigitalOrderKind = keyof typeof kinds;
type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type Offer = { item_title: string; price_rappen: number; billing_period: keyof typeof periodLabels | null };
export type DigitalOrder = Offer & {
  id: string; item_kind: DigitalOrderKind; item_id: string; customer_email: string;
  state: 'requested' | 'completed' | 'cancelled'; requested_at: string; payment_reference: string | null;
};

export function readOrderKind(value: unknown): DigitalOrderKind | null {
  return typeof value === 'string' && Object.hasOwn(kinds, value) ? value as DigitalOrderKind : null;
}

export function orderPrice(offer: Offer) {
  const price = formatPrice(offer.price_rappen / 100);
  return offer.billing_period ? `${price} · ${periodLabels[offer.billing_period]}` : price;
}

export function orderKindLabel(type: DigitalOrderKind) {
  return kinds[type];
}

export function orderContentPath(o: DigitalOrder) {
  if (o.item_kind === 'course') return `/mitglieder/kursmaterial/${o.item_id}`;
  return o.item_kind === 'audio' ? '/mitglieder/audiothek' : '/mitglieder/mitgliedschaften';
}

export const orderStateLabel = { requested: 'Angefragt', completed: 'Freigeschaltet', cancelled: 'Zurückgezogen' } as const;

export async function getDigitalOffer({ supabase }: Member, kind: DigitalOrderKind, id: string) {
  const { data, error } = await supabase.rpc('runa_digital_offer', { p_kind: kind, p_item: id });
  if (error) throw error;
  return (data?.[0] ?? null) as Offer | null;
}

export async function listDigitalOrders({ supabase }: Member, filters: { state?: DigitalOrder['state']; page: number; userId?: string }) {
  let query = supabase.from('runa_digital_orders').select(
    'id,item_kind,item_id,item_title,price_rappen,billing_period,customer_email,state,requested_at,payment_reference',
    { count: 'exact' }
  );
  if (filters.userId) query = query.eq('user_id', filters.userId);
  if (filters.state) query = query.eq('state', filters.state);
  const start = (filters.page - 1) * 20;
  const { data, count, error } = await query.order('requested_at', { ascending: false }).order('id').range(start, start + 19);
  if (error && error.code !== 'PGRST103') throw error;
  return { rows: (data ?? []) as DigitalOrder[], pages: Math.max(1, Math.ceil((count ?? 0) / 20)) };
}

export function readOrdersPage(value: unknown) {
  return typeof value === 'string' && /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : 1;
}
