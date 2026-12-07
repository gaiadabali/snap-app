import { redirect } from 'next/navigation';
import { ButtonLink, Empty, SectionTitle } from '@/design/primitives';
import { FREE_TIER_SENTENCE } from '@/lib/free-tier';
import { getCreditBalance, getPaymentMode, getPlanUsage, listCreditPacks, listCreditPurchases } from '@/lib/panels/data';
import { purchaseCredits } from '@/lib/panels/credit-actions';
import { loadWorkspace } from '@/lib/panels/workspace';
import { CreditsClient } from './CreditsClient';

export const metadata = { title: 'Credits' };

/**
 * Credits: bought or granted free, tenant-scoped, never reset.
 *
 * Deliberately shows the plan quota (`GET /v1/plan`, already built) ALONGSIDE
 * the credits balance (`GET /v1/credits`, new) as two separate figures
 * rather than one combined number — see `docs/ECOSYSTEM.md` D27. Conflating
 * them is how a customer ends up billed for scans they already had.
 */
export default async function CreditsPage() {
  const { workspace } = await loadWorkspace('personal');
  // A teen's own space has no credits, plan or points of its own (group 3.10).
  if (workspace?.teenSpace === 'teen') redirect('/app');
  if (!workspace) return <Empty title="No personal workspace yet" />;

  const path = '/app/credits';
  const [plan, balance, packs, purchases, mode] = await Promise.all([
    getPlanUsage(workspace.id),
    getCreditBalance(workspace.id),
    listCreditPacks(workspace.id),
    listCreditPurchases(workspace.id),
    getPaymentMode(workspace.id).catch(() => null),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle
          as="h1"
          title="Credits"
          lede={`${FREE_TIER_SENTENCE} One scan costs one credit, and credits never expire.`}
        />
        <ButtonLink href="/app/credits/buy">Buy credits</ButtonLink>
      </div>
      {mode?.mode === 'simulated' ? (
        <div role="status" className="rounded-[var(--radius-md)] border border-[var(--color-warn)] bg-[var(--color-warn-soft)] p-4 text-[13px] leading-relaxed text-[var(--color-ink)]">
          <strong>Demo payments.</strong> {mode.label}
        </div>
      ) : null}
      <CreditsClient
        plan={plan}
        balance={balance}
        packs={packs}
        purchases={purchases}
        onPurchase={purchaseCredits.bind(null, workspace.id, path)}
      />
    </div>
  );
}
