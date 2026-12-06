import 'server-only';

import { formatPrice } from './public-offers';
import type { requireRunaMember } from './runa-member';

import { hasOneTimeOffer, isFreePackage, periodLabels, subscriptionOffers, type MembershipPricing } from './membership-pricing';
export { periodLabels } from './membership-pricing';

export type MembershipPackage = MembershipPricing & {
  id: string;
  name: string;
  description: string;
  listed: boolean;
  revision: number;
};

export type PackageAssignment = {
  package_id: string;
  user_id: string;
  email: string;
  starts_at: string;
  expires_at: string | null;
  revoked_at: string | null;
};

type Member = Awaited<ReturnType<typeof requireRunaMember>>;

export function packagePrice(item: MembershipPackage) {
  const prices = subscriptionOffers(item).map(offer => `${formatPrice(offer.price / 100)} · ${periodLabels[offer.period]}`);
  if (hasOneTimeOffer(item)) prices.push(`${formatPrice(item.price_rappen / 100)} · Einmalig`);
  return prices.join(' / ') || (isFreePackage(item) ? 'Kostenlos' : 'Keine aktive Abrechnungsperiode');
}

export function assignmentIsCurrent(assignment: PackageAssignment, now = Date.now()) {
  return !assignment.revoked_at && Date.parse(assignment.starts_at) <= now
    && (!assignment.expires_at || Date.parse(assignment.expires_at) > now);
}

export async function getMembershipPackages({ supabase }: Member, userId?: string) {
  let assignments = supabase.from('runa_membership_assignments')
    .select('package_id,user_id,email,starts_at,expires_at,revoked_at');
  if (userId) assignments = assignments.eq('user_id', userId);
  const [packages, audio, grants, courses] = await Promise.all([
    supabase.from('runa_membership_packages').select('id,name,description,price_rappen,billing_period,monthly_price_rappen,half_yearly_price_rappen,yearly_price_rappen,active_periods,recommended_period,listed,revision').order('name'),
    supabase.from('runa_membership_audio').select('package_id,entry_id'),
    assignments.order('starts_at', { ascending: false }),
    !userId ? supabase.from('runa_membership_courses').select('package_id,slug') : null
  ]);
  if (packages.error || audio.error || grants.error || courses?.error) throw packages.error ?? audio.error ?? grants.error ?? courses?.error;
  return { packages: packages.data as MembershipPackage[], audio: audio.data, courses: courses?.data ?? [], assignments: grants.data as PackageAssignment[] };
}
