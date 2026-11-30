import { describe, expect, it } from 'vitest';
import { computeLayout } from '../../skeleton/src/console/art/layout';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  canvasPlacement,
  tvCanvasViewport,
  wallTileCssSize,
} from '../../skeleton/src/console/host-geometry';

const at = (width: number, height: number, dpr: number) => ({
  layout: computeLayout({ cssWidth: width, cssHeight: height, dpr }),
  container: { width, height },
  dpr,
});

describe('canvasPlacement', () => {
  it.each([
    [1280, 630, 1],
    [1280, 720, 1],
    [1920, 1080, 1],
    [390, 844, 3],
    [844, 390, 3],
    [1366, 657, 1.5],
  ])('%ix%i dpr %d: backing = art x prescale, centred inside the window on whole device px', (w, h, dpr) => {
    const { layout, container } = at(w, h, dpr);
    const place = canvasPlacement(layout, container, dpr);
    expect(place.backingWidth).toBe(layout.artWidth * layout.prescale);
    expect(place.backingHeight).toBe(layout.artHeight * layout.prescale);
    expect(place.cssWidth).toBe(layout.canvasCssWidth);
    expect(place.cssHeight).toBe(layout.canvasCssHeight);
    expect(place.left).toBeGreaterThanOrEqual(0);
    expect(place.top).toBeGreaterThanOrEqual(0);
    expect(place.left + place.cssWidth).toBeLessThanOrEqual(w);
    expect(place.top + place.cssHeight).toBeLessThanOrEqual(h);
    // centred to within one device pixel
    expect(Math.abs(w - place.cssWidth - 2 * place.left)).toBeLessThanOrEqual(2 / dpr);
    expect(Math.abs(h - place.cssHeight - 2 * place.top)).toBeLessThanOrEqual(2 / dpr);
    // on the device-pixel grid
    expect(Math.abs(place.left * dpr - Math.round(place.left * dpr))).toBeLessThan(1e-9);
    expect(Math.abs(place.top * dpr - Math.round(place.top * dpr))).toBeLessThan(1e-9);
  });

  it('is pixelated at an integer fit and linear (auto) otherwise', () => {
    const integer = at(1920, 1080, 1);
    expect(integer.layout.filtering).toBe('nearest');
    expect(canvasPlacement(integer.layout, integer.container, 1).imageRendering).toBe('pixelated');

    const fractional = at(1280, 630, 1);
    expect(fractional.layout.filtering).toBe('linear');
    expect(canvasPlacement(fractional.layout, fractional.container, 1).imageRendering).toBe('auto');
  });

  it('shows an integer fit 1:1 in device pixels', () => {
    const { layout, container } = at(1920, 1080, 1);
    const place = canvasPlacement(layout, container, 1);
    expect(place.cssWidth).toBe(place.backingWidth);
    expect(place.cssHeight).toBe(place.backingHeight);
  });

  it('places at 0,0 for an empty or invalid container and a bad dpr', () => {
    const { layout } = at(1280, 720, 1);
    expect(canvasPlacement(layout, { width: 0, height: Number.NaN }, Number.NaN)).toMatchObject({ left: 0, top: 0 });
  });
});

describe('tvCanvasViewport', () => {
  it.each([
    [1280, 630, 1],
    [1920, 1080, 1],
    [390, 844, 3],
  ])('%ix%i dpr %d: the tvScreen rect in canvas px, one game px per art px', (w, h, dpr) => {
    const { layout } = at(w, h, dpr);
    const vp = tvCanvasViewport(layout);
    const tv = layout.regions.tvScreen;
    const p = layout.prescale;
    expect(vp).toEqual({ x: tv.x * p, y: tv.y * p, width: GAME_WIDTH * p, height: GAME_HEIGHT * p, scale: p });
    expect(Number.isInteger(vp.scale)).toBe(true);
    expect(vp.x + vp.width).toBeLessThanOrEqual(layout.artWidth * p);
    expect(vp.y + vp.height).toBeLessThanOrEqual(layout.artHeight * p);
  });
});

describe('wallTileCssSize', () => {
  it('scales the tile by the CSS size of one art px', () => {
    const { layout } = at(1280, 630, 1);
    expect(wallTileCssSize(layout, 8)).toBeCloseTo(8 * layout.cssPerArt, 10);
  });
});
