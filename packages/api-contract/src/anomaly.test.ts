import { describe, expect, it } from 'vitest';

import {
  allReceiptFlags,
  buildAlerts,
  priceRises,
  receiptFlags,
  statementFlags,
  unusualReceipts,
} from './anomaly';
import type { DocumentView } from './index';

let n = 0;
type LineOver = Partial<DocumentView['lines'][number]>;
function doc(over: Omit<Partial<DocumentView>, 'lines'> & { lines?: LineOver[] } = {}): DocumentView {
  const { lines, ...rest } = over;
  return {
    id: `d${++n}`,
    supplierName: 'Corner Cafe',
    supplierAbn: '51824753556',
    supplierAbnValid: true,
    issueDate: '2026-11-10',
    currency: 'AUD',
    taxExclusiveAmount: '9.0909',
    taxAmount: '0.9091',
    payableAmount: '10.0000',
    gstFreeAmount: null,
    isTaxInvoice: true,
    belowTaxInvoiceThreshold: true,
    linesBalance: true,
    category: 'Food',
    categoryId: null,
    categorySource: null,
    lines: (lines ?? []).map((l, i): DocumentView['lines'][number] => ({
      lineNumber: i + 1,
      description: 'Coffee',
      quantity: 1,
      unitPrice: '4.0000',
      amount: '4.0000',
      gstFree: false,
      category: null,
      categoryId: null,
      confidence: 1,
      ...l,
    })),
    ...rest,
  } as DocumentView;
}

const kinds = (d: DocumentView, all: DocumentView[] = [d]) => receiptFlags(d, all).map((f) => f.kind);

describe('receipt flags', () => {
  it('raises nothing for a clean receipt', () => {
    expect(kinds(doc())).toEqual([]);
  });

  it('flags the same merchant, day and total twice, on both copies', () => {
    const a = doc();
    const b = doc();
    expect(kinds(a, [a, b])).toContain('duplicate_receipt');
    expect(kinds(b, [a, b])).toContain('duplicate_receipt');
  });

  it('does not call two different totals a duplicate', () => {
    const a = doc();
    const b = doc({ payableAmount: '11.0000', taxExclusiveAmount: '10.0000', taxAmount: '1.0000' });
    expect(kinds(a, [a, b])).not.toContain('duplicate_receipt');
  });

  it('flags totals that do not add up', () => {
    const d = doc({ taxExclusiveAmount: '9.0000', taxAmount: '0.9000', payableAmount: '14.9000' });
    const f = receiptFlags(d, [d]).find((x) => x.kind === 'altered_total');
    expect(f?.detail).toContain('AUD $9.90');
    expect(f?.detail).toContain('AUD $14.90');
  });

  it('flags lines that do not sum to the total', () => {
    const d = doc({ linesBalance: false, taxExclusiveAmount: null, lines: [{ amount: '4.0000' }] });
    expect(kinds(d)).toContain('altered_total');
  });

  it('flags GST that is not one eleventh', () => {
    const d = doc({ taxAmount: '3.0000', taxExclusiveAmount: '7.0000' });
    expect(kinds(d)).toContain('gst_mismatch');
  });

  it('accepts GST within rounding and honours a GST-free part', () => {
    const d = doc({ payableAmount: '21.0000', gstFreeAmount: '10.0000', taxAmount: '1.0000', taxExclusiveAmount: '20.0000' });
    expect(kinds(d)).not.toContain('gst_mismatch');
  });

  it('flags GST shown with no valid ABN on a receipt above the invoice threshold', () => {
    const d = doc({ supplierAbn: null, supplierAbnValid: false, belowTaxInvoiceThreshold: false });
    expect(receiptFlags(d, [d]).find((f) => f.id.startsWith('gst_mismatch:abn'))).toBeDefined();
  });

  it('does not apply the AUD GST rule to other currencies', () => {
    const d = doc({ currency: 'IDR', taxAmount: '0.0000' });
    expect(kinds(d)).not.toContain('gst_mismatch');
  });

  it.each([['Unknown'], ['12 34'], ['X']])('flags the merchant name %s', (name) => {
    expect(kinds(doc({ supplierName: name }))).toContain('suspicious_merchant');
  });

  it('flags an ABN that fails its check', () => {
    expect(kinds(doc({ supplierAbn: '12345678901', supplierAbnValid: false }))).toContain('suspicious_merchant');
  });

  it('words flags as "worth a look", never as fraud', () => {
    const a = doc({ supplierName: 'Unknown' });
    const text = allReceiptFlags([a, doc(), doc()]).map((f) => `${f.title} ${f.detail}`).join(' ');
    expect(text.toLowerCase()).not.toContain('fraud');
  });
});

describe('statement flags', () => {
  const line = (id: string, postedDate: string, description: string, amountSigned: string) => ({ id, postedDate, description, amountSigned });

  it('flags the same charge twice within two days', () => {
    const f = statementFlags([line('1', '2026-11-01', 'NETFLIX', '19.99'), line('2', '2026-11-02', 'Netflix', '19.99')]);
    expect(f.map((x) => x.kind)).toEqual(['duplicate_charge']);
    expect(f[0]!.subjectId).toBe('2');
  });

  it('does not flag monthly repeats or credits', () => {
    expect(statementFlags([line('1', '2026-10-01', 'NETFLIX', '19.99'), line('2', '2026-11-01', 'NETFLIX', '19.99')])).toEqual([]);
    expect(statementFlags([line('1', '2026-11-01', 'REFUND', '-19.99'), line('2', '2026-11-01', 'REFUND', '-19.99')])).toEqual([]);
  });

  it('flags a charge three times the usual', () => {
    const rows = [10, 12, 11, 13].map((v, i) => line(`h${i}`, `2026-0${i + 1}-05`, 'GYM', `${v}.00`));
    const f = statementFlags([...rows, line('big', '2026-06-05', 'GYM', '120.00')]);
    expect(f.map((x) => x.kind)).toEqual(['unusual_charge']);
  });
});

describe('price rises and unusual receipts', () => {
  const NOW = new Date('2026-12-01T00:00:00Z');
  const withPrice = (date: string, price: string, merchant = 'Fresh Mart') =>
    doc({ supplierName: merchant, issueDate: date, lines: [{ description: 'Milk 2L', unitPrice: price, amount: price }] });

  it('finds an item that now costs more at the same merchant', () => {
    const r = priceRises([withPrice('2026-10-01', '3.0000'), withPrice('2026-11-20', '3.6000')], NOW);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ from: 300, to: 360, pct: 20 });
  });

  it('ignores a different merchant, a tiny rise and a price drop', () => {
    expect(priceRises([withPrice('2026-10-01', '3.0000', 'A'), withPrice('2026-11-20', '3.6000', 'B')], NOW)).toEqual([]);
    expect(priceRises([withPrice('2026-10-01', '3.0000'), withPrice('2026-11-20', '3.0500')], NOW)).toEqual([]);
    expect(priceRises([withPrice('2026-10-01', '3.6000'), withPrice('2026-11-20', '3.0000')], NOW)).toEqual([]);
  });

  it('ignores a rise older than 90 days', () => {
    expect(priceRises([withPrice('2026-02-01', '3.0000'), withPrice('2026-03-20', '3.6000')], NOW)).toEqual([]);
  });

  it('flags a future-dated receipt and one far above the merchant usual', () => {
    const history = ['20.0000', '22.0000', '21.0000'].map((p, i) => doc({ supplierName: 'Gym', issueDate: `2026-0${i + 8}-01`, payableAmount: p }));
    const big = doc({ supplierName: 'Gym', issueDate: '2026-11-01', payableAmount: '180.0000' });
    const future = doc({ supplierName: 'Else', issueDate: '2027-02-01' });
    const out = unusualReceipts([...history, big, future], NOW);
    expect(out.map((u) => u.documentId).sort()).toEqual([big.id, future.id].sort());
  });
});

describe('buildAlerts', () => {
  const NOW = new Date('2026-12-01T00:00:00Z');

  it('is empty for no data', () => {
    expect(buildAlerts([], [], NOW)).toEqual([]);
  });

  it('shows a duplicate once, plus a detected subscription', () => {
    const subs = ['2026-09-15', '2026-10-15', '2026-11-15'].map((d) => doc({ supplierName: 'Streamly', issueDate: d, payableAmount: '15.0000', taxAmount: '1.3636', taxExclusiveAmount: '13.6364' }));
    const dupA = doc({ supplierName: 'Bakery', issueDate: '2026-11-20' });
    const dupB = doc({ supplierName: 'Bakery', issueDate: '2026-11-20' });
    const alerts = buildAlerts([...subs, dupA, dupB], [], NOW);
    expect(alerts.filter((a) => a.kind === 'duplicate')).toHaveLength(1);
    expect(alerts.filter((a) => a.kind === 'recurring')).toHaveLength(1);
    expect(new Set(alerts.map((a) => a.id)).size).toBe(alerts.length);
  });

  it('marks alerts at or before the read time as read', () => {
    const a = doc({ supplierName: 'Bakery', issueDate: '2026-11-20' });
    const b = doc({ supplierName: 'Bakery', issueDate: '2026-11-20' });
    const unread = buildAlerts([a, b], [], NOW, null);
    expect(unread[0]!.readAt).toBeNull();
    const read = buildAlerts([a, b], [], NOW, '2026-12-01T00:00:00.000Z');
    expect(read[0]!.readAt).not.toBeNull();
  });

  it('raises a subscription price increase', () => {
    const subs = [['2026-09-15', '15.0000'], ['2026-10-15', '15.0000'], ['2026-11-15', '16.0000']].map(([d, p]) =>
      doc({ supplierName: 'Streamly', issueDate: d, payableAmount: p, taxAmount: '1.3636', taxExclusiveAmount: '13.6364' }));
    const alerts = buildAlerts(subs, [], NOW);
    expect(alerts.some((a) => a.kind === 'price' && a.title.includes('went up'))).toBe(true);
  });
});
