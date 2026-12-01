import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  activeSignalSource,
  controlOptions,
  faceAvailable,
  isNavigationKey,
  motionAvailable,
  preselectedControl,
} from '../../skeleton/src/console/control-choice';
import type { ShellScreen } from '../../skeleton/src/console/shell-flow';
import type { SignalSource } from '../../skeleton/src/settings/console-settings';

const sourceArb = fc.constantFrom<SignalSource>('press', 'sound', 'motion', 'face');
const screenArb = fc.constantFrom<ShellScreen>('home', 'inserting', 'choosing', 'playing', 'summary');
const envArb = fc.record({ motionControl: fc.boolean(), touch: fc.boolean(), motionSensor: fc.boolean(), camera: fc.boolean() });

describe('the ways to play', () => {
  // Feature: console-shell, Property 26: The ways to play: tapping and the voice always, phone movement only when it is on and the device can tilt
  // **Validates: Requirements 31.2, 34.4**
  it('Property 26: tapping and the voice are always offered; phone movement only with motion on, a touch screen and a sensor', () => {
    fc.assert(
      fc.property(envArb, sourceArb, (env, last) => {
        const options = controlOptions(env);
        expect(options.slice(0, 2)).toEqual(['press', 'sound']);
        const tilt = env.motionControl && env.touch && env.motionSensor;
        expect(options.includes('motion')).toBe(tilt);
        expect(motionAvailable(env)).toBe(tilt);
        // The face wherever there is a camera, always last (face-adapter 3.1).
        expect(options.includes('face')).toBe(env.camera);
        expect(faceAvailable(env)).toBe(env.camera);
        if (env.camera) expect(options.at(-1)).toBe('face');
        expect(options.length).toBe(2 + (tilt ? 1 : 0) + (env.camera ? 1 : 0));
        const pre = preselectedControl(options, last);
        expect(pre).toBeGreaterThanOrEqual(0);
        expect(pre).toBeLessThan(options.length);
        expect(options[pre]).toBe(options.includes(last) ? last : 'press');
      }),
      { numRuns: 200 },
    );
  });

  // Feature: console-shell, Property 27: The microphone and the motion sensor never listen on the games list
  // **Validates: Requirements 29.5, 29.6**
  it('Property 27: only a game (and a scanned summary) listens to the chosen way; every other screen hears only a tap or a key', () => {
    fc.assert(
      fc.property(screenArb, sourceArb, fc.boolean(), (screen, signalSource, scanning) => {
        const active = activeSignalSource(screen, { signalSource, scanning });
        if (screen === 'home' || screen === 'inserting' || screen === 'choosing') expect(active).toBe('press');
        if (screen === 'playing') expect(active).toBe(signalSource);
        if (screen === 'summary') expect(active).toBe(scanning ? signalSource : 'press');
      }),
      { numRuns: 200 },
    );
  });

  it('the arrows, Tab and Shift move between buttons; Space, Enter and letters do not', () => {
    for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'ShiftLeft', 'ShiftRight']) {
      expect(isNavigationKey(code), code).toBe(true);
    }
    for (const code of ['Space', 'Enter', 'NumpadEnter', 'KeyA', 'Digit1', undefined]) expect(isNavigationKey(code)).toBe(false);
  });
});
