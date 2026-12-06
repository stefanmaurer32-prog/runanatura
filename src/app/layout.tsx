import './style.css';
import Header from './header';
import type { CSSProperties, ReactNode } from 'react';
import { getPublishedDesign, getDesignVariables } from '../lib/design';
import { getWebsiteNavigation } from '../lib/site-navigation-server';
import { defaultSiteDescription } from '../lib/cms-page-seo';
import { DeviceLinks } from '../components/navigation/SiteLinks';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const design = await getPublishedDesign();
  return {
    title: `${design.site_name} – ${design.site_claim}`,
    description: defaultSiteDescription
  };
}

export default async function Layout({ children }: { children: ReactNode }) {
  const [design, navigation] = await Promise.all([getPublishedDesign(),getWebsiteNavigation()]);
  return (
    <html lang="de-CH" style={getDesignVariables(design) as CSSProperties}>
      <body>
        <Header logoUrl={design.logo_url} siteName={design.site_name} siteClaim={design.site_claim} navigation={navigation}/>
        <main>{children}</main>
        <footer>
          <div>{design.site_name}{' · '}{design.site_claim}</div>
          <DeviceLinks navigation={navigation} area="footer" label="Footer-Navigation"/>
          <small>© {new Date().getFullYear()}{' '}{design.site_name}.{' '}Alle Rechte vorbehalten.</small>
        </footer>
      </body>
    </html>
  );
}
