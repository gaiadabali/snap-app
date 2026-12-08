import { describe, expect, it, vi } from 'vitest';
import {
  POPUP_HANDOFF_MS,
  POPUP_MESSAGE_TYPE,
  acceptResult,
  canUsePopup,
  finishInPopup,
  isPopupId,
  isSitePath,
  newPopupId,
  openPopup,
  popupDonePath,
  popupFeatures,
  watchPopup,
  type OpenerWindow,
  type PopupWindow,
} from './god-auth-popup';

const ORIGIN = 'https://app.example';
const PID = '0123456789abcdef0123456789abcdef';

function fakeOpener(overrides: Partial<OpenerWindow> = {}) {
  const listeners = new Set<(event: MessageEvent) => void>();
  let tick: (() => void) | null = null;
  const win: OpenerWindow = {
    innerWidth: 1280,
    outerWidth: 1280,
    outerHeight: 800,
    screenX: 0,
    screenY: 0,
    location: { origin: ORIGIN },
    open: vi.fn(() => null),
    matchMedia: () => ({ matches: false }),
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    setInterval: (handler) => {
      tick = handler;
      return 1;
    },
    clearInterval: () => {
      tick = null;
    },
    ...overrides,
  };
  return {
    win,
    listeners,
    dispatch: (event: Partial<MessageEvent>) => {
      for (const listener of [...listeners]) listener(event as MessageEvent);
    },
    tick: () => tick?.(),
  };
}

/** A window, and spies on its `close` and `focus`. */
function fakePopup(closed = false) {
  const close = vi.fn();
  const focus = vi.fn();
  const popup = { closed, close, focus } as unknown as Window;
  return Object.assign(popup, { spies: { close, focus } });
}

describe('ids and paths', () => {
  it('makes 128-bit hex ids', () => {
    const id = newPopupId();
    expect(isPopupId(id)).toBe(true);
    expect(newPopupId()).not.toBe(id);
    expect(isPopupId('abc')).toBe(false);
    expect(isPopupId(PID.toUpperCase())).toBe(false);
  });

  it('accepts paths on this site only', () => {
    expect(isSitePath('/mail')).toBe(true);
    expect(isSitePath('/a?b=c#d')).toBe(true);
    for (const bad of [
      'https://evil.example/',
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      'javascript:alert(1)',
      'mail',
      '',
      null,
      42,
    ]) {
      expect(isSitePath(bad)).toBe(false);
    }
  });

  it('builds the done address with a safe next', () => {
    expect(popupDonePath(PID, '/mail')).toBe(`/auth/popup-done?pid=${PID}&next=%2Fmail`);
    expect(popupDonePath(PID, 'https://evil.example')).toBe(`/auth/popup-done?pid=${PID}&next=%2F`);
  });
});

describe('when to use a popup', () => {
  it('uses one on a wide, pointer screen', () => {
    expect(canUsePopup(fakeOpener().win)).toBe(true);
  });

  it('navigates instead on a small screen or a touch-only device', () => {
    expect(canUsePopup(fakeOpener({ innerWidth: 390 }).win)).toBe(false);
    expect(canUsePopup(fakeOpener({ matchMedia: () => ({ matches: true }) }).win)).toBe(false);
  });

  it('centres a 480 x 700 window and never asks for noopener', () => {
    const features = popupFeatures(fakeOpener({ screenX: 100, screenY: 50 }).win);
    expect(features).toBe('popup=yes,width=480,height=700,left=500,top=100');
    expect(features).not.toContain('noopener');
  });
});

describe('opening', () => {
  it('returns null when the browser blocks the popup (the caller then navigates)', () => {
    const { win } = fakeOpener();
    expect(openPopup(win, '/login', PID)).toBeNull();
    const throwing = fakeOpener({
      open: () => {
        throw new Error('blocked');
      },
    }).win;
    expect(openPopup(throwing, '/login', PID)).toBeNull();
    const closedAtOnce = fakeOpener({ open: () => fakePopup(true) }).win;
    expect(openPopup(closedAtOnce, '/login', PID)).toBeNull();
  });

  it('opens a named window and focuses it', () => {
    const popup = fakePopup();
    const open = vi.fn(() => popup);
    expect(openPopup(fakeOpener({ open }).win, '/login', PID)).toBe(popup);
    expect(open).toHaveBeenCalledWith('/login', `god-auth-${PID}`, expect.any(String));
    expect(popup.spies.focus).toHaveBeenCalled();
  });
});

describe('the origin check', () => {
  const popup = fakePopup();
  const good = {
    origin: ORIGIN,
    source: popup,
    data: { type: POPUP_MESSAGE_TYPE, pid: PID, next: '/mail' },
  };
  const expected = { origins: [ORIGIN], source: popup, pid: PID };

  it("accepts our own window's answer", () => {
    expect(acceptResult(good, expected)).toBe('/mail');
  });

  it('refuses another origin, another window, another click or a foreign next', () => {
    expect(acceptResult({ ...good, origin: 'https://evil.example' }, expected)).toBeNull();
    expect(acceptResult({ ...good, origin: 'null' }, expected)).toBeNull();
    expect(acceptResult({ ...good, source: fakePopup() }, expected)).toBeNull();
    expect(acceptResult({ ...good, source: null }, expected)).toBeNull();
    expect(acceptResult({ ...good, data: { ...good.data, pid: 'f'.repeat(32) } }, expected)).toBeNull();
    expect(acceptResult({ ...good, data: { ...good.data, type: 'other' } }, expected)).toBeNull();
    expect(
      acceptResult({ ...good, data: { ...good.data, next: 'https://evil.example' } }, expected),
    ).toBeNull();
    expect(acceptResult({ ...good, data: 'string' }, expected)).toBeNull();
  });
});

describe('watching the window', () => {
  it('finishes on the right answer, closes the window and stops listening', () => {
    const opener = fakeOpener();
    const popup = fakePopup();
    const onDone = vi.fn();
    const onClosed = vi.fn();
    watchPopup({ win: opener.win, popup, pid: PID, onDone, onClosed });
    opener.dispatch({
      origin: 'https://evil.example',
      source: popup,
      data: { type: POPUP_MESSAGE_TYPE, pid: PID, next: '/x' },
    });
    expect(onDone).not.toHaveBeenCalled();
    opener.dispatch({
      origin: ORIGIN,
      source: popup,
      data: { type: POPUP_MESSAGE_TYPE, pid: PID, next: '/home' },
    });
    expect(onDone).toHaveBeenCalledWith('/home');
    expect(popup.spies.close).toHaveBeenCalled();
    expect(opener.listeners.size).toBe(0);
    opener.tick();
    expect(onClosed).not.toHaveBeenCalled();
  });

  it('reports a window closed before it answered', () => {
    const opener = fakeOpener();
    const popup = fakePopup();
    const onClosed = vi.fn();
    watchPopup({ win: opener.win, popup, pid: PID, onDone: vi.fn(), onClosed });
    opener.tick();
    expect(onClosed).not.toHaveBeenCalled();
    (popup as { closed: boolean }).closed = true;
    opener.tick();
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(opener.listeners.size).toBe(0);
  });
});

describe('the done page in the window', () => {
  function fakePopupWindow(opener: unknown) {
    const replace = vi.fn();
    const timers: (() => void)[] = [];
    const win: PopupWindow = {
      opener,
      location: { origin: ORIGIN, replace },
      setTimeout: (handler, ms) => {
        expect(ms).toBe(POPUP_HANDOFF_MS);
        timers.push(handler);
        return 1;
      },
    };
    return { win, replace, timers };
  }

  it('answers its same-origin opener, then carries on by itself if nobody closes it', () => {
    const postMessage = vi.fn();
    const { win, replace, timers } = fakePopupWindow({
      closed: false,
      location: { origin: ORIGIN },
      postMessage,
    });
    expect(finishInPopup(win, { pid: PID, next: '/mail' })).toBe('posted');
    expect(postMessage).toHaveBeenCalledWith({ type: POPUP_MESSAGE_TYPE, pid: PID, next: '/mail' }, ORIGIN);
    expect(replace).not.toHaveBeenCalled();
    timers.forEach((run) => run());
    expect(replace).toHaveBeenCalledWith('/mail');
  });

  it('navigates itself without an opener, with a bad id, or when the opener is elsewhere', () => {
    const none = fakePopupWindow(null);
    expect(finishInPopup(none.win, { pid: PID, next: '/mail' })).toBe('navigated');
    expect(none.replace).toHaveBeenCalledWith('/mail');

    const postMessage = vi.fn();
    const badId = fakePopupWindow({ closed: false, location: { origin: ORIGIN }, postMessage });
    expect(finishInPopup(badId.win, { pid: 'nope', next: '/mail' })).toBe('navigated');

    const elsewhere = fakePopupWindow({
      closed: false,
      get location(): never {
        throw new Error('cross-origin');
      },
      postMessage,
    });
    expect(finishInPopup(elsewhere.win, { pid: PID, next: '/mail' })).toBe('navigated');
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('never sends a foreign next, and never posts to an origin the app does not list', () => {
    const postMessage = vi.fn();
    const opener = { closed: false, location: { origin: ORIGIN }, postMessage };
    const evilNext = fakePopupWindow(opener);
    finishInPopup(evilNext.win, { pid: PID, next: 'https://evil.example/' });
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ next: '/' }), ORIGIN);

    postMessage.mockClear();
    const unlisted = fakePopupWindow(opener);
    expect(
      finishInPopup(unlisted.win, { pid: PID, next: '/mail', openerOrigin: 'https://evil.example' }),
    ).toBe('navigated');
    expect(postMessage).not.toHaveBeenCalled();

    const listed = fakePopupWindow({ closed: false, postMessage });
    expect(
      finishInPopup(listed.win, {
        pid: PID,
        next: '/mail',
        openerOrigin: 'https://site.example',
        allowedOrigins: ['https://site.example'],
      }),
    ).toBe('posted');
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ next: '/mail' }),
      'https://site.example',
    );
  });
});
