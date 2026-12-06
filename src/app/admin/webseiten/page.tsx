import { compassSlugValid } from '../../../lib/compass-definition';
import WebsitePages from './WebsitePages';

export default async function WebseitenPage({ searchParams }: {
  searchParams: Promise<{ kompass?: string | string[] }>;
}) {
  const { kompass } = await searchParams;
  return <WebsitePages compassSlug={compassSlugValid(kompass) ? kompass : undefined} />;
}
