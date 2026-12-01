import { describe, expect, it } from 'vitest';
import { FACE_LOST_MS, FacePreview, type FacePreviewHost } from '../../skeleton/src/console/face-preview';
import { faceGateParams, FACE_SENSITIVITY_DEFAULT } from '../../skeleton/src/adapters/face-gate';
import type { FaceReading } from '../../skeleton/src/adapters/face-adapter';

const params = faceGateParams('mouth', FACE_SENSITIVITY_DEFAULT);
const reading = (face: boolean, armed: boolean): FaceReading => ({
  timestamp: 0,
  face,
  level: face ? 0.05 : Number.NaN,
  on: false,
  params,
  armed,
});
const host = { highContrast: () => false, colour: () => 0, tr: (k: string) => k, stampText: () => undefined } as unknown as FacePreviewHost;

describe('face preview status', () => {
  it('says "Get ready…" while the face is found but the reading is still calming down, then the game sentence', () => {
    const preview = new FacePreview(host);
    preview.setFeed({ status: 'searching', video: null });
    expect(preview.statusKey(0)).toBe('face.status.loading');
    preview.push(reading(false, false), 100);
    expect(preview.statusKey(100 + FACE_LOST_MS)).toBe('face.status.searching');
    preview.push(reading(true, false), 1000);
    expect(preview.statusKey(1000)).toBe('face.status.ready');
    preview.push(reading(true, false), 1600);
    expect(preview.statusKey(1600)).toBe('face.status.ready');
    preview.push(reading(true, true), 1900);
    expect(preview.statusKey(1900)).toBe('face.status.found');
  });

  it('a frame the model misses keeps the last armed state; a new game starts with "Get ready…" again', () => {
    const preview = new FacePreview(host);
    preview.setFeed({ status: 'searching', video: {} as HTMLVideoElement });
    preview.push(reading(true, true), 0);
    preview.push(reading(false, false), 50);
    expect(preview.statusKey(60)).toBe('face.status.found');
    preview.setFeed({ status: 'searching', video: {} as HTMLVideoElement });
    preview.push(reading(true, false), 9000);
    expect(preview.statusKey(9000)).toBe('face.status.ready');
  });
});
