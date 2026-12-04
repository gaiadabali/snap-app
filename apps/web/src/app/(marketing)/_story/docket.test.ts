import { describe, expect, it } from 'vitest';

import { aud, claimCents, gstCents, totalCents } from './docket';

describe('home page sample docket', () => {
  it('adds up to the figures the page prints', () => {
    expect(aud(totalCents())).toBe('$60.75');
    expect(aud(gstCents())).toBe('$4.83');
    expect(aud(claimCents())).toBe('$40.25');
  });
});
