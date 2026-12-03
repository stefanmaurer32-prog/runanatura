import { downloadCourseMaterial } from '../../../../../../lib/runa-courses';

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return downloadCourseMaterial(slug);
}
