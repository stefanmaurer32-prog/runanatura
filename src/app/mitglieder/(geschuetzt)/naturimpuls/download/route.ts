import { downloadCourseMaterial } from '../../../../../lib/runa-courses';

export async function GET() {
  return downloadCourseMaterial('naturimpuls', 'fuenf-minuten-draussen.txt');
}
