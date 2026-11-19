import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import CatalogClient from './catalog-client';

export default async function Page() {
  const html = await readFile(join(process.cwd(), 'index.html'), 'utf8');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];

  if (!body) {
    throw new Error('В index.html не найдено содержимое страницы');
  }

  return <CatalogClient markup={body} />;
}