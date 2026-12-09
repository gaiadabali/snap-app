/**
 * Mobile audit: horizontal overflow, the pinch lock and the assistant's docking, at 320 / 360 / 390 / 430.
 *
 *   BASE_URL=http://127.0.0.1:3777 PW_MODULE=/path/to/node_modules/playwright SHOTS=./shots node apps/web/scripts/mobile-audit.mjs
 *
 * Needs a running build (`next start`) and Playwright; the repo does not depend on Playwright, so it is imported from PW_MODULE
 * (server-f keeps one in /opt/god-build/src/snap-pw). Exits 1 on any failure. It fails when:
 *   - document.documentElement.scrollWidth > window.innerWidth on any route,
 *   - the viewport meta lacks maximum-scale=1 / user-scalable=no, or <html> lacks touch-action: pan-x pan-y,
 *   - the assistant's launcher, mascot or open panel is not fully inside the viewport (also with a short viewport,
 *     which is what the on-screen keyboard does to it).
 * Wide elements and small tap targets are reported (not failed) so they can be read next to the screenshots.
 */
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const OUT = process.env.SHOTS ?? './mobile-shots';
const WIDTHS = [320, 360, 390, 430];
const ROUTES = [
  '/', '/features', '/how-it-works', '/pricing', '/download', '/support', '/delete-account',
  '/docs', '/docs/bas-and-gst', '/docs/capturing-receipts', '/docs/confidence-and-flags', '/docs/connecting-xero',
  '/docs/data-retention', '/docs/getting-started', '/docs/ledger-and-posted', '/docs/reviewing-corrections', '/docs/tax-pack',
  '/legal/privacy', '/legal/security', '/legal/terms',
  '/sign-in', '/register', '/forgot-password', '/reset-password', '/verify-email', '/invite-not-for-you',
  // Signed out these redirect to /sign-in; listed so a change to the guard shows up here.
  '/app', '/admin',
];
const ASSISTANT_ROUTES = new Set(['/', '/features', '/pricing', '/download', '/support']);

const pwEntry = process.env.PW_MODULE ? pathToFileURL(`${process.env.PW_MODULE}/index.mjs`).href : 'playwright';
const { chromium } = await import(pwEntry).catch(() => import(pathToFileURL(`${process.env.PW_MODULE}/index.js`).href));
mkdirSync(OUT, { recursive: true });

const failures = [];
const notes = [];
const fail = (m) => (failures.push(m), console.log('FAIL', m));
const note = (m) => (notes.push(m), console.log('note', m));

const inside = (r, w, h) => r.left >= -0.5 && r.top >= -0.5 && r.right <= w + 0.5 && r.bottom <= h + 0.5;
const name = (r) => (r === '/' ? 'home' : r.slice(1).replace(/\//g, '-'));

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const w of WIDTHS) {
  const h = 844;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route('**/api/assistant/status', (r) => r.fulfill({ json: { ok: true } }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));

  for (const route of ROUTES) {
    const tag = `${w}${route}`;
    await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => {});
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important} [data-reveal],[data-stagger]{opacity:1!important;transform:none!important}' });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const iw = window.innerWidth;
      const wide = [];
      for (const el of document.body.querySelectorAll('*')) {
        const b = el.getBoundingClientRect();
        if (!b.width || b.right <= iw + 1) continue;
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
        // Skip anything inside a scroller that is meant to scroll.
        let p = el.parentElement, scrolls = false;
        while (p && p !== document.body) {
          const o = getComputedStyle(p).overflowX;
          if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { scrolls = true; break; }
          p = p.parentElement;
        }
        if (!scrolls) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(b.right)}`);
      }
      const small = [...document.querySelectorAll('a[href],button,input,select,textarea,summary')]
        .filter((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width && cs.visibility !== 'hidden' && (b.height < 44 || b.width < 44) && !e.closest('.sa-root'); })
        .map((e) => `${e.tagName.toLowerCase()}:${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24)}`);
      return {
        path: location.pathname,
        sw: document.documentElement.scrollWidth,
        iw,
        meta: document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? '',
        ta: getComputedStyle(document.documentElement).touchAction,
        wide: wide.slice(0, 8),
        small: small.length,
        smallSample: small.slice(0, 4),
      };
    });
    if (r.sw > r.iw) fail(`${tag} (at ${r.path}) scrollWidth ${r.sw} > innerWidth ${r.iw}; wide: ${r.wide.join(', ')}`);
    else if (r.wide.length) note(`${tag} wide but clipped: ${r.wide.join(', ')}`);
    if (!/maximum-scale=1/.test(r.meta) || !/user-scalable=no/.test(r.meta)) fail(`${tag} viewport meta not locked: ${r.meta}`);
    if (!/pan-x/.test(r.ta) || !/pan-y/.test(r.ta) || /pinch|manipulation|auto/.test(r.ta)) fail(`${tag} html touch-action is "${r.ta}"`);
    if (r.small) note(`${tag} ${r.small} tap targets under 44px, e.g. ${r.smallSample.join(' | ')}`);
    if (route === '/') note(`${tag} top-right probe: ${await page.evaluate(() => { const e = document.elementFromPoint(window.innerWidth - 5, 5); return e ? e.tagName + '.' + e.className + ' / ' + (e.parentElement?.className ?? '') : 'none'; })}`);
    await page.screenshot({ path: `${OUT}/${name(route)}-${w}.png`, fullPage: true });

    if (ASSISTANT_ROUTES.has(route)) {
      const box = async (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, op: getComputedStyle(e).opacity, vis: getComputedStyle(e).visibility }; }, sel);
      await page.waitForSelector('.sa-launcher', { state: 'attached', timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(3600); // the clear-spot check runs at 0.6 / 1.5 / 3 s
      const L = await box('.sa-launcher');
      const D = await box('.sa-dock');
      if (!L) { fail(`${tag} assistant launcher missing`); continue; }
      const iw = w;
      // The orb is the visible seat; the mascot's own canvas may rise above the rim but must stay on screen.
      if (!inside(L, iw, h)) fail(`${tag} launcher outside viewport ${JSON.stringify(L)}`);
      if (D && D.vis !== 'hidden' && Number(D.op) > 0.1 && !inside(D, iw, h)) fail(`${tag} mascot outside viewport ${JSON.stringify(D)}`);
      await page.screenshot({ path: `${OUT}/${name(route)}-${w}-mascot.png` });
      if (route === '/') {
        await page.click('.sa-launcher');
        await page.waitForSelector('.sa-panel.is-in, .sa-root.sa-open', { timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(1400);
        for (const hh of [h, 460]) {
          await page.setViewportSize({ width: w, height: hh }); // the on-screen keyboard shrinks the visual viewport like this
          await page.waitForTimeout(900);
          const P = await box('.sa-panel');
          const D2 = await box('.sa-dock');
          const ow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
          if (!P || !inside(P, iw, hh)) fail(`${tag} panel (viewport h ${hh}) outside viewport ${JSON.stringify(P)}`);
          // The canvas has a transparent margin above the brackets (--sa-top of its height is empty), so the visible mascot starts lower.
          const topGap = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.querySelector('.sa-root')).getPropertyValue('--sa-top')) || 0);
          const D2v = D2 && { ...D2, top: D2.top + topGap * (D2.bottom - D2.top) };
          if (D2v && !inside(D2v, iw, hh)) fail(`${tag} mascot in open panel (h ${hh}) outside viewport ${JSON.stringify(D2)}`);
          if (ow) fail(`${tag} horizontal overflow with the panel open (h ${hh})`);
          await page.screenshot({ path: `${OUT}/${name(route)}-${w}-panel-h${hh}.png` });
        }
        await page.setViewportSize({ width: w, height: h });
      }
    }
  }
  if (errors.length) note(`${w} console errors: ${[...new Set(errors)].slice(0, 5).join(' || ')}`);
  await ctx.close();
}
await browser.close();
console.log(failures.length ? `MOBILE-AUDIT-FAIL (${failures.length})` : 'MOBILE-AUDIT-OK', `notes=${notes.length}`);
process.exit(failures.length ? 1 : 0);
