'use client';
import { useParams } from 'next/navigation';
import GadgetApp from '../../components/gadget-app';
export default function Page() {
  const { id } = useParams();
  return <GadgetApp view="product" routeId={id} />;
}
