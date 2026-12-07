import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Regression guards for the 2026-11-27 axe run on snapapps.gaiada.com.
 *
 * 1. Step numerals (color-contrast): the old home's `.story-num` was a 13%
 *    ink wash, ~1.2:1. The redesigned home (`_story/`) numbers its steps with
 *    `.sa-n`; it must use solid text colours that pass AA on every step ground,
 *    never the fill orange on a light ground. The pairs are computed from the
 *    real tokens in site.css and story.css.
 * 2. The iPhone entry in the get-the-app pair must not be a role=button or
 *    carry an aria-label that overrides its visible text
 *    (label-content-name-mismatch). It is now a plain link to /download.
 */
const SITE = readFileSync(join(__dirname, 'site.css'), 'utf8');
const STORY = readFileSync(join(__dirname, '..', '..', 'app', '(marketing)', '_story', 'story.css'), 'utf8');
const INDEX = readFileSync(join(__dirname, 'index.tsx'), 'utf8');

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A token's value inside the block that opens with `selector` (first match). */
function token(block: string, name: string): string {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  if (!m) throw new Error(`token ${name} not found`);
  return m[1]!;
}
const LIGHT_AT = SITE.indexOf('\n:root {');
const DARK_AT = SITE.indexOf('\n:root[data-theme="dark"] {');
const LIGHT = SITE.slice(LIGHT_AT, SITE.indexOf('\n}\n', LIGHT_AT));
const DARK = SITE.slice(DARK_AT, SITE.indexOf('\n}\n', DARK_AT));

const THEMES = {
  light: { block: LIGHT, brandText: '#b2300f', fallbackBrandText: null },
  dark: { block: DARK, brandText: '#ff8a66', fallbackBrandText: null },
} as const;

describe.each(Object.entries(THEMES))('site text tokens (%s)', (_name, t) => {
  const grounds = [token(t.block, '--s-bg'), token(t.block, '--s-mist')];
  it.each(grounds)('--s-ink-3 on %s is AA', (g) => {
    expect(ratio(token(t.block, '--s-ink-3'), g)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(grounds)('--s-brand-text on %s is AA', (g) => {
    expect(token(t.block, '--s-brand-text')).toBe(t.brandText);
    expect(ratio(token(t.block, '--s-brand-text'), g)).toBeGreaterThanOrEqual(4.5);
  });
  it('the fill orange is not usable as text on the page ground', () => {
    expect(ratio(token(LIGHT, '--s-brand'), token(LIGHT, '--s-bg'))).toBeLessThan(4.5);
  });
});

describe('_story/story.css step numerals (.sa-n)', () => {
  const rules = STORY.replace(/\/\*[\s\S]*?\*\//g, '');
  const scope = rules.slice(0, rules.indexOf('}'));
  const sa = (name: string) => token(scope, name);
  const rule = (sel: string) => {
    const at = rules.indexOf(`${sel} {`);
    if (at < 0) throw new Error(`rule ${sel} not found`);
    return rules.slice(at, rules.indexOf('}', at));
  };
  const colourVar = (sel: string) => /color:\s*var\((--sa-[a-z-]+)\)/.exec(rule(sel))?.[1];

  it('light steps use the text orange, AA on paper and white', () => {
    const v = colourVar('.sa-n');
    expect(v).toBe('--sa-orange-text');
    expect(sa(v!)).toBe(THEMES.light.brandText);
    for (const g of [sa('--sa-paper'), '#ffffff']) expect(ratio(sa(v!), g)).toBeGreaterThanOrEqual(4.5);
  });

  it('the night step uses a light orange, AA on the ink ground, never the fill orange', () => {
    const v = colourVar('.sa-step--night .sa-n');
    expect(v).toBeDefined();
    expect(v).not.toBe('--sa-orange');
    expect(ratio(sa(v!), sa('--sa-ink'))).toBeGreaterThanOrEqual(4.5);
  });

  it('no numeral rule uses an ink wash', () => {
    for (const sel of ['.sa-n', '.sa-step--night .sa-n']) expect(rule(sel)).not.toMatch(/transparent|color-mix/);
  });
});

describe('iPhone entry in the get-the-app pair', () => {
  const block = INDEX.slice(INDEX.indexOf('export function StoreButtons'), INDEX.indexOf('function AndroidGlyph'));
  it('is not a role=button and carries no aria-label overriding its visible text', () => {
    expect(block).not.toMatch(/role="button"/);
    expect(block).not.toMatch(/aria-label/);
    expect(block).not.toMatch(/tabIndex/);
    expect(block).toContain('Get it for iPhone');
    // The fallback (no store listing configured) is a plain link to /download#iphone.
    expect(block).toMatch(/<Link href=\{IOS_FALLBACK_HREF\} className="store">/);
    expect(block).toMatch(/rel="noopener noreferrer"/);
  });
});
