import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The owner's rule (2026-12-09): on a phone the page never zooms by pinch or double tap and never scrolls sideways.
 * The runtime check is scripts/mobile-audit.mjs (scrollWidth <= innerWidth at 320/360/390/430, run on server-f);
 * this is the part that needs no browser: the three places the lock lives must stay.
 */
const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

describe('pinch-zoom lock', () => {
  it('the viewport export locks the scale', () => {
    const layout = read('./app/layout.tsx');
    expect(layout).toMatch(/maximumScale:\s*1/);
    expect(layout).toMatch(/userScalable:\s*false/);
    expect(layout).toMatch(/initialScale:\s*1/);
  });

  it('html blocks pinch and double-tap zoom but keeps panning (iOS ignores user-scalable)', () => {
    const css = read('./app/globals.css');
    const html = /\nhtml\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(html).toMatch(/touch-action:\s*pan-x pan-y/);
  });

  it('a same-origin script cancels gesturestart and the layout loads it', () => {
    expect(read('../public/pinch-lock.js')).toMatch(/gesturestart[\s\S]*preventDefault/);
    expect(read('./app/layout.tsx')).toContain('src="/pinch-lock.js"');
  });
});

describe('assistant on phones', () => {
  it('never leaves the mascot tucked off the edge', () => {
    expect(read('./components/assistant/index.ts')).toContain("setSpot(0, !matchMedia('(max-width: 639px)').matches)");
  });
});
