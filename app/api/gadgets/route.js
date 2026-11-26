import { getCatalog } from '../../../lib/catalog-db.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  try {
    return Response.json(getCatalog(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Catalog database error:', error);
    return Response.json(
      { error: 'Не удалось прочитать базу товаров.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

