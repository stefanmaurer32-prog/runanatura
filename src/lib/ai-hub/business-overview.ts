import 'server-only';

import type { requireAdminSectionUser } from '../admin-section-user';
import { hubPath } from './config';

export const businessOverviewPath = hubPath + '/kennzahlen';
export const businessPeriods = [3,6,12] as const;
export type BusinessPeriod = typeof businessPeriods[number];

const monthlyCounts = ['order_requests','confirmed_orders','confirmed_rappen','received_bookings','model_calls'] as const;
const snapshotCounts = ['open_orders','upcoming_sessions','upcoming_bookings','member_accounts','package_members','failed_model_calls'] as const;

type BusinessMonth = Record<typeof monthlyCounts[number], number> & { month: string };
export type BusinessOverview = Record<typeof snapshotCounts[number], number> & { snapshot_at: string; months: BusinessMonth[] };

function record(value: unknown): value is Record<string,unknown> {
  return value!==null && typeof value==='object' && !Array.isArray(value);
}

function validCounts(value: Record<string,unknown>, fields: readonly string[]) {
  return fields.every(field=>typeof value[field]==='number' && Number.isSafeInteger(value[field]) && value[field]>=0);
}

const validMonth = (date: unknown): date is string => typeof date==='string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(date);

export function businessPeriod(value: unknown): BusinessPeriod {
  return value==='3' ? 3 : value==='12' ? 12 : 6;
}

function parseOverview(value: unknown, period: BusinessPeriod): BusinessOverview | null {
  if (!record(value) || typeof value.snapshot_at!=='string' || !Number.isFinite(Date.parse(value.snapshot_at))
    || !validCounts(value,snapshotCounts) || !Array.isArray(value.months) || value.months.length!==period) return null;
  const { months } = value;
  if (!months.every((month,index)=>record(month) && validMonth(month.month) && validCounts(month,monthlyCounts)
    && (index===0 || month.month > months[index-1].month))) return null;
  return value as BusinessOverview;
}

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

export async function readBusinessOverview({supabase}: Admin, period: BusinessPeriod) {
  const { data, error } = await supabase.rpc('runa_business_overview',{p_months:period});
  if (error) throw error;
  const overview = parseOverview(data,period);
  if (!overview) throw new Error('Die Kennzahlen sind unvollständig.');
  return overview;
}
