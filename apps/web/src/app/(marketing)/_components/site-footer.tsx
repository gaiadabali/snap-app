import Link from 'next/link';

import { BUSINESS_SURFACES_ENABLED } from '@/lib/features';
import { ILLUSTRATIVE_NOTE, StoreButtons } from '@/design/site';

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
    heading: 'Same group',
    links: [
      { href: 'https://freetaxreturns.com.au', label: 'Free Tax Returns' },
      { href: 'https://spambank.gaiada.com', label: 'SpamBank' },
      { href: 'https://yourtal.gaiada.com', label: 'YourTal' },
    ],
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
            <Link href="/" className="inline-flex" aria-label="SnapApps, home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/snapapps-lockup.svg" width={160} height={54} alt="SnapApps" className="h-[54px] w-[160px]" />
            </Link>
            <p className="body mt-5 max-w-[36ch]">
              Receipts, bills and statements in one place, with your tax return in mind. Made in Australia.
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
            © {new Date().getFullYear()} SnapApps. Part of{' '}
            <a href="https://god.gaiada.com" className="underline underline-offset-2 hover:text-[var(--s-ink)]">
              Global Omni Data
            </a>
            .
          </span>
          <span>{ILLUSTRATIVE_NOTE} Not tax advice.</span>
        </div>
      </div>
    </footer>
  );
}
