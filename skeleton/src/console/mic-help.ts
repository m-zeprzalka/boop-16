/**
 * Help for a microphone that would not start. A page can ask for the
 * microphone (the browser's own "Allow?" prompt), but it can never force that
 * prompt: once access is blocked for the site, or the page runs in an app's
 * built-in browser (Messenger, Facebook, Instagram), only the person can turn
 * it on. So the panel shows the steps for this phone and browser.
 *
 * Pure: the caller passes the user agent; the result is a list of I18n keys.
 */
import type { SoundAdapterErrorReason } from '../adapters/sound-adapter';

export type MicPlatform = 'android' | 'ios' | 'desktop';

/** The kind of device, from the user agent (iPadOS reports a Mac with touch: pass `touch`). */
export function micPlatform(userAgent: string, touch = false): MicPlatform {
  const ua = typeof userAgent === 'string' ? userAgent : '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (touch && /macintosh/i.test(ua))) return 'ios';
  return 'desktop';
}

/**
 * True for the browsers built into other apps (Messenger, Facebook,
 * Instagram, LINE, Snapchat, TikTok, X, an Android WebView). Most of them
 * cannot use the microphone at all.
 */
export function isInAppBrowser(userAgent: string): boolean {
  const ua = typeof userAgent === 'string' ? userAgent : '';
  return /FBAN|FBAV|FB_IAB|Instagram|Messenger|\bLine\/|Snapchat|musical_ly|TikTok|Twitter|; wv\)/i.test(ua);
}

/** The steps that turn the microphone on, in order, as I18n keys. */
export function micHelpKeys(
  reason: SoundAdapterErrorReason | undefined,
  platform: MicPlatform,
  inApp: boolean,
): readonly string[] {
  if (inApp) return ['mic.help.inApp'];
  switch (reason) {
    case 'denied':
      if (platform === 'android') return ['mic.help.android.site', 'mic.help.android.app'];
      if (platform === 'ios') return ['mic.help.ios.site', 'mic.help.ios.settings'];
      return ['mic.help.desktop'];
    case 'no-api':
      return ['mic.help.browser'];
    case 'busy':
      return ['mic.help.busy'];
    case 'no-device':
      return ['mic.help.noDevice'];
    default:
      return ['mic.help.reload'];
  }
}
