const PRINTFUL_API = 'https://api.printful.com';

export interface PrintfulSyncProduct {
  id: number;
  external_id: string;
  name: string;
  variants: number;
  synced: number;
  thumbnail_url: string;
  is_ignored: boolean;
}

export interface PrintfulSyncVariant {
  id: number;
  external_id: string;
  name: string;
  synced: boolean;
  size: string;
  color: string;
  // 'active' can be made; anything else is out of stock or discontinued
  availability_status: string;
  variant_id: number;
  retail_price: string;
  currency: string;
}

export interface PrintfulSyncVariantDetail extends PrintfulSyncVariant {
  files: Array<{
    type: string;
    preview_url: string | null;
    thumbnail_url: string | null;
  }>;
}

export interface PrintfulProductDetail {
  sync_product: PrintfulSyncProduct;
  sync_variants: PrintfulSyncVariant[];
}

export interface PrintfulProductDetailFull {
  sync_product: PrintfulSyncProduct;
  sync_variants: PrintfulSyncVariantDetail[];
}

export interface PrintfulRecipient {
  name: string;
  address1: string;
  city: string;
  state_code: string;
  country_code: string;
  zip: string;
  email?: string;
}

export interface PrintfulOrderItem {
  sync_variant_id: number;
  quantity: number;
}

function getMinPrice(variants: PrintfulSyncVariant[]): string {
  const prices = variants
    .map((v) => parseFloat(v.retail_price))
    .filter((p) => !isNaN(p));
  if (!prices.length) return '';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? `$${min.toFixed(2)}` : `From $${min.toFixed(2)}`;
}

export async function getStoreProducts(): Promise<
  (PrintfulSyncProduct & { price: string })[]
> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error('PRINTFUL_API_TOKEN is not set');

  const listRes = await fetch(`${PRINTFUL_API}/sync/products?limit=100`, {
    headers: { Authorization: `Bearer ${token}` },
    next: { revalidate: 3600 },
  });

  if (!listRes.ok) {
    throw new Error(`Printful API error: ${listRes.status} ${listRes.statusText}`);
  }

  const listData = await listRes.json();
  const products: PrintfulSyncProduct[] = (listData.result ?? []).filter(
    (p: PrintfulSyncProduct) => !p.is_ignored
  );

  // Fetch variants for each product in parallel to get pricing
  const detailed = await Promise.all(
    products.map(async (p) => {
      const res = await fetch(`${PRINTFUL_API}/sync/products/${p.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        next: { revalidate: 3600 },
      });
      if (!res.ok) return { ...p, price: '' };
      const data = await res.json();
      const detail: PrintfulProductDetail = data.result;
      return {
        ...p,
        price: getMinPrice(detail.sync_variants),
      };
    })
  );

  return detailed;
}

export async function getProductById(id: string | number): Promise<PrintfulProductDetailFull> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error('PRINTFUL_API_TOKEN is not set');

  const res = await fetch(`${PRINTFUL_API}/sync/products/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
    next: { revalidate: 3600 },
  });

  if (!res.ok) throw new Error(`Printful API error: ${res.status} ${res.statusText}`);

  const data = await res.json();
  return data.result;
}

export interface PricedItem {
  variantId: number;
  // Printful catalog variant ID — required by the shipping rates endpoint,
  // which does not accept sync variant IDs.
  catalogVariantId: number;
  name: string;
  quantity: number;
  price: number;
}

const MAX_QTY_PER_ITEM = 50;

// Resolve cart items against Printful so names and prices come from the store,
// never from the browser. Throws if any variant is unknown, ignored, or unpriced.
export async function priceCartItems(
  items: Array<{ variantId: number; quantity: number }>
): Promise<PricedItem[]> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error('PRINTFUL_API_TOKEN is not set');

  if (!Array.isArray(items) || !items.length) throw new Error('Cart is empty');

  return Promise.all(
    items.map(async ({ variantId, quantity }) => {
      if (!Number.isInteger(variantId) || variantId <= 0) {
        throw new Error('Invalid item in cart');
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY_PER_ITEM) {
        throw new Error('Invalid quantity in cart');
      }

      const res = await fetch(`${PRINTFUL_API}/sync/variant/${variantId}`, {
        headers: { Authorization: `Bearer ${token}` },
        // Product pages can show an old cached copy, so always check stock and price live here
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('An item in your cart is no longer available');

      const data = await res.json();
      const variant = data.result?.sync_variant;
      const price = parseFloat(variant?.retail_price);
      if (!variant || variant.is_ignored || isNaN(price) || price <= 0) {
        throw new Error('An item in your cart is no longer available');
      }
      if (variant.availability_status !== 'active') {
        throw new Error(`${variant.name} is out of stock. Please remove it from your cart.`);
      }

      return {
        variantId,
        catalogVariantId: variant.variant_id as number,
        name: variant.name as string,
        quantity,
        price,
      };
    })
  );
}

export interface ShippingAddress {
  name: string;
  address1: string;
  city: string;
  state_code: string;
  country_code: string;
  zip: string;
}

export interface PrintfulRates {
  shipping: number;
  tax: number;
  shippingLabel: string;
}

export async function getPrintfulRates(
  items: PricedItem[],
  address: ShippingAddress
): Promise<PrintfulRates> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error('PRINTFUL_API_TOKEN is not set');

  const recipient = {
    address1: address.address1,
    city: address.city,
    state_code: address.state_code,
    country_code: address.country_code,
    zip: address.zip,
  };

  const shippingRes = await fetch(`${PRINTFUL_API}/shipping/rates`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      recipient,
      items: items.map(i => ({ variant_id: String(i.catalogVariantId), quantity: i.quantity })),
      currency: 'USD',
    }),
  });

  if (!shippingRes.ok) {
    const err = await shippingRes.json().catch(() => ({}));
    throw new Error(`Printful shipping error: ${JSON.stringify(err)}`);
  }

  const shippingData = await shippingRes.json();
  const rates: Array<{ id: string; name: string; rate: string }> = shippingData.result ?? [];
  if (!rates.length) throw new Error('No shipping rates available for this address');

  // Avoid the cheapest rate: on split-shipment orders (items from multiple Printful
  // warehouses) the quoted ECONOMY rate can fall below what Printful actually bills,
  // leaving us short. Prefer STANDARD — Printful's own default fulfillment tier —
  // and fall back to the median rate when STANDARD isn't offered.
  const sorted = [...rates].sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate));
  const standard = sorted.find(r => r.id === 'STANDARD');
  const selected = standard ?? sorted[Math.floor(sorted.length / 2)];
  const shippingCost = parseFloat(selected.rate);

  let taxAmount = 0;
  const taxRes = await fetch(`${PRINTFUL_API}/tax/rates`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ recipient }),
  });

  if (taxRes.ok) {
    const taxData = await taxRes.json();
    const taxResult = taxData.result;
    if (taxResult?.required && taxResult?.rate) {
      const itemSubtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
      taxAmount = itemSubtotal * taxResult.rate;
      if (taxResult.shipping_taxable) taxAmount += shippingCost * taxResult.rate;
    }
  }

  return {
    shipping: parseFloat(shippingCost.toFixed(2)),
    tax: parseFloat(taxAmount.toFixed(2)),
    shippingLabel: selected.name,
  };
}

export async function createPrintfulOrder(
  recipient: PrintfulRecipient,
  items: PrintfulOrderItem[],
  externalId: string
): Promise<{ id: number; status: string }> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error('PRINTFUL_API_TOKEN is not set');

  const res = await fetch(`${PRINTFUL_API}/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    // external_id ties the Printful order back to its PayPal payment
    body: JSON.stringify({ external_id: externalId, recipient, items }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Printful order error: ${JSON.stringify(err)}`);
  }

  const data = await res.json();
  const order = data.result;

  // Sandbox payments leave the order as an unconfirmed draft, so test purchases
  // are never printed, shipped, or billed by Printful.
  if (process.env.PAYPAL_MODE !== 'live') {
    console.log(`Sandbox mode: Printful order ${order.id} left as draft`);
    return order;
  }

  // Auto-confirm so it goes straight to fulfillment
  const confirmRes = await fetch(`${PRINTFUL_API}/orders/${order.id}/confirm`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  const confirmData = await confirmRes.json().catch(() => ({}));
  if (!confirmRes.ok || confirmData.code >= 400) {
    throw new Error(`Printful draft order ${order.id} was created but not confirmed: ${JSON.stringify(confirmData)}`);
  }

  return order;
}
