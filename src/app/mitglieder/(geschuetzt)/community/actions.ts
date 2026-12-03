'use server';

import { redirect } from 'next/navigation';
import { changeGroupMembership, parseCommunityGroup, parseCommunityPage, saveCommunityDisplayName, writeCommunityContent } from '../../../../lib/runa-community';
import { requireRunaMember } from '../../../../lib/runa-member';

export async function postToCommunity(form: FormData) {
  const member = await requireRunaMember();
  const operation = form.get('operation');
  const groupValue = form.get('group');
  const group = parseCommunityGroup(groupValue);
  if (groupValue !== null && !group) redirect('/mitglieder/community?meldung=invalid');

  let result = 'invalid';
  try {
    if (operation === 'new-post' || operation === 'new-reply') {
      result = await writeCommunityContent(member, form, group, operation === 'new-reply');
    } else if (group && (operation === 'join-group' || operation === 'leave-group')) {
      result = await changeGroupMembership(member, group, operation === 'join-group');
    } else if (operation === 'save-profile') {
      result = await saveCommunityDisplayName(member, form.get('display-name'));
    }
  } catch (error) {
    console.error('[RUNA NATURA] Community action failed', error);
    result = 'error';
  }

  const query = new URLSearchParams({ meldung: result });
  if (group) query.set('gruppe', group);
  const page = parseCommunityPage(form.get('page'));
  if (page > 1 && operation === 'new-reply') query.set('seite', String(page));
  redirect(`/mitglieder/community?${query}`);
}
