export const subscriptionPeriods = {
  monat: { label: 'Monatlich', months: 1, column: 'monthly_price_rappen' },
  halbjahr: { label: 'Halbjährlich', months: 6, column: 'half_yearly_price_rappen' },
  jahr: { label: 'Jährlich', months: 12, column: 'yearly_price_rappen' }
} as const;

export type SubscriptionPeriod = keyof typeof subscriptionPeriods;
export const subscriptionPeriodKeys = Object.keys(subscriptionPeriods) as SubscriptionPeriod[];
export const periodLabels = { einmalig: 'Einmalig', monat: 'Pro Monat', halbjahr: 'Pro Halbjahr', jahr: 'Pro Jahr' } as const;
export type BillingPeriod = keyof typeof periodLabels;

export type MembershipPricing = {
  price_rappen: number;
  billing_period: 'einmalig' | 'monat' | 'jahr';
  monthly_price_rappen: number | null;
  half_yearly_price_rappen: number | null;
  yearly_price_rappen: number | null;
  active_periods: SubscriptionPeriod[] | null;
  recommended_period: SubscriptionPeriod | null;
};

export function isSubscriptionPeriod(value: unknown): value is SubscriptionPeriod {
  return typeof value === 'string' && Object.hasOwn(subscriptionPeriods, value);
}

export function subscriptionPrice(item: MembershipPricing, period: SubscriptionPeriod) {
  if (item.active_periods === null && item.billing_period === period) return item.price_rappen || null;
  return item[subscriptionPeriods[period].column];
}

export function subscriptionIsActive(item: MembershipPricing, period: SubscriptionPeriod) {
  return item.active_periods?.includes(period) ?? (item.billing_period === period && item.price_rappen > 0);
}

export function compareSubscriptionPrice(price: number, months: number, monthly: number | null) {
  const baseline = monthly === null ? 0 : monthly * months;
  const savings = months > 1 ? Math.max(0, baseline - price) : 0;
  return { effectiveMonthly: Math.round(price / months), savings, savingsPercent: savings ? savings / baseline * 100 : 0 };
}

export function subscriptionOffers(item: MembershipPricing) {
  const monthly = subscriptionIsActive(item, 'monat') ? subscriptionPrice(item, 'monat') : null;
  return subscriptionPeriodKeys.flatMap(period => {
    const price = subscriptionPrice(item, period);
    if (!price || !subscriptionIsActive(item, period)) return [];
    const { label, months } = subscriptionPeriods[period];
    return [{ period, label, price, recommended: item.recommended_period === period,
      ...compareSubscriptionPrice(price, months, monthly) }];
  });
}

export function hasOneTimeOffer(item: MembershipPricing) {
  return item.billing_period === 'einmalig' && item.price_rappen > 0;
}

export function isFreePackage(item: MembershipPricing) {
  return item.price_rappen === 0 && subscriptionPeriodKeys.every(period => subscriptionPrice(item, period) === null);
}

export function readMembershipPrice(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !/^\d{1,4}([.,]\d{1,2})?$/.test(value.trim())) return null;
  return Math.round(Number(value.trim().replace(',', '.')) * 100);
}
