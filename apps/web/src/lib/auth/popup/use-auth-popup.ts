'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { canUsePopup, newPopupId, openPopup, watchPopup } from './god-auth-popup';

export type AuthPopupPhase = 'idle' | 'waiting' | 'closed';

/** The address the window opens, for this click's id. A promise when it has to be fetched first. */
export type PopupAddress = (pid: string) => string | Promise<string | null>;

/**
 * The opener side as a hook. `start` must be called straight from a click: it returns false when no
 * window opened (small screen, blocked), and the caller then lets the ordinary link navigate.
 */
export function useAuthPopup() {
  const [phase, setPhase] = useState<AuthPopupPhase>('idle');
  const stopRef = useRef<(() => void) | null>(null);
  const popupRef = useRef<Window | null>(null);
  const addressRef = useRef<PopupAddress | null>(null);

  const reset = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    popupRef.current = null;
  }, []);

  useEffect(() => reset, [reset]);

  const start = useCallback(
    (address: PopupAddress): boolean => {
      if (!canUsePopup(window)) return false;
      reset();
      const pid = newPopupId();
      // Opened blank, synchronously in the click, so a fetched address is not blocked as a popup.
      const popup = openPopup(window, 'about:blank', pid);
      if (popup === null) return false;
      popupRef.current = popup;
      addressRef.current = address;
      setPhase('waiting');
      stopRef.current = watchPopup({
        win: window,
        popup,
        pid,
        onDone: (next) => {
          reset();
          // A full navigation: the session cookie the window set is read by the next page.
          window.location.assign(next);
        },
        onClosed: () => {
          reset();
          setPhase('closed');
        },
      });
      // No address (the app could not start the sign-in): close the window and say nothing here;
      // the caller shows its own message.
      const giveUp = () => {
        if (popupRef.current !== popup) return;
        reset();
        popup.close();
        setPhase('idle');
      };
      void Promise.resolve(address(pid)).then((url) => {
        if (popupRef.current !== popup) return;
        if (url === null) giveUp();
        else popup.location.replace(new URL(url, window.location.href).toString());
      }, giveUp);
      return true;
    },
    [reset],
  );

  /** Brings the open window forward, or opens it again after it was closed (a click, so not blocked). */
  const reopen = useCallback((): boolean => {
    if (popupRef.current !== null && !popupRef.current.closed) {
      popupRef.current.focus();
      return true;
    }
    return addressRef.current !== null && start(addressRef.current);
  }, [start]);

  const cancel = useCallback(() => {
    const popup = popupRef.current;
    reset();
    try {
      popup?.close();
    } catch {
      // Already gone.
    }
    setPhase('idle');
  }, [reset]);

  return { phase, start, reopen, cancel };
}
