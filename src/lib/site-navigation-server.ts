import 'server-only';

import { cache } from 'react';
import { createClient } from './supabase/server';
import { allDeviceNavigation, emptyMenu, readSiteMenu, type DeviceNavigation } from './site-navigation';

export const getWebsiteNavigation = cache(async (): Promise<DeviceNavigation> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('cms_read_site_menu');
    if (error) throw error;
    const menu = readSiteMenu(data, true);
    if (!menu && data !== null) throw new Error('Ungültige veröffentlichte Navigation');
    return allDeviceNavigation(menu ?? emptyMenu);
  } catch (error) {
    console.error('[RUNA NATURA] Menüs konnten nicht geladen werden', error);
    return allDeviceNavigation(emptyMenu);
  }
});
