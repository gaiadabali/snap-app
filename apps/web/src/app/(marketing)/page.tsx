import type { Metadata } from 'next';

import { HomePartOfGod } from './_home/part-of-god';
import { assertNoPlaceholdersInProduction } from './_components/proof-data';
import { HomeStory } from './_story/story';

export const metadata: Metadata = {
  title: { absolute: 'SnapApps: every receipt, every line, free to start' },
  description:
    'Snap a receipt and every line is read. SnapApps tracks your spending, watches your budgets, spots odd charges and sends your deductions to Free Tax Returns. Ten scans free, then 10 cents a scan.',
};

/**
 * The testimonial guard, armed here because this page is always built.
 *
 * It used to run at module scope in `_components/proof.tsx`, which only ran
 * because the old home page imported it. The redesign stopped importing it,
 * and the guard went quiet without a single failure — exactly the kind of
 * control that docs/WEB.md §4.5 says must stay armed. `next build` refuses a
 * production build while any placeholder testimonial is in proof-data.ts.
 */
assertNoPlaceholdersInProduction();

/**
 * The receipt journey, then "Part of GOD" (founder request 2026-11-27): the
 * group and its sister sites, below the main content and above the footer.
 */
export default function HomePage() {
  return (
    <>
      <HomeStory />
      <HomePartOfGod />
    </>
  );
}
