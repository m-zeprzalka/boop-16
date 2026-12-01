import { describe, expect, it } from 'vitest';
import { cameraListed } from '../../skeleton/src/console/face-camera';

describe('is there a camera (Face offered)', () => {
  it('a listed camera: yes, with or without a microphone', () => {
    expect(cameraListed([{ kind: 'videoinput' }])).toBe(true);
    expect(cameraListed([{ kind: 'audioinput' }, { kind: 'videoinput' }, { kind: 'audiooutput' }])).toBe(true);
  });
  it('a microphone but no camera: no (a desktop without a webcam)', () => {
    expect(cameraListed([{ kind: 'audioinput' }, { kind: 'audiooutput' }])).toBe(false);
  });
  it('no inputs listed at all (a browser that hides devices before a permission): offered', () => {
    expect(cameraListed([])).toBe(true);
    expect(cameraListed([{ kind: 'audiooutput' }])).toBe(true);
  });
});
