import { describe, expect, it } from 'vitest';

import type { CreditPurchase } from '@snap/api-contract';

import { evaluateSimulations } from '../integrations/simulation.js';
import { paymentMode, purchaseReceipt } from './purchase-receipt.js';

const paid: CreditPurchase = {
  id: '0f8e7d6c-1234-4abc-8def-0123456789ab',
  packCode: 'pack_50',
  credits: 50,
  priceAud: '5.0000',
  status: 'paid',
  provider: 'stripe',
  createdAt: '2026-12-07T01:00:00.000Z',
  paidAt: '2026-12-07T01:01:00.000Z',
};

describe('payment mode', () => {
  it('is absent by default', () => {
    expect(paymentMode({}).mode).toBe('absent');
  });

  it('is simulated only when a non-production host opts in', () => {
    expect(paymentMode({ STRIPE_SIMULATOR: 'true' }).mode).toBe('simulated');
    expect(paymentMode({ NODE_ENV: 'production', DEMO_ENV: 'staging', STRIPE_SIMULATOR: 'true' }).mode).toBe('simulated');
    expect(paymentMode({ STRIPE_SIMULATOR: 'true' }).label).toMatch(/no card is charged/i);
  });

  it('REFUSES the simulator in production and says so at boot', () => {
    const env = { NODE_ENV: 'production', STRIPE_SIMULATOR: 'true' };
    expect(paymentMode(env).mode).toBe('absent');
    const report = evaluateSimulations(env);
    expect(report.refused.map((r) => r.id)).toContain('stripe');
    expect(report.active).toEqual([]);
  });

  it('real credentials win over a stale simulator flag', () => {
    expect(paymentMode({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_SIMULATOR: 'true' }).mode).toBe('real');
  });
});

describe('purchase receipt', () => {
  it('splits GST as one eleventh and numbers the receipt', () => {
    const r = purchaseReceipt(paid, 'real');
    expect(r).toMatchObject({ receiptNumber: 'SA-0F8E7D6C', totalAud: '5.00', gstAud: '0.45', exGstAud: '4.55', simulated: false, credits: 50 });
  });

  it('marks a simulated payment as a demo receipt, not a tax invoice', () => {
    const r = purchaseReceipt(paid, 'simulated');
    expect(r.simulated).toBe(true);
    expect(r.note).toMatch(/not a tax invoice/i);
  });

  it('refuses to issue a receipt for an unpaid purchase', () => {
    expect(() => purchaseReceipt({ ...paid, status: 'pending', paidAt: null }, 'real')).toThrow(/only for a paid/);
  });
});
