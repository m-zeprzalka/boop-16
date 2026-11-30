import { describe, it, expect } from 'vitest';
import {
  createScanner,
  advanceScanner,
  moveScanner,
  pickedIndex,
} from '../../skeleton/src/console/scanner';

describe('Scanner', () => {
  it('starts on the first entry with no elapsed time', () => {
    expect(createScanner()).toEqual({ index: 0, elapsedInSlotMs: 0 });
    expect(pickedIndex(createScanner(), 3)).toBe(0);
  });

  it('returns null for an empty shelf', () => {
    expect(pickedIndex(createScanner(), 0)).toBeNull();
  });

  it('leaves the state unchanged on an empty shelf', () => {
    const s = createScanner();
    expect(advanceScanner(s, 5000, 0, 1000)).toBe(s);
    expect(moveScanner(s, 1, 0)).toBe(s);
  });

  it('advances one entry per interval', () => {
    const s = advanceScanner(createScanner(), 2500, 5, 1000);
    expect(s).toEqual({ index: 2, elapsedInSlotMs: 500 });
  });

  it('stays on index 0 with a single entry', () => {
    const s = advanceScanner(createScanner(), 12345, 1, 500);
    expect(s.index).toBe(0);
  });
});
