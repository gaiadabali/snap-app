'use client';

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

import { useAuthPopup } from '@/lib/auth/popup/use-auth-popup';

/**
 * "Continue with YourTal" in a popup window (GOD apps, 2026-12-08). A real link to
 * `/auth/yourtal`, so it still works before hydration, without JavaScript, on a phone and when
 * popups are blocked. With the window open, the page shows a modal "Continue in the window that
 * opened" with Show and Cancel; the callback finishes in the window and this page moves on.
 */
export function YourtalPopupLink({
  href,
  fallbackHref,
  className,
  children,
}: {
  /** `/auth/yourtal?...`: what the window opens. */
  href: string;
  /** The page to go to when there is no window (a phone, popups blocked), if not `href` itself. */
  fallbackHref?: string;
  className?: string;
  children: ReactNode;
}) {
  const { phase, start, reopen, cancel } = useAuthPopup();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (phase !== 'idle' && !element.open) element.showModal();
    if (phase === 'idle' && element.open) element.close();
  }, [phase]);

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const separator = href.includes('?') ? '&' : '?';
    if (start((pid) => `${href}${separator}popup=${pid}`)) event.preventDefault();
  }

  const closed = phase === 'closed';
  return (
    <>
      <a href={fallbackHref ?? href} onClick={onClick} className={className}>
        {children}
      </a>
      <dialog
        ref={dialog}
        aria-labelledby="yourtal-popup-title"
        aria-describedby="yourtal-popup-body"
        onCancel={(event) => {
          event.preventDefault();
          cancel();
        }}
        className="pointer-events-auto m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-[var(--s-line,#e5e7eb)] bg-white p-6 text-left shadow-xl backdrop:bg-black/40"
      >
        <h2 id="yourtal-popup-title" className="auth-title text-xl">
          {closed ? 'The sign-in window was closed' : 'Continue in the window that opened'}
        </h2>
        <p id="yourtal-popup-body" aria-live="polite" className="auth-lede mt-2">
          {closed
            ? "You hadn't finished. Open it again to carry on, or cancel."
            : "Finish there with your YourTal account. This page updates by itself when you're done."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            autoFocus
            className="btn btn-primary"
            onClick={() => {
              if (!reopen()) window.location.assign(fallbackHref ?? href);
            }}
          >
            {closed ? 'Open it again' : 'Show the window'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={cancel}>
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
