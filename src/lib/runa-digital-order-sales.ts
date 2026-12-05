import 'server-only';

import { orderKindLabel, readOrderKind, type DigitalOrderKind } from './runa-digital-orders';
import { growthReviewDate, growthShiftDate } from './runa-growth';
import type { requireRunaMember } from './runa-member';
import { calendarDateKey } from './zurich-calendar';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type SalesPeriod = { from: string; to: string };
type SalesRow = { kind: DigitalOrderKind; label: string; count: number; amountRappen: number };
const salesKinds: DigitalOrderKind[] = ['course', 'audio', 'package'];

export function readDigitalOrderSalesPeriod(from: unknown, to: unknown, now = new Date()) {
  const today = calendarDateKey(now);
  const defaults = { from: growthShiftDate(today, -29), to: today };
  const parsedFrom = from === undefined ? defaults.from : growthReviewDate(from, today);
  const parsedTo = to === undefined ? defaults.to : growthReviewDate(to, today);

  return {
    today,
    fields: { from: parsedFrom ?? '', to: parsedTo ?? '' },
    period: parsedFrom && parsedTo && parsedFrom <= parsedTo ? { from: parsedFrom, to: parsedTo } : null
  };
}

export async function getDigitalOrderSales({ supabase }: Member, period: SalesPeriod) {
  const { data, error } = await supabase.rpc('runa_admin_digital_order_sales', {
    p_from: period.from, p_to: period.to
  });
  if (error) throw error;

  const amounts = new Map<DigitalOrderKind, Pick<SalesRow, 'count' | 'amountRappen'>>();
  for (const row of data ?? []) {
    const kind = readOrderKind(row.item_kind);
    if (!kind || amounts.has(kind) || !Number.isSafeInteger(row.order_count) || row.order_count < 0 ||
        !Number.isSafeInteger(row.amount_rappen) || row.amount_rappen < 0) {
      throw new Error('Die Bestellauswertung enthält ungültige Werte.');
    }
    amounts.set(kind, { count: row.order_count, amountRappen: row.amount_rappen });
  }
  const rows: SalesRow[] = salesKinds.map(kind => ({
    kind, label: orderKindLabel(kind), ...(amounts.get(kind) ?? { count: 0, amountRappen: 0 })
  }));
  const total = rows.reduce((sum, row) => ({
    count: sum.count + row.count,
    amountRappen: sum.amountRappen + row.amountRappen
  }), { count: 0, amountRappen: 0 });
  if (!Number.isSafeInteger(total.amountRappen) || !Number.isSafeInteger(total.count)) {
    throw new Error('Die Bestellauswertung ist zu gross.');
  }
  return { rows, total };
}
