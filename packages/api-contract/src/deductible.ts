import type { CategorySetting, DocumentView } from './index';
import { toCents } from './anomaly';

/**
 * Which lines of a receipt look deductible, for the highlight display.
 *
 * "Looks deductible" means ONE thing here: the line sits in a category that
 * feeds a work-expense item on the tax return (a category with an ATO label).
 * Nothing is guessed from the words on the docket. A line is highlighted when
 * its own category, or else the receipt's, is such a category; the rest are
 * shown faded. This is a display of the person's own filing, never tax advice,
 * and the screen says so (`DEDUCTIBLE_DISCLAIMER`).
 */
export const DEDUCTIBLE_DISCLAIMER =
  'This highlights lines in categories that feed a work deduction. It is not tax advice: whether you can claim something depends on your own situation, so check with a registered tax agent or the ATO.';

export interface DeductibleLine {
  lineNumber: number;
  description: string;
  /** As printed, GST included where the docket does. */
  amount: string;
  deductible: boolean;
  categoryName: string | null;
  taxLabel: string | null;
  itemId: string | null;
  /** A person chose the category (true) or the supplier memory did (false). */
  confirmed: boolean;
}

export interface DeductibleCategoryTotal {
  categoryName: string;
  taxLabel: string;
  itemId: string | null;
  lineCount: number;
  /** Cents as printed. */
  amountCents: number;
  /** Cents after taking off the category's usual private share. */
  workShareCents: number;
}

export interface DeductibleHighlight {
  documentId: string;
  lines: DeductibleLine[];
  categories: DeductibleCategoryTotal[];
  /** Sum of the work shares, whole cents. */
  possibleDeductionCents: number;
  /** Some deductible line was filed by the supplier memory, not a person. */
  needsConfirmation: boolean;
  disclaimer: string;
}

export function highlightDeductible(doc: DocumentView, categories: CategorySetting[]): DeductibleHighlight {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const receiptCat = doc.categoryId ? byId.get(doc.categoryId) : undefined;
  const receiptConfirmed = doc.categorySource === 'user';

  const lines: DeductibleLine[] = doc.lines.map((l) => {
    const own = l.categoryId ? byId.get(l.categoryId) : undefined;
    const cat = own ?? receiptCat;
    const deductible = Boolean(cat && cat.taxLabel);
    return {
      lineNumber: l.lineNumber,
      description: l.description,
      amount: l.amount,
      deductible,
      categoryName: cat?.name ?? null,
      taxLabel: deductible ? cat!.taxLabel : null,
      itemId: deductible ? cat!.engineRowId : null,
      // A line filed on its own is always a person's choice.
      confirmed: own ? true : receiptConfirmed,
    };
  });

  const totals = new Map<string, DeductibleCategoryTotal>();
  for (const l of lines) {
    if (!l.deductible || !l.categoryName || !l.taxLabel) continue;
    const cat = categories.find((c) => c.name === l.categoryName && c.taxLabel === l.taxLabel);
    const cents = toCents(l.amount);
    const t = totals.get(l.categoryName) ?? {
      categoryName: l.categoryName,
      taxLabel: l.taxLabel,
      itemId: l.itemId,
      lineCount: 0,
      amountCents: 0,
      workShareCents: 0,
    };
    t.lineCount += 1;
    t.amountCents += cents;
    t.workShareCents += Math.floor((cents * (100 - (cat?.privateUsePercent ?? 0)) + 50) / 100);
    totals.set(l.categoryName, t);
  }
  const cats = [...totals.values()].sort((a, b) => b.amountCents - a.amountCents);
  return {
    documentId: doc.id,
    lines,
    categories: cats,
    possibleDeductionCents: cats.reduce((a, c) => a + c.workShareCents, 0),
    needsConfirmation: lines.some((l) => l.deductible && !l.confirmed),
    disclaimer: DEDUCTIBLE_DISCLAIMER,
  };
}
