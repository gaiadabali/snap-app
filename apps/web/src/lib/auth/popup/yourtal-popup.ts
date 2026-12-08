import type { NextRequest, NextResponse } from 'next/server';

import { YOURTAL_FLOW_COOKIE_OPTIONS, YOURTAL_FLOW_COOKIE_PATH } from '@/lib/auth/yourtal-flow';
import { isPopupId, popupDonePath } from './god-auth-popup';

/**
 * "Continue with YourTal" in a popup window (GOD apps, 2026-12-08). `/auth/yourtal?popup=<id>`
 * marks the flow with this cookie; every way the callback ends then goes through
 * `/auth/popup-done`, which hands the page to the tab that opened the window. Same options and
 * path as the flow cookie, so it travels with it and is deleted with it.
 */
export const YOURTAL_POPUP_COOKIE = 'snap_yt_popup';

/** On `/auth/yourtal`: mark this flow as a popup's, or clear a mark left by an earlier one. */
export function markPopup(response: NextResponse, popup: string | null): void {
  if (isPopupId(popup)) response.cookies.set(YOURTAL_POPUP_COOKIE, popup, YOURTAL_FLOW_COOKIE_OPTIONS);
  else clearPopup(response);
}

export function popupIdOf(request: NextRequest): string | null {
  const value = request.cookies.get(YOURTAL_POPUP_COOKIE)?.value;
  return isPopupId(value) ? value : null;
}

export function clearPopup(response: NextResponse): void {
  response.cookies.delete({ name: YOURTAL_POPUP_COOKIE, path: YOURTAL_FLOW_COOKIE_PATH });
}

/** Where a popup's sign-in goes instead of `target`: the done page, carrying `target`'s path. */
export function throughPopup(target: URL, popup: string | null): URL {
  if (popup === null) return target;
  return new URL(popupDonePath(popup, `${target.pathname}${target.search}`), target);
}
