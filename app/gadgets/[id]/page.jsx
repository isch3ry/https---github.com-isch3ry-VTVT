import { notFound, redirect } from 'next/navigation';
import { getCatalog } from '../../../lib/catalog-db.mjs';
import { productPath } from '../../../lib/product-paths.mjs';
export const dynamic = 'force-dynamic';
export default async function Page({ params }) {
  const { id } = await params;
  let decoded = id;
  try { decoded = decodeURIComponent(id); } catch {}
  const product = getCatalog().find((item) => item.id === id || item.id === decoded || item.legacyIds?.includes(decoded) ||
    JSON.stringify([item.category, item.brand, item.name]) === decoded);
  if (!product) notFound();
  redirect(productPath(product));
}
