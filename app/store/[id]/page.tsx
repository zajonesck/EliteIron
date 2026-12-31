import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductById } from '@/lib/printful';
import { getProductImageOverride } from '@/lib/productImageOverrides';
import { OPEN_GRAPH } from '@/lib/site';
import ProductDetail from './ProductDetail';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const { sync_product, sync_variants } = await getProductById(id);
    const description = `Shop ${sync_product.name} from Elite Iron Sports Performance.`;
    const image =
      getProductImageOverride(sync_product.name) ??
      sync_variants[0]?.files.find(f => f.type === 'preview')?.preview_url ??
      sync_product.thumbnail_url;
    return {
      title: `${sync_product.name} | Elite Iron Store`,
      description,
      openGraph: {
        ...OPEN_GRAPH,
        title: sync_product.name,
        description,
        images: [{ url: image, alt: sync_product.name }],
      },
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
