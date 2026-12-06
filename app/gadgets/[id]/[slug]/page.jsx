import { notFound, redirect } from 'next/navigation';
import { getProductByPath } from '../../../../lib/catalog-db.mjs';
import ProductScreen from '../../../screens/product-screen';
export const dynamic = 'force-dynamic';
export default async function Page({ params }) {
  const { id: category, slug } = await params;
  const product = getProductByPath(category, slug);
  if (!product) notFound();
  if (product.urlCategory !== category || product.slug !== slug) redirect('/gadgets/' + product.urlCategory + '/' + product.slug);
  return <ProductScreen routeId={product.id} />;
}
