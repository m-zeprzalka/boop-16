import { describe, expect, it } from 'vitest';
import { cameraErrorKey, cameraHelpKeys } from '../../skeleton/src/console/camera-help';
import { STRING_KEYS, t } from '../../skeleton/src/i18n/i18n';
import type { FaceAdapterErrorReason } from '../../skeleton/src/adapters/face-adapter';

// Feature: face-adapter, Requirement 2.6: help for a camera that would not start, like the microphone's.

const REASONS: ReadonlyArray<FaceAdapterErrorReason | undefined> = ['denied', 'no-api', 'busy', 'no-device', 'model', 'other', undefined];

describe('camera help', () => {
  it('gives the right steps for each case', () => {
    expect(cameraHelpKeys('denied', 'android', false)).toEqual(['camera.help.android.site', 'camera.help.android.app']);
    expect(cameraHelpKeys('denied', 'ios', false)).toEqual(['camera.help.ios.site', 'camera.help.ios.settings']);
    expect(cameraHelpKeys('denied', 'desktop', false)).toEqual(['camera.help.desktop']);
    expect(cameraHelpKeys('no-api', 'android', true)).toEqual(['camera.help.inApp']);
    expect(cameraHelpKeys('no-api', 'desktop', false)).toEqual(['camera.help.browser']);
    expect(cameraHelpKeys('busy', 'desktop', false)).toEqual(['camera.help.busy']);
    expect(cameraHelpKeys('no-device', 'ios', false)).toEqual(['camera.help.noDevice']);
    expect(cameraHelpKeys(undefined, 'ios', false)).toEqual(['camera.help.reload']);
    // The face reader is not the browser's fault: its own help even in an app's browser.
    expect(cameraHelpKeys('model', 'android', true)).toEqual(['camera.help.model']);
  });

  it('names each reason with a sentence that says tapping took over', () => {
    expect(cameraErrorKey('denied')).toBe('face.error.denied');
    expect(cameraErrorKey('no-api')).toBe('face.error.browser');
    expect(cameraErrorKey('busy')).toBe('face.error.busy');
    expect(cameraErrorKey('no-device')).toBe('face.error.noDevice');
    expect(cameraErrorKey('model')).toBe('face.error.model');
    expect(cameraErrorKey('other')).toBe('face.error');
    expect(cameraErrorKey(undefined)).toBe('face.error');
  });

  it('every key exists in EN and PL', () => {
    for (const reason of REASONS) {
      for (const platform of ['android', 'ios', 'desktop'] as const) {
        for (const inApp of [false, true]) {
          for (const key of [...cameraHelpKeys(reason, platform, inApp), cameraErrorKey(reason)]) {
            expect(STRING_KEYS, key).toContain(key);
            expect(t(key, 'en')).not.toBe(t(key, 'pl'));
          }
        }
      }
    }
    for (const key of ['camera.help.title', 'camera.retry', 'face.error.short', 'face.panel.info']) expect(STRING_KEYS).toContain(key);
  });
});
