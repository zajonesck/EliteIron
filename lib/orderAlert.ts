import { Resend } from 'resend';
import { escapeHtmlDeep } from '@/lib/escapeHtml';
import type { PrintfulRecipient } from '@/lib/printful';

export interface OrderAlert {
  orderId: string;
  reason: string;
  recipient: PrintfulRecipient;
  items: Array<{ name: string; sku: string; quantity: string }>;
  total: string;
}

// Tell the gym about a paid order that needs finishing by hand. Never throws:
// the buyer has already been charged, so a failed alert must not turn into a
// "payment failed" message. The log line is the fallback record.
export async function sendOrderAlert(alert: OrderAlert): Promise<void> {
  console.error(`ORDER NEEDS ATTENTION: PayPal order ${alert.orderId}: ${alert.reason}`);

  if (process.env.PAYPAL_MODE !== 'live') {
    console.log('Sandbox mode: order alert email not sent');
    return;
  }

  const { orderId, reason, recipient, items, total } = escapeHtmlDeep(alert);

  const html = `
<div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; background: #111; color: #eee; padding: 32px; border-radius: 8px;">
  <h1 style="color:#C41E1E; font-size:18px; text-transform:uppercase; letter-spacing:2px; margin-top:0;">
    Store Order Needs Attention
  </h1>
  <p style="color:#ccc; font-size:14px; line-height:1.7;">
    A customer approved a payment, but the order was not sent to Printful for fulfillment.
    Check the payment in PayPal, then either place the order in Printful or refund the customer.
  </p>
  <div style="background:#1a1a1a; border-left: 3px solid #C41E1E; padding: 16px 20px; border-radius:4px; margin-bottom:20px;">
    <table style="width:100%; font-size:14px; border-collapse:collapse;">
      <tr><td style="color:#888; padding:4px 0; width:140px;">PayPal order</td><td style="color:#fff;">${orderId}</td></tr>
      <tr><td style="color:#888; padding:4px 0;">Total</td><td style="color:#fff;">$${total}</td></tr>
      <tr><td style="color:#888; padding:4px 0;">Customer</td><td style="color:#fff;">${recipient.name}</td></tr>
      <tr><td style="color:#888; padding:4px 0;">Email</td><td style="color:#fff;">${recipient.email ?? '—'}</td></tr>
      <tr><td style="color:#888; padding:4px 0; vertical-align:top;">Ship to</td><td style="color:#fff;">${recipient.address1}, ${recipient.city}, ${recipient.state_code} ${recipient.zip}, ${recipient.country_code}</td></tr>
      <tr><td style="color:#888; padding:4px 0; vertical-align:top;">Items</td><td style="color:#fff;">${items.map(i => `${i.quantity} × ${i.name} (variant ${i.sku})`).join('<br />')}</td></tr>
      <tr><td style="color:#888; padding:4px 0; vertical-align:top;">What happened</td><td style="color:#fff;">${reason}</td></tr>
    </table>
  </div>
</div>
`;

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: 'Elite Iron <noreply@eliteironsp.com>',
      to: 'eliteironsp@gmail.com',
      replyTo: alert.recipient.email,
      subject: `Action needed: store order ${alert.orderId}`,
      html,
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error(`ORDER ALERT EMAIL FAILED: PayPal order ${alert.orderId}:`, err);
  }
}
