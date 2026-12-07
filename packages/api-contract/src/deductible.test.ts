import { describe, expect, it } from 'vitest';

import { DEDUCTIBLE_DISCLAIMER, highlightDeductible } from './deductible';
import type { CategorySetting, DocumentView } from './index';

const cat = (id: string, name: string, taxLabel: string | null, engineRowId: string | null, privateUsePercent: number | null = null) =>
  ({ id, name, taxLabel, engineRowId, privateUsePercent }) as CategorySetting;

const cats = [
  cat('c-groc', 'Groceries', null, null),
  cat('c-tools', 'Work tools and equipment', 'D5', 'tools'),
  cat('c-phone', 'Work phone and internet', 'D5', 'phoneDevices', 40),
];

const line = (n: number, description: string, amount: string, categoryId: string | null = null) => ({
  lineNumber: n, description, quantity: 1, unitPrice: amount, amount, gstFree: false, category: null, categoryId, confidence: 1,
});

function docWith(over: Partial<DocumentView>): DocumentView {
  return { id: 'doc1', categoryId: null, categorySource: null, lines: [], ...over } as unknown as DocumentView;
}

describe('highlightDeductible', () => {
  it('highlights lines filed in a work category and fades the rest', () => {
    const h = highlightDeductible(
      docWith({ categoryId: 'c-groc', categorySource: 'user', lines: [line(1, 'Bread', '4.50'), line(2, 'Pliers', '24.95', 'c-tools')] }),
      cats,
    );
    expect(h.lines.map((l) => l.deductible)).toEqual([false, true]);
    expect(h.categories).toEqual([
      { categoryName: 'Work tools and equipment', taxLabel: 'D5', itemId: 'tools', lineCount: 1, amountCents: 2495, workShareCents: 2495 },
    ]);
    expect(h.possibleDeductionCents).toBe(2495);
  });

  it('takes the receipt category when a line has none, and removes the private share', () => {
    const h = highlightDeductible(docWith({ categoryId: 'c-phone', categorySource: 'user', lines: [line(1, 'Plan', '100.00')] }), cats);
    expect(h.lines[0]).toMatchObject({ deductible: true, taxLabel: 'D5', itemId: 'phoneDevices', confirmed: true });
    expect(h.possibleDeductionCents).toBe(6000);
  });

  it('says so when a person has not confirmed the category', () => {
    const h = highlightDeductible(docWith({ categoryId: 'c-tools', categorySource: 'supplier', lines: [line(1, 'Drill', '80.00')] }), cats);
    expect(h.needsConfirmation).toBe(true);
    expect(h.lines[0]!.confirmed).toBe(false);
  });

  it('highlights nothing when no category carries a tax label, and never claims advice', () => {
    const h = highlightDeductible(docWith({ categoryId: 'c-groc', lines: [line(1, 'Bread', '4.50')] }), cats);
    expect(h.possibleDeductionCents).toBe(0);
    expect(h.categories).toEqual([]);
    expect(h.disclaimer).toBe(DEDUCTIBLE_DISCLAIMER);
    expect(h.disclaimer).toMatch(/not tax advice/i);
  });
});
