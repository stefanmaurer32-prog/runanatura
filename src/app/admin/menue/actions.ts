'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { readMenuConfiguration, readSiteMenu, type MenuConfiguration, type SiteMenu } from '../../../lib/site-navigation';

export async function updateSiteMenu(operation: 'save'|'publish'|'restore', revision: number, version: number, input?: SiteMenu):
Promise<{ status: 'ok'; state: MenuConfiguration } | { status: 'invalid'|'conflict'|'error' }> {
  const { supabase } = await requireAdminSectionUser();
  if (!['save','publish','restore'].includes(operation) || !Number.isInteger(revision) || !Number.isInteger(version)
    || revision < 1 || version < 1 || revision >= 2147483647 || version >= 2147483647) return { status: 'invalid' };
  const draft = operation === 'save' ? readSiteMenu(input) : null;
  if (operation === 'save' && !draft) return { status: 'invalid' };
  if (operation === 'publish') {
    const current = await supabase.from('cms_menu_configuration').select('draft,revision,version').eq('id',true).maybeSingle();
    if (current.error) return { status: 'error' };
    if (current.data?.revision !== revision || current.data.version !== version) return { status: 'conflict' };
    if (!readSiteMenu(current.data.draft)) return { status: 'invalid' };
  }
  const { data, error } = await supabase.rpc('cms_update_site_menu', {
    p_action: operation, p_revision: revision, p_version: version, p_draft: draft
  });
  if (error) {
    console.error('[RUNA NATURA] Menüänderung konnte nicht gespeichert werden', error);
    return { status: 'error' };
  }
  if (data?.status === 'conflict' || data?.status === 'invalid') return { status: data.status };
  const state = readMenuConfiguration(data?.state);
  if (data?.status !== 'ok' || !state) return { status: 'error' };
  if (operation === 'publish') revalidatePath('/', 'layout');
  return { status: 'ok', state };
}
