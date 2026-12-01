import { describe, expect, it } from 'vitest';
import { FACE_LOST_MS, FACE_READY_MS, FacePreview, type FacePreviewHost } from '../../skeleton/src/console/face-preview';
import { faceGateParams, FACE_SENSITIVITY_DEFAULT } from '../../skeleton/src/adapters/face-gate';
import type { FaceReading } from '../../skeleton/src/adapters/face-adapter';

const params = faceGateParams('mouth', FACE_SENSITIVITY_DEFAULT);
const reading = (face: boolean): FaceReading => ({ timestamp: 0, face, level: face ? 0.05 : Number.NaN, on: false, params });
const host = { highContrast: () => false, colour: () => 0, tr: (k: string) => k, stampText: () => undefined } as unknown as FacePreviewHost;

describe('face preview status', () => {
  it('says "Get ready…" for the first second with the face, then the game sentence (found)', () => {
    const preview = new FacePreview(host);
    preview.setFeed({ status: 'searching', video: null });
    expect(preview.statusKey(0)).toBe('face.status.loading');
    preview.push(reading(false), 100);
    expect(preview.statusKey(100 + FACE_LOST_MS)).toBe('face.status.searching');
    preview.push(reading(true), 1000);
    expect(preview.statusKey(1000)).toBe('face.status.ready');
    preview.push(reading(true), 1000 + FACE_READY_MS - 50);
    expect(preview.statusKey(1000 + FACE_READY_MS - 50)).toBe('face.status.ready');
    preview.push(reading(true), 1000 + FACE_READY_MS);
    expect(preview.statusKey(1000 + FACE_READY_MS)).toBe('face.status.found');
  });

  it('says it only once a game: a face that comes back goes straight to the sentence; a new game says it again', () => {
    const preview = new FacePreview(host);
    const video = {} as HTMLVideoElement;
    preview.setFeed({ status: 'searching', video });
    preview.push(reading(true), 0);
    preview.push(reading(true), 2000);
    preview.push(reading(false), 2100);
    expect(preview.statusKey(2100 + FACE_LOST_MS)).toBe('face.status.searching');
    preview.push(reading(true), 5000);
    expect(preview.statusKey(5000)).toBe('face.status.found');
    // The next game (a new camera video).
    preview.setFeed({ status: 'searching', video: {} as HTMLVideoElement });
    preview.push(reading(true), 9000);
    expect(preview.statusKey(9000)).toBe('face.status.ready');
  });
});
