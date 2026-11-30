'use client';
import { useParams } from 'next/navigation';
import ProductScreen from '../../screens/product-screen';
export default function Page() {
  const { id } = useParams();
  return <ProductScreen routeId={id} />;
}
