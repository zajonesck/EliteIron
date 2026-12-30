import { NextRequest, NextResponse } from 'next/server';
import { createPrintfulOrder } from '@/lib/printful';
import { PAYPAL_BASE, getPayPalToken, signOrder } from '@/lib/paypal';
import { sendOrderAlert } from '@/lib/orderAlert';
import type { OrderAlert } from '@/lib/orderAlert';
import type { PrintfulRecipient } from '@/lib/printful';

interface PayPalItem {
  name?: string;
  sku?: string;
  quantity: string;
}

export async function POST(req: NextRequest) {
  // Set once a capture has been attempted. From then on the buyer may have been
  // charged, so failures go to the gym instead of asking the buyer to pay again.
  let alert: Omit<OrderAlert, 'reason'> | null = null;

  try {
    const { orderId }: { orderId: string } = await req.json();

    if (typeof orderId !== 'string' || !/^[A-Z0-9]+$/i.test(orderId)) {
      return NextResponse.json({ error: 'Invalid order' }, { status: 400 });
    }

    const token = await getPayPalToken();

    // Read the order PayPal holds before capturing. The browser's cart is never
    // used to decide what ships.
    const orderRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const order = await orderRes.json();

    if (!orderRes.ok) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const unit = order.purchase_units?.[0];
    const paidItems: PayPalItem[] = unit?.items ?? [];
    const orderItems = paidItems.map(i => ({
      sync_variant_id: Number(i.sku),
      quantity: Number(i.quantity),
    }));

    if (
      !orderItems.length ||
      orderItems.some(i => !Number.isInteger(i.sync_variant_id) || i.sync_variant_id <= 0 || !Number.isInteger(i.quantity) || i.quantity < 1)
    ) {
      return NextResponse.json({ error: 'Order contents are invalid' }, { status: 400 });
    }

    const shipping = unit?.shipping;
    const address = shipping?.address;

    if (!address) {
      return NextResponse.json(
        { error: 'No shipping address on PayPal order' },
        { status: 400 }
      );
    }

    // Refuse orders that create-order didn't price, before any money moves
    const signature = signOrder({
      items: paidItems,
      currency: unit.amount?.currency_code,
      total: unit.amount?.value,
      countryCode: address.country_code,
    });
    if (unit.custom_id !== signature) {
      console.error(`Rejected PayPal order ${orderId}: signature mismatch`);
      return NextResponse.json({ error: 'Order contents are invalid' }, { status: 400 });
    }

    const recipient: PrintfulRecipient = {
      name: shipping.name?.full_name ?? '',
      address1: address.address_line_1,
      city: address.admin_area_2,
      state_code: address.admin_area_1,
      country_code: address.country_code,
      zip: address.postal_code,
      email: order.payer?.email_address,
    };

    alert = {
      orderId,
      recipient,
      items: paidItems.map(i => ({ name: i.name ?? '', sku: i.sku ?? '', quantity: i.quantity })),
      total: unit.amount?.value ?? '',
    };

    // Capture the PayPal payment. PayPal rejects a second capture of the same
    // order, so a replayed request can't create a second Printful order.
    const captureRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders/${orderId}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const captureData = await captureRes.json();

    // Already paid by an earlier request, which placed the order or sent the alert.
    if (captureData.details?.[0]?.issue === 'ORDER_ALREADY_CAPTURED') {
      return NextResponse.json({ success: false, needsAttention: true, reference: orderId });
    }

    // The order can read COMPLETED while the payment itself is declined or still
    // pending review, so check the capture too.
    const payment = captureData.purchase_units?.[0]?.payments?.captures?.[0]?.status;

    // PayPal answered and took no money, so the buyer can safely try again.
    if ((captureRes.status >= 400 && captureRes.status < 500) || payment === 'DECLINED' || payment === 'FAILED') {
      console.error('PayPal capture error:', captureData);
      return NextResponse.json({ error: 'Payment was not completed. You have not been charged.' }, { status: 400 });
    }

    if (!captureRes.ok || captureData.status !== 'COMPLETED' || payment !== 'COMPLETED') {
      throw new Error(`PayPal payment status is ${payment ?? captureData.status ?? 'unknown'}`);
    }

    const payer = captureData.payer;
    recipient.email ??= payer?.email_address;
    recipient.name ||= `${payer?.name?.given_name ?? ''} ${payer?.name?.surname ?? ''}`.trim();

    const printfulOrder = await createPrintfulOrder(recipient, orderItems, orderId);

    return NextResponse.json({ success: true, printfulOrderId: printfulOrder.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (alert) {
      await sendOrderAlert({ ...alert, reason: message });
      return NextResponse.json({ success: false, needsAttention: true, reference: alert.orderId });
    }
    console.error('Capture order error:', message);
    return NextResponse.json({ error: 'Could not process your order. You have not been charged.' }, { status: 500 });
  }
}
