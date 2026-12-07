import Link from 'next/link';

import { Badge, Card, Empty, SectionTitle } from '@/design/primitives';
import { listAlerts, listFlags } from '@/lib/panels/data';
import { loadWorkspace } from '@/lib/panels/workspace';

export const metadata = { title: 'Alerts & checks' };

const KIND_LABEL: Record<string, string> = {
  price: 'Price rise',
  recurring: 'Subscription',
  duplicate: 'Duplicate',
  unusual: 'Unusual',
  budget: 'Budget',
  review: 'Review',
  credits: 'Credits',
  system: 'Notice',
};

/**
 * Alerts and "check this". Both lists are worked out from the person's own
 * receipts and card statements each time the page opens (nothing is stored,
 * nothing leaves the workspace). The wording is "worth a look", never a
 * finding of fraud: a person decides.
 */
export default async function AlertsPage() {
  const { workspace } = await loadWorkspace('personal');
  if (!workspace) return <Empty title="No personal workspace yet" />;

  const [alerts, checks] = await Promise.all([
    listAlerts(workspace.id).catch(() => null),
    listFlags(workspace.id).catch(() => null),
  ]);

  return (
    <div className="flex max-w-[860px] flex-col gap-8">
      <SectionTitle
        as="h1"
        title="Alerts & checks"
        lede="Price rises on things you buy again, subscriptions we found, repeat charges and receipts that look off. All worked out from your own receipts and statements."
      />

      <section aria-labelledby="alerts-h" className="flex flex-col gap-3">
        <h2 id="alerts-h" className="text-[15px] font-semibold text-[var(--color-ink)]">Alerts</h2>
        {alerts === null ? (
          <Empty title="Could not load alerts" body="Try again in a moment." />
        ) : alerts.length === 0 ? (
          <Empty title="Nothing to report" body="When a price goes up, a subscription shows up, or a charge repeats, it will appear here." />
        ) : (
          <ul className="flex flex-col gap-3">
            {alerts.map((a) => (
              <li key={a.id}>
                <Card>
                  <div className="flex items-center gap-2">
                    <Badge tone={a.kind === 'duplicate' || a.kind === 'unusual' ? 'warn' : 'accent'}>{KIND_LABEL[a.kind] ?? 'Alert'}</Badge>
                    <span className="text-[12px] text-[var(--color-ink-muted)]">{a.createdAt.slice(0, 10)}</span>
                  </div>
                  <div className="mt-2 text-[14px] font-medium text-[var(--color-ink)]">{a.title}</div>
                  <p className="text-[13px] leading-relaxed text-[var(--color-ink-muted)]">{a.body}</p>
                  {a.href ? (
                    <Link href={a.href} className="mt-2 inline-block text-[13px] font-medium text-[var(--color-accent-strong)] hover:underline">
                      Open
                    </Link>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="checks-h" className="flex flex-col gap-3">
        <h2 id="checks-h" className="text-[15px] font-semibold text-[var(--color-ink)]">Check this</h2>
        {checks === null ? (
          <Empty title="Could not load checks" body="Try again in a moment." />
        ) : checks.flags.length === 0 ? (
          <Empty title="Nothing to check" body="No duplicate receipts, odd totals, GST mismatches or unusual charges were found." />
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {checks.flags.map((f) => (
                <li key={f.id}>
                  <Card className="border-[var(--color-warn)]">
                    <div className="flex items-center gap-2">
                      <Badge tone="warn">Check this</Badge>
                      <span className="text-[12px] text-[var(--color-ink-muted)]">
                        {f.subject === 'receipt' ? 'Receipt' : 'Card statement'} · {f.date}
                      </span>
                    </div>
                    <div className="mt-2 text-[14px] font-medium text-[var(--color-ink)]">{f.title}</div>
                    <p className="text-[13px] leading-relaxed text-[var(--color-ink-muted)]">{f.detail}</p>
                    <Link href={f.href} className="mt-2 inline-block text-[13px] font-medium text-[var(--color-accent-strong)] hover:underline">
                      {f.subject === 'receipt' ? 'Open the receipt' : 'Open connections'}
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
            <p className="text-[12px] text-[var(--color-ink-muted)]">{checks.disclaimer}</p>
          </>
        )}
      </section>
    </div>
  );
}
