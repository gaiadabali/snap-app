import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Badge, Card, Empty } from '@/design/primitives';
import { getPurchaseReceipt } from '@/lib/panels/data';
import { loadWorkspace } from '@/lib/panels/workspace';

export const metadata = { title: 'Receipt' };

/**
 * The receipt of a credit purchase. Only a PAID purchase has one (the API
 * answers 409 otherwise). A payment made on a demo host is labelled as a
 * demo receipt and says it is not a tax invoice.
 */
export default async function PurchaseReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { workspace } = await loadWorkspace('personal');
  if (!workspace) return <Empty title="No personal workspace yet" />;
  const receipt = await getPurchaseReceipt(workspace.id, id).catch(() => null);
  if (!receipt) notFound();

  return (
    <div className="flex max-w-[560px] flex-col gap-4">
      <Link href="/app/credits" className="text-[13px] font-medium text-[var(--color-accent-strong)] hover:underline">
        ← Credits
      </Link>
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[18px] font-semibold text-[var(--color-ink)]">Receipt {receipt.receiptNumber}</h1>
          {receipt.simulated ? <Badge tone="warn">Demo</Badge> : <Badge tone="good">Paid</Badge>}
        </div>
        <p className="mt-1 text-[13px] text-[var(--color-ink-muted)]">{receipt.issuedAt.slice(0, 10)}</p>
        <dl className="mt-4 flex flex-col text-[14px]">
          <div className="flex justify-between border-b border-[var(--color-rule)] py-2">
            <dt>{receipt.description}</dt>
            <dd className="font-mono tabular">${receipt.exGstAud}</dd>
          </div>
          <div className="flex justify-between border-b border-[var(--color-rule)] py-2">
            <dt>GST</dt>
            <dd className="font-mono tabular">${receipt.gstAud}</dd>
          </div>
          <div className="flex justify-between py-2 font-medium">
            <dt>Total (AUD)</dt>
            <dd className="font-mono tabular">${receipt.totalAud}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[12px] leading-relaxed text-[var(--color-ink-muted)]">{receipt.note}</p>
      </Card>
    </div>
  );
}
