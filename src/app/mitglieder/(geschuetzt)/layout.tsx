import type { ReactNode } from 'react';
import { DeviceLinks } from '../../../components/navigation/SiteLinks';
import { getWebsiteNavigation } from '../../../lib/site-navigation-server';

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const navigation = await getWebsiteNavigation();
  return <>
    <DeviceLinks navigation={navigation} area="members" label="Navigation im Mitgliederbereich"/>
    {children}
  </>;
}
