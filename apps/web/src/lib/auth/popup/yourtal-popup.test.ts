import { describe, expect, it } from 'vitest';

import { throughPopup } from './yourtal-popup';

const PID = '0123456789abcdef0123456789abcdef';

describe('a YourTal sign-in opened as a popup', () => {
  it('ends on /auth/popup-done, carrying the page it would have opened', () => {
    const target = new URL('https://snapapps.example/app/receipts?x=1');
    expect(throughPopup(target, PID).toString()).toBe(
      `https://snapapps.example/auth/popup-done?pid=${PID}&next=%2Fapp%2Freceipts%3Fx%3D1`,
    );
  });

  it('carries a failure to the sign-in page the same way', () => {
    const target = new URL('https://snapapps.example/sign-in?error=yourtal_failed');
    expect(throughPopup(target, PID).pathname).toBe('/auth/popup-done');
    expect(throughPopup(target, PID).searchParams.get('next')).toBe('/sign-in?error=yourtal_failed');
  });

  it('leaves an ordinary full-page sign-in alone', () => {
    const target = new URL('https://snapapps.example/app');
    expect(throughPopup(target, null)).toBe(target);
  });
});
