import { describe, expect, it } from 'vitest';

import { ANDROID_FALLBACK_HREF, IOS_FALLBACK_HREF, storeLinks, validStoreUrl } from './store-links';

describe('store links', () => {
  it('are unset by default, so the buttons use the web-app fallback', () => {
    expect(storeLinks({})).toEqual({ ios: null, play: null });
    expect(IOS_FALLBACK_HREF).toBe('/download#iphone');
    expect(ANDROID_FALLBACK_HREF).toBe('/download');
  });

  it('accept the real store hosts over https', () => {
    expect(storeLinks({ ios: 'https://apps.apple.com/au/app/snapapps/id123', play: 'https://play.google.com/store/apps/details?id=au.com.snapapps.app' })).toEqual({
      ios: 'https://apps.apple.com/au/app/snapapps/id123',
      play: 'https://play.google.com/store/apps/details?id=au.com.snapapps.app',
    });
  });

  it.each([
    ['http://apps.apple.com/app/id1'],
    ['https://example.com/app'],
    ['https://apps.apple.com.evil.test/app'],
    ['not a url'],
    [''],
  ])('refuse %j', (value) => {
    expect(validStoreUrl(value, ['apps.apple.com'])).toBeNull();
  });

  it('do not let an App Store address stand in for Google Play', () => {
    expect(storeLinks({ play: 'https://apps.apple.com/au/app/x/id1' }).play).toBeNull();
  });
});
