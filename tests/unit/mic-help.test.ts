import { describe, expect, it } from 'vitest';
import { isInAppBrowser, micHelpKeys, micPlatform } from '../../skeleton/src/console/mic-help';
import { t } from '../../skeleton/src/i18n/i18n';

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const MESSENGER_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/489.0.0.0;]';
const FACEBOOK_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]';

describe('microphone help', () => {
  it('tells the phone apart', () => {
    expect(micPlatform(ANDROID_CHROME)).toBe('android');
    expect(micPlatform(IPHONE_SAFARI)).toBe('ios');
    expect(micPlatform(IPAD_DESKTOP_UA, true)).toBe('ios');
    expect(micPlatform(IPAD_DESKTOP_UA, false)).toBe('desktop');
  });

  it('spots the browsers built into other apps, but not Chrome or Safari', () => {
    expect(isInAppBrowser(MESSENGER_ANDROID)).toBe(true);
    expect(isInAppBrowser(FACEBOOK_IOS)).toBe(true);
    expect(isInAppBrowser(ANDROID_CHROME)).toBe(false);
    expect(isInAppBrowser(IPHONE_SAFARI)).toBe(false);
  });

  it('gives the right steps for each case, every one in EN and PL', () => {
    expect(micHelpKeys('denied', 'android', false)).toEqual(['mic.help.android.site', 'mic.help.android.app']);
    expect(micHelpKeys('denied', 'ios', false)).toEqual(['mic.help.ios.site', 'mic.help.ios.settings']);
    expect(micHelpKeys('denied', 'desktop', false)).toEqual(['mic.help.desktop']);
    expect(micHelpKeys('no-api', 'android', true)).toEqual(['mic.help.inApp']);
    expect(micHelpKeys('denied', 'ios', true)).toEqual(['mic.help.inApp']);
    expect(micHelpKeys('busy', 'android', false)).toEqual(['mic.help.busy']);
    expect(micHelpKeys('no-device', 'desktop', false)).toEqual(['mic.help.noDevice']);
    expect(micHelpKeys('no-api', 'desktop', false)).toEqual(['mic.help.browser']);
    expect(micHelpKeys(undefined, 'desktop', false)).toEqual(['mic.help.reload']);
    const all = ['mic.help.title', 'mic.retry', 'mic.help.inApp', 'mic.help.android.site', 'mic.help.android.app', 'mic.help.ios.site', 'mic.help.ios.settings', 'mic.help.desktop', 'mic.help.browser', 'mic.help.busy', 'mic.help.noDevice', 'mic.help.reload'];
    for (const key of all) {
      expect(t(key, 'en'), key).not.toBe(key);
      expect(t(key, 'pl'), key).not.toBe(key);
    }
  });
});
