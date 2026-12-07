/**
 * Where the "App Store" and "Google Play" buttons go. Two config fields, empty
 * until a real listing exists. NEVER filled in from a guess: an invented store
 * URL is a dead link on the page that is meant to build trust.
 *
 * To set one, either edit the constant below in the PR that ships the listing,
 * or build with `NEXT_PUBLIC_IOS_APP_STORE_URL` / `NEXT_PUBLIC_GOOGLE_PLAY_URL`
 * (Next inlines them at build time; see apps/web/Dockerfile).
 *
 * Only the store's own hosts are accepted (`apps.apple.com`, `play.google.com`):
 * anything else is treated as unset, so a typo or a pasted tracking redirect
 * cannot send people somewhere unexpected. While a field is unset, the buttons
 * use the web-app fallback.
 */
export const IOS_APP_STORE_URL: string | null = null;
export const GOOGLE_PLAY_URL: string | null = null;

/** The page the buttons fall back to: /download carries the web app and the direct Android file. */
export const IOS_FALLBACK_HREF = '/download#iphone';
export const ANDROID_FALLBACK_HREF = '/download';

const IOS_HOSTS = ['apps.apple.com', 'itunes.apple.com'];
const PLAY_HOSTS = ['play.google.com'];

/** The URL if it is https on one of `hosts`, else null. */
export function validStoreUrl(value: string | null | undefined, hosts: readonly string[]): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' && hosts.includes(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

export interface StoreLinks {
  ios: string | null;
  play: string | null;
}

/**
 * Written as literal `process.env.NEXT_PUBLIC_X` reads, which is the only form
 * Next inlines at build time.
 */
export function storeLinks(
  env: { ios?: string; play?: string } = {
    ios: process.env.NEXT_PUBLIC_IOS_APP_STORE_URL,
    play: process.env.NEXT_PUBLIC_GOOGLE_PLAY_URL,
  },
): StoreLinks {
  return {
    ios: validStoreUrl(env.ios, IOS_HOSTS) ?? validStoreUrl(IOS_APP_STORE_URL, IOS_HOSTS),
    play: validStoreUrl(env.play, PLAY_HOSTS) ?? validStoreUrl(GOOGLE_PLAY_URL, PLAY_HOSTS),
  };
}
