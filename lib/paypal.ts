import { createHmac } from 'crypto';

export const PAYPAL_BASE = process.env.PAYPAL_MODE === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

export async function getPayPalToken(): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID!;
  const secret = process.env.PAYPAL_CLIENT_SECRET!;

  const res = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error('PayPal authentication failed');
  return data.access_token;
}

export interface SignableOrder {
  items: Array<{ sku?: string; quantity: string }>;
  currency: string;
  total: string;
  countryCode: string;
}

// The PayPal client ID is public, so anyone can create an order on this account
// with their own prices. create-order stores this signature on each order and
// capture-order checks it, so only orders priced by the server are fulfilled.
export function signOrder({ items, currency, total, countryCode }: SignableOrder): string {
  const contents = JSON.stringify([
    items.map(i => [i.sku, i.quantity]),
    currency,
    total,
    countryCode,
  ]);
  return createHmac('sha256', process.env.PAYPAL_CLIENT_SECRET!).update(contents).digest('hex');
}
