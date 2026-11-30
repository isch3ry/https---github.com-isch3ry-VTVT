import { notFound } from 'next/navigation';
import { getCatalog } from '../../../../lib/catalog-db.mjs';
import ProductScreen from '../../../screens/product-screen';
export const dynamic = 'force-dynamic';
export default async function Page({ params }) {
  const { id: category, slug } = await params;
  const product = getCatalog().find((item) => item.urlCategory === category && item.slug === slug);
  if (!product) notFound();
  return <ProductScreen routeId={product.id} />;
}
