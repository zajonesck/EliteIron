import { NextRequest, NextResponse } from 'next/server';
import type { CartItem } from '@/lib/cart';
import { getPrintfulRates, priceCartItems } from '@/lib/printful';
import type { ShippingAddress } from '@/lib/printful';
import { PAYPAL_BASE, getPayPalToken, signOrder } from '@/lib/paypal';

export async function POST(req: NextRequest) {
  try {
    const { items, address }: { items: CartItem[]; address: ShippingAddress } = await req.json();

    if (!address?.address1 || !address?.city || !address?.state_code || !address?.country_code || !address?.zip) {
      return NextResponse.json({ error: 'Shipping address is required' }, { status: 400 });
    }

    // Always fetch authoritative prices and rates server-side — never trust frontend amounts.
    // Only variantId and quantity are taken from the browser.
    const priced = await priceCartItems(items);
    const { shipping, tax, shippingLabel } = await getPrintfulRates(priced, address);

    const itemTotal = priced.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const grandTotal = itemTotal + shipping + tax;

    // The sku carries the Printful sync variant ID. capture-order reads the
    // items back from PayPal, so what ships is exactly what was paid for.
    const orderItems = priced.map(i => ({
      name: i.name.slice(0, 127),
      sku: String(i.variantId),
      quantity: String(i.quantity),
      unit_amount: { currency_code: 'USD', value: i.price.toFixed(2) },
    }));

    const token = await getPayPalToken();

    const res = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            custom_id: signOrder({
              items: orderItems,
              currency: 'USD',
              total: grandTotal.toFixed(2),
              countryCode: address.country_code,
            }),
            amount: {
              currency_code: 'USD',
              value: grandTotal.toFixed(2),
              breakdown: {
                item_total: { currency_code: 'USD', value: itemTotal.toFixed(2) },
                shipping:   { currency_code: 'USD', value: shipping.toFixed(2) },
                tax_total:  { currency_code: 'USD', value: tax.toFixed(2) },
              },
            },
            items: orderItems,
            shipping: {
              name: { full_name: address.name },
              address: {
                address_line_1: address.address1,
                admin_area_2: address.city,
                admin_area_1: address.state_code,
                postal_code: address.zip,
                country_code: address.country_code,
              },
            },
          },
        ],
        application_context: {
          shipping_preference: 'SET_PROVIDED_ADDRESS',
        },
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error('PayPal create order error:', data);
      return NextResponse.json({ error: 'Could not create PayPal order' }, { status: res.status });
    }

    return NextResponse.json({ orderId: data.id, shipping, tax, shippingLabel, grandTotal });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
