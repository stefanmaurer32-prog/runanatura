import 'server-only';

import { redirect } from 'next/navigation';
import { getRunaMember } from './runa-member';

export async function getAdminSectionUser() {
  const member = await getRunaMember();
  return member?.role === 'admin' || member?.role === 'superadmin' ? member : null;
}

export async function requireAdminSectionUser() {
  const member = await getRunaMember();
  if (!member) redirect('/admin/login');
  if (member.role === 'member') redirect('/admin');
  return member;
}
