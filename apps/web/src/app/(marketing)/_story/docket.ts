/**
 * The sample docket every scene on the home page reads from. One shop, one
 * trip, one total, so the lines on the receipt, the GST figure and the
 * worksheet row all add up. `docket.test.ts` proves it.
 *
 * Amounts are whole cents. `gstFree` marks lines with no GST (basic food);
 * `claim` marks the lines a tradie would put against work expenses.
 */
export type DocketLine = { name: string; cents: number; gstFree: boolean; claim: boolean };

export const DOCKET_SHOP = 'Corner Mart, Maroochydore';

export const DOCKET: readonly DocketLine[] = [
  { name: 'Milk 2L', cents: 310, gstFree: true, claim: false },
  { name: 'Bread, wholemeal', cents: 450, gstFree: true, claim: false },
  { name: 'Hi-vis vest', cents: 2495, gstFree: false, claim: true },
  { name: 'Marker pens x5', cents: 640, gstFree: false, claim: true },
  { name: 'Chocolate bar', cents: 320, gstFree: false, claim: false },
  { name: 'Duct tape', cents: 890, gstFree: false, claim: true },
  { name: 'Soft drink 600ml', cents: 420, gstFree: false, claim: false },
  { name: 'Chips', cents: 550, gstFree: false, claim: false },
];

export const sum = (lines: readonly DocketLine[]) => lines.reduce((t, l) => t + l.cents, 0);
export const totalCents = () => sum(DOCKET);
export const claimCents = () => sum(DOCKET.filter((l) => l.claim));
/** GST is one eleventh of the taxable, GST-inclusive lines, rounded to the cent. */
export const gstCents = () => Math.round(sum(DOCKET.filter((l) => !l.gstFree)) / 11);
export const aud = (cents: number) => `$${(cents / 100).toFixed(2)}`;
