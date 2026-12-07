import type { CreditPurchase, PaymentMode, PurchaseReceipt } from '@snap/api-contract';

import { simulationMode, type Env } from '../integrations/simulation.js';

/**
 * How payments are taken here, in words a screen can show. Read from the one
 * place that already decides it (`simulationMode`): real credentials win,
 * `STRIPE_SIMULATOR=true` opts a demo host in, and a production host without
 * `DEMO_ENV=staging` is refused and reads `absent`.
 */
export function paymentMode(env: Env = process.env): PaymentMode {
  const mode = simulationMode('stripe', env);
  if (mode === 'simulated') {
    return {
      mode,
      label: 'Demo payments. The checkout is a simulation: no card is charged and no real money moves.',
    };
  }
  if (mode === 'real') return { mode, label: 'Pay by card.' };
  return { mode, label: 'Card payments are not connected on this server yet.' };
}

const cents = (price: string): number => Math.round(Number(price) * 100);
const dollars = (c: number): string => (c / 100).toFixed(2);

/**
 * The receipt for a PAID purchase. Throws for anything else: a receipt for
 * money that has not moved would be a lie.
 */
export function purchaseReceipt(purchase: CreditPurchase, mode: PaymentMode['mode']): PurchaseReceipt {
  if (purchase.status !== 'paid' || !purchase.paidAt) {
    throw new Error('A receipt exists only for a paid purchase.');
  }
  const total = cents(purchase.priceAud);
  const gst = Math.round(total / 11);
  const simulated = mode === 'simulated';
  return {
    receiptNumber: `SA-${purchase.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
    purchaseId: purchase.id,
    issuedAt: purchase.paidAt,
    description: `${purchase.credits} SnapApps scan credits (${purchase.packCode})`,
    credits: purchase.credits,
    totalAud: dollars(total),
    gstAud: dollars(gst),
    exGstAud: dollars(total - gst),
    provider: purchase.provider,
    simulated,
    note: simulated
      ? 'DEMO RECEIPT. This was a simulated payment: no money moved and this is not a tax invoice.'
      : 'GST is included in the total. Credits never expire.',
  };
}
