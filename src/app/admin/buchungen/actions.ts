'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { growthPath } from '../../../lib/runa-growth';
import { getCalendarWeek } from '../../../lib/zurich-calendar';

const validId = (value:string)=>/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const resultCodes = new Set(['confirmed','removed','changed','ineligible','invalid','unavailable']);

export async function setWorkshopAttendance(id:string,revision:number,week:string,present:boolean) {
  const {supabase} = await requireAdminSectionUser();
  let message='invalid';
  const acceptedId = validId(id);
  if (acceptedId && Number.isInteger(revision) && revision>=0 && revision<2147483647 && typeof present==='boolean') {
    const {data,error}=await supabase.rpc('runa_set_workshop_attendance',{
      p_booking_id:id,p_revision:revision,p_present:present
    });
    message=!error && typeof data==='string' && resultCodes.has(data) ? data : 'unavailable';
    if (message==='confirmed'||message==='removed') {
      revalidatePath('/admin/buchungen');
      revalidatePath('/mitglieder/buchungen');
      revalidatePath(growthPath);
    }
  }
  const params=new URLSearchParams({woche:getCalendarWeek(week).monday,meldung:message});
  redirect('/admin/buchungen?'+params+(acceptedId ? '#buchung-'+id : ''));
}
