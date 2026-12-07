/**
 * The free tier, in the words the app uses everywhere (owner and Ben, 2026-12-07:
 * SnapApps is free to use, credit packs stay for people who scan more).
 *
 * The NUMBER is not here: it is `FREE_SCANS_AT_SIGNUP` in
 * `app/(marketing)/pricing/credit-packs.ts`, which a test pins to what the
 * server grants. This file only frames it, so the pricing page, the buy page
 * and the credits page say the same thing.
 */
import { FREE_SCANS_AT_SIGNUP } from '@/app/(marketing)/pricing/credit-packs';

export const FREE_TIER_HEADLINE = 'Free to use';

/** One sentence for the top of a buying or credits screen. */
export const FREE_TIER_SENTENCE =
  `SnapApps is free to use. Every account starts with ${FREE_SCANS_AT_SIGNUP} free scans, no card. ` +
  'Credit packs are only for when you want to scan more.';
