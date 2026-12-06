'use client';

import { useState } from 'react';
import {
  compareSubscriptionPrice, hasOneTimeOffer, readMembershipPrice, subscriptionIsActive,
  subscriptionPeriodKeys, subscriptionPeriods, subscriptionPrice, type MembershipPricing, type SubscriptionPeriod
} from '../../../lib/membership-pricing';
import { money, percentage } from '../../../lib/membership-price-format';
import styles from '../../mitglieder/members.module.css';

export default function PackagePricingFields({ item }: { item?: MembershipPricing }) {
  const [prices, setPrices] = useState(() => Object.fromEntries(subscriptionPeriodKeys.map(period => {
    const price = item ? subscriptionPrice(item, period) : null;
    return [period, price === null ? '' : String(price / 100)];
  })) as Record<SubscriptionPeriod, string>);
  const [active, setActive] = useState(() => item ? subscriptionPeriodKeys.filter(period => subscriptionIsActive(item, period)) : []);
  const [recommended, setRecommended] = useState<SubscriptionPeriod | ''>(item?.recommended_period ?? '');
  const monthly = active.includes('monat') ? readMembershipPrice(prices.monat) : null;

  return <fieldset>
    <legend>Abonnementpreise</legend>
    <div className={styles.membershipPrices}>
      {subscriptionPeriodKeys.map(period => {
        const { label, months, column } = subscriptionPeriods[period];
        const isActive = active.includes(period);
        const price = readMembershipPrice(prices[period]);
        const comparison = price && compareSubscriptionPrice(price, months, monthly);
        return <div className={styles.membershipPrice} key={period}>
          <label className={styles.memberConsent}>
            <input name={`active_${period}`} type="checkbox" checked={isActive} onChange={event => {
              setActive(current => event.target.checked ? [...current, period] : current.filter(key => key !== period));
              if (!event.target.checked && recommended === period) setRecommended('');
            }} />
            <span>{label} aktiv</span>
          </label>
          <label>{label} · Preis in CHF
            <input name={column} type="number" min="0.01" max="9999.99" step="0.01" required={isActive}
              value={prices[period]} onChange={event => setPrices({ ...prices, [period]: event.target.value })} />
          </label>
          {isActive && comparison ? <p>{money(comparison.effectiveMonthly)} pro Monat
            {comparison.savings > 0 && <> · {money(comparison.savings)} ({percentage(comparison.savingsPercent)}) Ersparnis</>}
          </p> : null}
        </div>;
      })}
    </div>
    <label>Empfohlenes Abonnement
      <select name="recommended_period" value={recommended} onChange={event => {
        const period = subscriptionPeriodKeys.find(key => key === event.target.value);
        setRecommended(period ?? '');
      }}>
        <option value="">Keine Empfehlung</option>
        {active.map(period => <option key={period} value={period}>{subscriptionPeriods[period].label}</option>)}
      </select>
    </label>
    {item && hasOneTimeOffer(item) && <label>Bestehender Einmalpreis in CHF
      <input name="one_time_price" type="number" min="0" max="9999.99" step="0.01" required defaultValue={item.price_rappen / 100} />
    </label>}
  </fieldset>;
}
