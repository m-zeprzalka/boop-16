import { describe, it, expect } from 'vitest';
import {
  EJECT_POP_MS,
  EJECT_TOTAL_MS,
  INSERT_HOVER_PX,
  INSERT_PLAN,
  INSERT_TOTAL_MS,
  REDUCED_INSERT_MS,
  STATIC_PATTERN_MS,
  createTransition,
  ejectCartPath,
  insertCartPath,
  insertFrameAt,
  slidePath,
  FADE_DURATION_MS,
  MAX_FADE_MS,
  SLIDE_DURATION_MS,
  SLIDE_PULL_PX,
  SLIDE_PULL_SHARE,
  type TransitionView,
} from '../../skeleton/src/console/transition';

const shelf = { x: 40, y: 300, w: 24, h: 8 };
const slot = { x: 380, y: 410, w: 24, h: 8 };

function recordingView() {
  const calls: string[] = [];
  const view: TransitionView = {
    drawSlide: (id, p) => calls.push(`slide:${id}:${p}`),
    drawFade: (id, p) => calls.push(`fade:${id}:${p}`),
    clear: () => calls.push('clear'),
  };
  return { calls, view };
}

describe('slidePath (Req 8.1)', () => {
  it('starts at the shelf rect', () => {
    expect(slidePath(0, shelf, slot)).toEqual({ x: shelf.x, y: shelf.y });
  });

  it('reaches 4 art px out of the shelf at the end of the pull phase', () => {
    expect(SLIDE_PULL_PX).toBe(4);
    expect(slidePath(SLIDE_PULL_SHARE, shelf, slot)).toEqual({ x: shelf.x, y: shelf.y - 4 });
  });

  it('ends at the slot', () => {
    expect(slidePath(1, shelf, slot)).toEqual({ x: slot.x, y: slot.y });
  });

  it('clamps progress and treats non-finite progress as 0', () => {
    expect(slidePath(-1, shelf, slot)).toEqual(slidePath(0, shelf, slot));
    expect(slidePath(2, shelf, slot)).toEqual(slidePath(1, shelf, slot));
    expect(slidePath(Number.NaN, shelf, slot)).toEqual(slidePath(0, shelf, slot));
  });

  it('stays on integer art px for every step', () => {
    const odd = { x: 10.4, y: 77.6 };
    for (let i = 0; i <= 100; i++) {
      const p = slidePath(i / 100, odd, slot);
      expect(Number.isInteger(p.x)).toBe(true);
      expect(Number.isInteger(p.y)).toBe(true);
    }
  });
});

describe('createTransition (Req 8.2, 14.1)', () => {
  it('keeps the reduced-motion fade within 0.5 s', () => {
    expect(FADE_DURATION_MS).toBeLessThanOrEqual(MAX_FADE_MS);
    expect(MAX_FADE_MS).toBeLessThanOrEqual(500);
  });

  it('uses the fade under reduced motion and ends once', () => {
    const { calls, view } = recordingView();
    const t = createTransition(view);
    let ends = 0;
    t.onEnd(() => ends++);
    t.start({ cartridgeId: 'ghost-hop', reducedMotion: true });
    t.update(FADE_DURATION_MS / 2);
    t.update(FADE_DURATION_MS);
    t.update(FADE_DURATION_MS);
    expect(ends).toBe(1);
    expect(t.running).toBe(false);
    expect(calls.some((c) => c.startsWith('slide'))).toBe(false);
    expect(calls).toEqual(['fade:ghost-hop:0', 'fade:ghost-hop:0.5', 'fade:ghost-hop:1', 'clear']);
  });

  it('uses the slide without reduced motion', () => {
    const { calls, view } = recordingView();
    const t = createTransition(view);
    t.start({ cartridgeId: 'music-box', reducedMotion: false });
    t.update(SLIDE_DURATION_MS);
    expect(calls).toEqual(['slide:music-box:0', 'slide:music-box:1', 'clear']);
  });

  it('skip fires the end callback once', () => {
    const { view } = recordingView();
    const t = createTransition(view);
    let ends = 0;
    t.onEnd(() => ends++);
    t.start({ cartridgeId: 'candle-keeper', reducedMotion: false });
    t.skip();
    t.skip();
    t.update(SLIDE_DURATION_MS);
    expect(ends).toBe(1);
    expect(t.running).toBe(false);
  });
});

describe('full insert animation as data (console-shell Requirement 20)', () => {
  it('runs the steps in order: lift, drop, click, LED, warm-up, title, within 2-3 s', () => {
    expect(INSERT_PLAN.map((s) => s.id)).toEqual(['lift', 'drop', 'click', 'led', 'warmUp', 'title']);
    for (let i = 1; i < INSERT_PLAN.length; i++) {
      expect(INSERT_PLAN[i]!.startMs).toBeGreaterThanOrEqual(INSERT_PLAN[i - 1]!.startMs);
    }
    expect(INSERT_TOTAL_MS).toBeGreaterThanOrEqual(2000);
    expect(INSERT_TOTAL_MS).toBeLessThanOrEqual(3000);
    expect(SLIDE_DURATION_MS).toBe(INSERT_TOTAL_MS);
  });

  it('gives the console what to draw at every moment, each cue switching on once', () => {
    const start = insertFrameAt(0);
    expect(start).toMatchObject({ cart: 0, cartVisible: true, click: false, led: false, warm: null, title: false });
    const end = insertFrameAt(INSERT_TOTAL_MS);
    expect(end).toMatchObject({ cart: 1, cartVisible: false, click: true, led: true, warm: 1, title: true, staticLevel: 0 });
    let prev = start;
    for (let t = 0; t <= INSERT_TOTAL_MS; t += 10) {
      const f = insertFrameAt(t);
      expect(f.cart).toBeGreaterThanOrEqual(prev.cart);
      for (const key of ['click', 'led', 'hum', 'title'] as const) if (prev[key]) expect(f[key], `${key}@${t}`).toBe(true);
      if (prev.warm !== null) expect(f.warm ?? -1).toBeGreaterThanOrEqual(prev.warm);
      // The LED is on only once the cartridge is in; the title only after the warm-up.
      if (f.led) expect(f.cartVisible).toBe(false);
      if (f.title) expect(f.warm).toBe(1);
      prev = f;
    }
    expect(insertFrameAt(Number.NaN)).toEqual(start);
    expect(insertFrameAt(-5)).toEqual(start);
    expect(insertFrameAt(1e9)).toEqual(end);
  });

  it('changes the static at most twice a second and fades it out (flash limit)', () => {
    let changes = 0;
    let last = insertFrameAt(0).staticPattern;
    let lastLevel = Number.POSITIVE_INFINITY;
    for (let t = 0; t <= INSERT_TOTAL_MS; t += 5) {
      const f = insertFrameAt(t);
      if (f.staticPattern !== last) changes += 1;
      last = f.staticPattern;
      if (f.staticLevel > 0) {
        expect(f.staticLevel).toBeLessThanOrEqual(lastLevel);
        lastLevel = f.staticLevel;
      }
    }
    expect(STATIC_PATTERN_MS).toBeGreaterThanOrEqual(1000 / 3);
    expect(changes).toBeLessThanOrEqual(Math.ceil(INSERT_TOTAL_MS / STATIC_PATTERN_MS));
  });

  it('lifts the cartridge above the slot, then drops it in, on whole art px', () => {
    expect(insertCartPath(0, shelf, slot)).toEqual({ x: shelf.x, y: shelf.y });
    expect(insertCartPath(1, shelf, slot)).toEqual({ x: slot.x, y: slot.y });
    const ys: number[] = [];
    for (let i = 0; i <= 100; i++) {
      const p = insertCartPath(i / 100, shelf, slot);
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      ys.push(p.y);
    }
    // It reaches a hover point INSERT_HOVER_PX above the slot, then only drops.
    const liftShare = 800 / 1150;
    expect(insertCartPath(liftShare, shelf, slot)).toEqual({ x: slot.x, y: slot.y - INSERT_HOVER_PX });
    const dropYs = ys.slice(Math.ceil(liftShare * 100));
    for (let i = 1; i < dropYs.length; i++) expect(dropYs[i]!).toBeGreaterThanOrEqual(dropYs[i - 1]!);
    expect(insertCartPath(Number.NaN, shelf, slot)).toEqual(insertCartPath(0, shelf, slot));
  });

  it('ejects backwards and shorter: pops up out of the slot, then glides back to the shelf', () => {
    expect(EJECT_TOTAL_MS).toBeLessThan(INSERT_TOTAL_MS);
    expect(EJECT_TOTAL_MS).toBeLessThanOrEqual(1000);
    expect(ejectCartPath(0, shelf, slot)).toEqual({ x: slot.x, y: slot.y });
    expect(ejectCartPath(EJECT_POP_MS / EJECT_TOTAL_MS, shelf, slot)).toEqual({ x: slot.x, y: slot.y - INSERT_HOVER_PX });
    expect(ejectCartPath(1, shelf, slot)).toEqual({ x: shelf.x, y: shelf.y });
  });

  it('can be skipped at any moment of the full or the reduced version, ending once', () => {
    for (const reducedMotion of [false, true]) {
      const total = reducedMotion ? REDUCED_INSERT_MS : INSERT_TOTAL_MS;
      for (const at of [0, 1, total / 4, total / 2, total - 1]) {
        const { calls, view } = recordingView();
        const t = createTransition(view);
        let ends = 0;
        t.onEnd(() => ends++);
        t.start({ cartridgeId: 'ghost-hop', reducedMotion });
        t.update(at);
        expect(t.running).toBe(true);
        t.skip();
        t.update(total);
        expect(ends).toBe(1);
        expect(t.running).toBe(false);
        expect(calls[calls.length - 1]).toBe('clear');
      }
    }
    expect(REDUCED_INSERT_MS).toBeLessThanOrEqual(500);
  });
});
