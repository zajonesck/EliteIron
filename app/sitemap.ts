import type { MetadataRoute } from 'next';
import { getStoreProducts } from '@/lib/printful';
import { SITE_URL } from '@/lib/site';

// The waiver is left out because it's marked noindex
const PAGES = ['', '/about', '/coaching', '/contact', '/store', '/privacy'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = PAGES.map(path => ({ url: `${SITE_URL}${path}` }));
  try {
    const products = await getStoreProducts();
    return [...pages, ...products.map(p => ({ url: `${SITE_URL}/store/${p.id}` }))];
  } catch (err) {
    console.error('Sitemap: could not load products', err);
    return pages;
  }
}
