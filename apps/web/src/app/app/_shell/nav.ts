/**
 * Nav item lists for the two panels.
 *
 * Plain data — no fetching, no auth — so it can be imported from both a
 * server layout and the client-side sidebar that highlights the active link.
 */
export type NavItem = {
  href: string;
  label: string;
  /** A live count drawn beside the label by the sidebar (the Mail entry's unread count). */
  badge?: 'mail';
};

/** The YourTal points page. Shown only while the server has the YourTal link on. */
export const POINTS_HREF = '/app/points';

/** Spambank mail. Shown only while the server offers it to this person. */
export const MAIL_HREF = '/app/mail';
const MAIL_ITEM: NavItem = { href: MAIL_HREF, label: 'Mail', badge: 'mail' };

/** Whether the nav lists Mail: the signal that also decides whether the GOD switcher offers Spambank. */
export const mailListedIn = (items: readonly NavItem[]): boolean => items.some((item) => item.href === MAIL_HREF);

export const INDIVIDUAL_NAV: NavItem[] = [
  { href: '/app', label: 'Overview' },
  { href: '/app/documents', label: 'Documents' },
  { href: '/app/categories', label: 'Categories & budgets' },
  { href: '/app/analytics', label: 'Analytics' },
  { href: '/app/alerts', label: 'Alerts & checks' },
  { href: '/app/mileage', label: 'Mileage' },
  { href: '/app/goals', label: 'Goals' },
  { href: '/app/plan', label: 'Plan & usage' },
  { href: '/app/credits', label: 'Credits' },
  { href: '/app/family', label: 'Family' },
  { href: POINTS_HREF, label: 'YourTal points' },
  { href: '/app/connections', label: 'Connections' },
  { href: '/app/settings', label: 'Settings' },
];

/** What a teen's own space leaves out (group 3.10): its credits are the parent's, and teens earn no points. */
const NOT_FOR_TEENS = new Set(['/app/plan', '/app/credits', POINTS_HREF, MAIL_HREF]);

/**
 * The individual nav, without the points entry when the YourTal link is off
 * (`available: false`), without plan, credits, points and mail in a teen's own space
 * (mail is adults-only), and with the Mail entry, after Documents, only while the server
 * offers mail to this person (`mailAvailable`: the switch is on and they are not
 * impersonated).
 */
export function individualNavFor(yourtalAvailable: boolean, teenSpace = false, mailAvailable = false): NavItem[] {
  if (teenSpace) return INDIVIDUAL_NAV.filter((item) => !NOT_FOR_TEENS.has(item.href));
  const base = yourtalAvailable ? INDIVIDUAL_NAV : INDIVIDUAL_NAV.filter((item) => item.href !== POINTS_HREF);
  if (!mailAvailable) return base;
  const at = base.findIndex((item) => item.href === '/app/documents');
  return [...base.slice(0, at + 1), MAIL_ITEM, ...base.slice(at + 1)];
}

export const BUSINESS_NAV: NavItem[] = [
  { href: '/app/business', label: 'Overview' },
  { href: '/app/business/documents', label: 'Documents' },
  { href: '/app/business/bills', label: 'Bills' },
  { href: '/app/business/sales', label: 'Invoices & sales' },
  { href: '/app/business/ledger', label: 'Ledger' },
  { href: '/app/business/bas', label: 'BAS & GST' },
  { href: '/app/business/tax-pack', label: 'Tax pack' },
  { href: '/app/business/people', label: 'People & roles' },
  { href: '/app/business/stock', label: 'Stock' },
  { href: '/app/business/recurring', label: 'Recurring' },
  { href: '/app/business/connections', label: 'Connections' },
  { href: '/app/business/plan', label: 'Plan & usage' },
  { href: '/app/business/settings', label: 'Settings' },
];
