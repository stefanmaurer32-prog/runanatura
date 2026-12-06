import type { ReactNode } from 'react';
import { memberNavigationArea } from '../../../components/navigation/MemberNavigation';
import { DeviceLinks } from '../../../components/navigation/SiteLinks';
import { getWebsiteNavigation } from '../../../lib/site-navigation-server';

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const navigation = await getWebsiteNavigation();
  return <div className={memberNavigationArea} data-member-area="">
    <DeviceLinks navigation={navigation} area="members" label="Navigation im Mitgliederbereich"/>
    {children}
  </div>;
}
