'use client';

import { useEffect } from 'react';

import { finishInPopup } from '@/lib/auth/popup/god-auth-popup';

/** Hands the finished YourTal sign-in back to the tab that opened this window, or carries on here. */
export function PopupDone({ pid, next }: { pid: string | null; next: string | null }) {
  useEffect(() => {
    finishInPopup(window, { pid, next, fallback: '/app' });
  }, [pid, next]);
  return (
    <div className="auth-panel">
      <p role="status" className="auth-lede">
        Signing you in…
      </p>
    </div>
  );
}
