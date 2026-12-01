/**
 * Help for a face source that would not start, like the microphone's (`mic-help.ts`):
 * a page can ask for the camera, but once access is blocked for the site, or the page
 * runs in an app's built-in browser, only the person can turn it on. So the settings
 * show the steps for this phone and browser.
 *
 * Pure: the caller passes the platform (`micPlatform`) and whether the page is in an
 * app's browser (`isInAppBrowser`); the results are I18n keys.
 */
import type { FaceAdapterErrorReason } from '../adapters/face-adapter';
import type { MicPlatform } from './mic-help';

/** The short line in the settings for each reason (the full sentence, with "You play by tapping now"). */
export function cameraErrorKey(reason: FaceAdapterErrorReason | undefined): string {
  switch (reason) {
    case 'denied':
      return 'face.error.denied';
    case 'no-api':
      return 'face.error.browser';
    case 'busy':
      return 'face.error.busy';
    case 'no-device':
      return 'face.error.noDevice';
    case 'model':
      return 'face.error.model';
    default:
      return 'face.error';
  }
}

/** The steps that turn the camera on, in order, as I18n keys. */
export function cameraHelpKeys(
  reason: FaceAdapterErrorReason | undefined,
  platform: MicPlatform,
  inApp: boolean,
): readonly string[] {
  if (inApp && reason !== 'model') return ['camera.help.inApp'];
  switch (reason) {
    case 'denied':
      if (platform === 'android') return ['camera.help.android.site', 'camera.help.android.app'];
      if (platform === 'ios') return ['camera.help.ios.site', 'camera.help.ios.settings'];
      return ['camera.help.desktop'];
    case 'no-api':
      return ['camera.help.browser'];
    case 'busy':
      return ['camera.help.busy'];
    case 'no-device':
      return ['camera.help.noDevice'];
    case 'model':
      return ['camera.help.model'];
    default:
      return ['camera.help.reload'];
  }
}
