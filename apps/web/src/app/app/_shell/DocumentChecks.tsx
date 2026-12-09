import Link from 'next/link';

import { Badge, Card } from '@/design/primitives';
import { FTR_URL } from '@/lib/ftr-link';
import { getDeductible, getDocumentFlags } from '@/lib/panels/data';

const dollars = (cents: number): string => `AUD $${(cents / 100).toFixed(2)}`;

/**
 * The two reads that sit above a receipt: "check this" flags and the deductible
 * highlight. Both are derived from the person's own records and both fail soft:
 * if either read fails the receipt still opens, just without that panel.
 *
 * Wording is deliberate. Flags say "worth a look", never "fraud", and the
 * deductible panel says it is not tax advice and points at Free Tax Returns.
 */
export async function DocumentChecks({ workspaceId, documentId }: { workspaceId: string; documentId: string }) {
  const [flags, deductible] = await Promise.all([
    getDocumentFlags(workspaceId, documentId).catch(() => null),
    getDeductible(workspaceId, documentId).catch(() => null),
  ]);
  const hasFlags = Boolean(flags && flags.flags.length > 0);
  const hasDeductible = Boolean(deductible && deductible.lines.some((l) => l.deductible));
  if (!hasFlags && !hasDeductible) return null;

  return (
    <div className="flex flex-col gap-4">
      {hasFlags && flags ? (
        <Card className="border-[var(--color-warn)]" aria-label="Check this">
          <div className="flex items-center gap-2">
            <Badge tone="warn">Check this</Badge>
            <span className="text-[13px] text-[var(--color-ink-muted)]">
              {flags.flags.length === 1 ? '1 thing' : `${flags.flags.length} things`} worth a look on this receipt
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-3">
            {flags.flags.map((f) => (
              <li key={f.id}>
                <div className="text-[14px] font-medium text-[var(--color-ink)]">{f.title}</div>
                <p className="text-[13px] leading-relaxed text-[var(--color-ink-muted)]">{f.detail}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-[var(--color-ink-muted)]">{flags.disclaimer}</p>
        </Card>
      ) : null}

      {hasDeductible && deductible ? (
        <Card aria-label="Likely deductible lines">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge tone="good">Looks deductible</Badge>
              <span className="text-[13px] text-[var(--color-ink-muted)]">
                Highlighted lines sit in a work category. The rest are faded.
              </span>
            </div>
            <span className="font-mono text-[15px] tabular text-[var(--color-ink)]">
              {dollars(deductible.possibleDeductionCents)} possible
            </span>
          </div>
          <ul className="mt-3 divide-y divide-[var(--color-rule)]">
            {deductible.lines.map((l) => (
              <li
                key={l.lineNumber}
                data-deductible={l.deductible ? 'yes' : 'no'}
                className={
                  l.deductible
                    ? 'flex items-baseline justify-between gap-3 bg-[var(--color-good-soft)] px-2 py-2'
                    : 'flex items-baseline justify-between gap-3 px-2 py-2 opacity-50'
                }
              >
                <span className="text-[13px] text-[var(--color-ink)]">
                  {l.description}
                  {l.deductible && l.categoryName ? (
                    <span className="ml-2 text-[12px] text-[var(--color-ink-muted)]">
                      {l.categoryName} ({l.taxLabel}){l.confirmed ? '' : ', not yet confirmed'}
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-[13px] tabular">${l.amount.replace(/(\.\d{2})\d*$/, '$1')}</span>
              </li>
            ))}
          </ul>
          {deductible.categories.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2 text-[12px] text-[var(--color-ink-muted)]">
              {deductible.categories.map((c) => (
                <li key={c.categoryName} className="rounded-[var(--radius-sm)] bg-[var(--color-surface-alt)] px-2 py-1">
                  {c.categoryName}: {dollars(c.amountCents)}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-3 text-[12px] leading-relaxed text-[var(--color-ink-muted)]">
            {deductible.disclaimer}{' '}
            <Link href={FTR_URL} className="font-medium text-[var(--color-accent-strong)] hover:underline">
              Do your return free at Free Tax Returns
            </Link>
            .
          </p>
        </Card>
      ) : null}
    </div>
  );
}
