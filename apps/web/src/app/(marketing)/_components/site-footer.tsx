import Link from 'next/link';

import { BUSINESS_SURFACES_ENABLED } from '@/lib/features';
import { ILLUSTRATIVE_NOTE, StoreButtons } from '@/design/site';
import { Icon, SnapLockup } from '@/design/site/icons';
import { GOD_BRANDS, otherBrandSites } from '@/lib/god-brands';

/** The one Trust and privacy page every GOD site links to (owner 2026-12-08). */
export const TRUST_URL = 'https://god.gaiada.com/trust-and-privacy/';

const COLUMNS: Array<{ heading: string; links: Array<{ href: string; label: string }> }> = [
  {
    heading: 'Product',
    links: [
      { href: '/features', label: 'Features' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/download', label: 'Download' },
    ],
  },
  // The practice column is part of the business surfaces (docs/ECOSYSTEM.md
  // D34) and returns with them.
  ...(BUSINESS_SURFACES_ENABLED
    ? [
        {
          heading: 'For practices',
          links: [
            { href: '/pricing#practice', label: 'Practice plans' },
            { href: '/register', label: 'Onboard a firm' },
            { href: '/support', label: 'Talk to us' },
          ],
        },
      ]
    : []),
  {
    heading: 'Help',
    links: [
      { href: '/support', label: 'Help centre' },
      { href: '/delete-account', label: 'Delete account' },
      { href: '/docs', label: 'Guides' },
      { href: '/docs/getting-started', label: 'Getting started' },
      { href: '/sign-in', label: 'Sign in' },
    ],
  },
  {
    // Names and URLs come from lib/god-brands.ts, pinned to god.gaiada.com's brands.json.
    heading: 'Same group',
    links: otherBrandSites().map((b) => ({ href: b.href, label: b.name })),
  },
  {
    heading: 'Legal',
    links: [
      { href: '/legal/privacy', label: 'Privacy' },
      { href: '/legal/terms', label: 'Terms' },
      { href: '/legal/security', label: 'Security' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-[var(--s-edge)] bg-[var(--s-bg)]">
      <div className="shell pt-16 pb-10">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1.9fr]">
          <div>
            <Link href="/" className="inline-flex items-center" aria-label="SnapApps, home">
              <SnapLockup height={52} />
            </Link>
            <p className="body mt-5 max-w-[36ch]">
              Receipts, bills and statements in one place, with your tax return in mind. Made in Australia.
            </p>
            <p className="mt-4 max-w-[34ch] text-[0.8125rem] text-[var(--s-ink-4)]">
              SnapApps is part of {GOD_BRANDS.god.name} ({GOD_BRANDS.god.fullName}), with YourTal, Free Tax Returns and Spambank.
            </p>
            <StoreButtons className="mt-8" compact />
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:grid-cols-4">
            {COLUMNS.map((col) => (
              <div key={col.heading}>
                <h2 className="text-[0.8125rem] font-semibold tracking-[-0.005em] text-[var(--s-ink)]">
                  {col.heading}
                </h2>
                <ul className="mt-4 flex flex-col gap-3">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-[0.9375rem] text-[var(--s-ink-3)] transition-colors hover:text-[var(--s-ink)]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-[var(--s-edge)] pt-8 text-[0.8125rem] text-[var(--s-ink-3)] sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} SnapApps.{' '}
            <a href={GOD_BRANDS.god.url} className="font-medium underline underline-offset-2 hover:text-[var(--s-ink)]">
              {GOD_BRANDS.god.label}
            </a>
          </span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span>{ILLUSTRATIVE_NOTE} Not tax advice.</span>
            <a
              href={TRUST_URL}
              className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-[var(--s-brand-text)] px-4 text-[0.875rem] font-semibold text-[var(--s-brand-text)] transition-colors hover:bg-[var(--s-brand-soft)]"
            >
              <Icon name="lock" size={16} />
              Trust and privacy
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
