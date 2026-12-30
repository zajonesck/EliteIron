import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductById } from '@/lib/printful';
import ProductDetail from './ProductDetail';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const { sync_product } = await getProductById(id);
    return {
      title: `${sync_product.name} | Elite Iron Store`,
      description: `Shop ${sync_product.name} from Elite Iron Sports Performance.`,
    };
  } catch {
    return { title: 'Product | Elite Iron Store' };
  }
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  try {
    const product = await getProductById(id);
    return <ProductDetail product={product} />;
  } catch {
    notFound();
  }
}
