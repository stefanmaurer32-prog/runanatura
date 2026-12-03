'use server';

import { redirect } from 'next/navigation';
import { manageCommunityGroup, moderateCommunityRecord, requireCommunityAdmin } from '../../../lib/runa-community';

export async function moderateCommunity(form: FormData) {
  const member = await requireCommunityAdmin();
  let result: string;
  try {
    result = await moderateCommunityRecord(member, form);
  } catch (error) {
    console.error('[RUNA NATURA] Community moderation failed', error);
    result = 'error';
  }
  redirect(`/admin/community?meldung=${result}`);
}

export async function updateCommunityGroups(form: FormData) {
  const member = await requireCommunityAdmin();
  let result: string;
  try {
    result = await manageCommunityGroup(member, form);
  } catch (error) {
    console.error('[RUNA NATURA] Community group update failed', error);
    result = 'error';
  }
  redirect(`/admin/community?meldung=${result}`);
}
