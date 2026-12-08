import type { Metadata } from 'next';

import { PopupDone } from './PopupDone';

export const metadata: Metadata = { title: 'Signing in', referrer: 'no-referrer', robots: { index: false } };

const one = (value: string | string[] | undefined): string | null => (typeof value === 'string' ? value : null);

/**
 * `/auth/popup-done`: where "Continue with YourTal" ends when it ran in a popup window. The id must
 * be the opener's and `next` a path on this site; `lib/auth/popup/god-auth-popup.ts` checks both.
 */
export default async function PopupDonePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return <PopupDone pid={one(params.pid)} next={one(params.next)} />;
}
