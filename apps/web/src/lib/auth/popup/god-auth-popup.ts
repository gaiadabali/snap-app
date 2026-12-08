/**
 * GOD sign-in popup, opener and popup sides. One copy lives in each GOD app (YourTal, SnapApps,
 * Free Tax Returns) with the same tests: change all of them together.
 *
 * Log in and Sign up open the sign-in in a centred window instead of leaving the page. The window
 * ends on this app's own `/auth/popup-done`, which tells the tab that opened it through
 * `postMessage` and is then closed by it. The message carries no code and no token: only the random
 * id this tab made and the path on this site to open next. The tab accepts it only from that window,
 * on its own origin (or an origin the app lists), with that id. Anything that stops the window
 * (blocked, a small or touch screen, no JavaScript) leaves the ordinary full-page link in charge.
 */

export const POPUP_MESSAGE_TYPE = 'god-auth-popup:done';
export const POPUP_DONE_PATH = '/auth/popup-done';
export const POPUP_WIDTH = 480;
export const POPUP_HEIGHT = 700;
/** Narrower than this, or touch only, the page navigates instead: popups there open as tabs. */
export const POPUP_MIN_VIEWPORT = 640;
/** How long the window waits for the tab to close it before it carries on by itself. */
export const POPUP_HANDOFF_MS = 2000;

export interface PopupResult {
  type: typeof POPUP_MESSAGE_TYPE;
  pid: string;
  next: string;
}

/** The parts of `window` the opener uses, so tests can pass a fake. */
export interface OpenerWindow {
  innerWidth: number;
  outerWidth: number;
  outerHeight: number;
  screenX: number;
  screenY: number;
  location: { origin: string };
  open(url: string, target: string, features: string): Window | null;
  matchMedia?(query: string): { matches: boolean };
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  setInterval(handler: () => void, ms: number): number;
  clearInterval(id: number): void;
}

/** The parts of `window` the popup's done page uses. */
export interface PopupWindow {
  opener: unknown;
  location: { origin: string; replace(url: string): void };
  setTimeout(handler: () => void, ms: number): number;
}

const PID = /^[0-9a-f]{32}$/;
// Control characters (C0 and DEL) and backslashes: a browser drops or rewrites them into `//host`.
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f\\]/;
const BASE = 'https://popup.invalid';

/** 128 random bits, hex: the id that ties the window's answer to this tab and this click. */
export function newPopupId(source: Pick<Crypto, 'getRandomValues'> = globalThis.crypto): string {
  const bytes = source.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function isPopupId(value: unknown): value is string {
  return typeof value === 'string' && PID.test(value);
}

/** A path on this site and nothing else: no scheme, no host, no `//` or backslash tricks. */
export function isSitePath(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return false;
  if (UNSAFE.test(value)) return false;
  try {
    const url = new URL(value, BASE);
    const path = `${url.pathname}${url.search}${url.hash}`;
    return url.origin === BASE && !path.startsWith('//');
  } catch {
    return false;
  }
}

/** Popups only where they behave like windows: wide enough, and not a touch-only device. */
export function canUsePopup(win: OpenerWindow): boolean {
  if (typeof win.open !== 'function' || win.innerWidth < POPUP_MIN_VIEWPORT) return false;
  const touchOnly = win.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;
  return !touchOnly;
}

/** Centred on the current window. No `noopener`: the window must be able to answer this tab. */
export function popupFeatures(win: OpenerWindow): string {
  const left = Math.max(0, Math.round(win.screenX + (win.outerWidth - POPUP_WIDTH) / 2));
  const top = Math.max(0, Math.round(win.screenY + (win.outerHeight - POPUP_HEIGHT) / 2));
  return `popup=yes,width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top}`;
}

export function popupName(pid: string): string {
  return `god-auth-${pid}`;
}

/** Opens the window from a click handler (no `await` before it). Null when the browser blocked it. */
export function openPopup(win: OpenerWindow, url: string, pid: string): Window | null {
  let popup: Window | null;
  try {
    popup = win.open(url, popupName(pid), popupFeatures(win));
  } catch {
    return null;
  }
  if (popup === null || popup.closed) return null;
  try {
    popup.focus();
  } catch {
    // Focus is a courtesy; the window is open either way.
  }
  return popup;
}

/** The `/auth/popup-done` address the sign-in ends on in the window, carrying where to go next. */
export function popupDonePath(pid: string, next: string): string {
  const query = new URLSearchParams({ pid, next: isSitePath(next) ? next : '/' });
  return `${POPUP_DONE_PATH}?${query.toString()}`;
}

/**
 * The window's answer, or null. Accepted only from the window this tab opened, from an expected
 * origin, of the right type, with this click's id, and naming a path on the site.
 */
export function acceptResult(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  expected: { origins: readonly string[]; source: unknown; pid: string },
): string | null {
  if (!expected.origins.includes(event.origin)) return null;
  if (event.source === null || event.source !== expected.source) return null;
  const data: unknown = event.data;
  if (typeof data !== 'object' || data === null) return null;
  const result = data as Partial<PopupResult>;
  if (result.type !== POPUP_MESSAGE_TYPE || result.pid !== expected.pid) return null;
  return isSitePath(result.next) ? result.next : null;
}

export interface WatchOptions {
  win: OpenerWindow;
  popup: Window;
  pid: string;
  /** Origins the answer may come from. Defaults to this tab's own. */
  origins?: readonly string[];
  onDone(next: string): void;
  onClosed(): void;
  pollMs?: number;
}

/** Listens for the window's answer and notices when it is closed first. Returns the stop function. */
export function watchPopup(options: WatchOptions): () => void {
  const { win, popup, pid } = options;
  const origins = options.origins ?? [win.location.origin];
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    win.removeEventListener('message', onMessage);
    win.clearInterval(timer);
  };
  function onMessage(event: MessageEvent) {
    const next = acceptResult(event, { origins, source: popup, pid });
    if (next === null) return;
    stop();
    try {
      popup.close();
    } catch {
      // Already closed.
    }
    options.onDone(next);
  }
  const timer = win.setInterval(() => {
    let closed = true;
    try {
      closed = popup.closed;
    } catch {
      // A window we cannot read is treated as gone.
    }
    if (!closed) return;
    stop();
    options.onClosed();
  }, options.pollMs ?? 500);
  win.addEventListener('message', onMessage);
  return stop;
}

function openerOf(win: PopupWindow): Window | null {
  const opener = (win.opener ?? null) as Window | null;
  try {
    return opener !== null && !opener.closed ? opener : null;
  } catch {
    return null;
  }
}

/**
 * On `/auth/popup-done`, in the window: hand `next` to the tab that opened it and let that tab close
 * the window. Same origin by default; `openerOrigin` names another origin only when the app lists
 * it in `allowedOrigins`. Without an opener we can answer, or if nobody closes the window in time,
 * the window simply goes on to `next` itself, so a sign-in never dead-ends.
 */
export function finishInPopup(
  win: PopupWindow,
  input: {
    pid: unknown;
    next: unknown;
    openerOrigin?: string | null;
    allowedOrigins?: readonly string[];
    fallback?: string;
  },
): 'posted' | 'navigated' {
  const next = isSitePath(input.next) ? input.next : (input.fallback ?? '/');
  const own = win.location.origin;
  const target =
    input.openerOrigin && input.openerOrigin !== own
      ? (input.allowedOrigins ?? []).includes(input.openerOrigin)
        ? input.openerOrigin
        : null
      : own;
  const opener = openerOf(win);
  if (opener !== null && target !== null && isPopupId(input.pid)) {
    let sameOriginOk = true;
    if (target === own) {
      try {
        sameOriginOk = opener.location.origin === own;
      } catch {
        sameOriginOk = false;
      }
    }
    if (sameOriginOk) {
      const message: PopupResult = { type: POPUP_MESSAGE_TYPE, pid: input.pid, next };
      opener.postMessage(message, target);
      win.setTimeout(() => win.location.replace(next), POPUP_HANDOFF_MS);
      return 'posted';
    }
  }
  win.location.replace(next);
  return 'navigated';
}
