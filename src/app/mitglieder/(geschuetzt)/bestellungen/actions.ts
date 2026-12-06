'use server';

import { redirect } from 'next/navigation';
import { isAudioId, isAudioUuid } from '../../../../lib/runa-audio';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { readOrderKind, type DigitalOrderKind } from '../../../../lib/runa-digital-orders';
import { requireRunaMember } from '../../../../lib/runa-member';

const root = '/mitglieder/bestellungen';

export async function requestOrder(id: string, kind: DigitalOrderKind, item: string, price: number, period: string | null) {
  const { supabase } = await requireRunaMember();
  if (!isAudioUuid(id) || !readOrderKind(kind) || !(kind === 'package' ? isAudioUuid(item) : kind === 'course' ? isMaterialSlug(item) : isAudioId(item))
    || !Number.isSafeInteger(price) || price < 1 || price > 999999) redirect(root);

  const { data, error } = await supabase.rpc('runa_request_digital_order', {
    p_id: id, p_kind: kind, p_item: item, p_seen_price: price, p_seen_period: period
  });
  if (data === 'changed') {
    const query = new URLSearchParams({ art: kind, angebot: item, meldung: 'preis' });
    if (kind === 'package' && period) query.set('periode', period);
    redirect(`${root}/anfragen?${query}`);
  }
  const status = !error && ['requested','existing','available','unavailable'].includes(data) ? data : 'fehler';
  redirect(`${root}?meldung=${status}`);
}

export async function cancelOrder(id: string) {
  const { supabase } = await requireRunaMember();
  if (!isAudioUuid(id)) redirect(root);
  const { data, error } = await supabase.rpc('runa_resolve_digital_order', { p_id: id, p_operation: 'cancel' });
  redirect(`${root}?meldung=${!error && data === 'cancelled' ? 'cancelled' : 'fehler'}`);
}
