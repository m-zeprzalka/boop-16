import { describe, expect, it } from 'vitest';
import { MANIFEST_ICONS } from '../../skeleton/pwa/icons';
import {
  APP_DESCRIPTION,
  MANIFEST_FILE,
  installHeadTags,
  webAppManifest,
} from '../../skeleton/pwa/manifest';
import { installTagDescriptors, pwaAssets } from '../../skeleton/pwa/vite-plugin';
import { PALETTE } from '../../skeleton/src/console/art/palette';

// Feature: pwa-offline, Requirements 1 and 4: the manifest and the install head tags.

const BASE = '/kiroween-2026/';
const manifest = webAppManifest();

describe('web app manifest', () => {
  it('names the app and describes it in English', () => {
    expect(manifest.name).toBe('BOOP-16');
    expect(manifest.short_name).toBe('BOOP-16');
    expect(manifest.description).toBe(
      'One boop. Every game. A retro game console where children with disabilities play every game with one signal.',
    );
    expect(APP_DESCRIPTION).toBe(manifest.description);
    expect(manifest.lang).toBe('en');
  });

  it('starts at and is scoped to the base root, relative to the manifest URL', () => {
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.id).toBe('./');
    // The manifest lives at the base root, so './' resolves to the base on any host.
    const manifestUrl = new URL(`${BASE}${MANIFEST_FILE}`, 'https://example.test');
    expect(new URL(manifest.start_url, manifestUrl).pathname).toBe(BASE);
    expect(new URL(manifest.scope, manifestUrl).pathname).toBe(BASE);
  });

  it('opens fullscreen in any orientation, falling back to standalone', () => {
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.orientation).toBe('any');
  });

  it('takes its colours from the console palette', () => {
    expect(manifest.background_color).toBe(PALETTE.indigoDeep);
    expect(manifest.theme_color).toBe(PALETTE.indigoDeep);
  });

  it('lists the 192 and 512 any icons and the 512 maskable icon as PNG files under the base', () => {
    expect(manifest.icons).toEqual([
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
    const files = new Set(pwaAssets().map((a) => a.fileName));
    for (const icon of manifest.icons) expect(files, icon.src).toContain(icon.src);
    expect(manifest.icons.map((i) => i.src)).toEqual(MANIFEST_ICONS.map((i) => i.fileName));
  });

  it('is written as JSON that parses back to the same manifest', () => {
    const asset = pwaAssets().find((a) => a.fileName === MANIFEST_FILE);
    expect(asset?.contentType).toBe('application/manifest+json');
    expect(JSON.parse(String(asset?.source))).toEqual(manifest);
  });
});

describe('install head tags', () => {
  const tags = installHeadTags(BASE);
  const find = (attr: string, value: string) => tags.find((t) => t.attrs[attr] === value)?.attrs;

  it('link the manifest, the icons and the theme colour under the base path', () => {
    expect(find('rel', 'manifest')?.href).toBe(`${BASE}manifest.webmanifest`);
    expect(find('rel', 'apple-touch-icon')).toEqual({
      rel: 'apple-touch-icon',
      sizes: '180x180',
      href: `${BASE}icons/apple-touch-icon.png`,
    });
    expect(find('rel', 'icon')?.href).toBe(`${BASE}icons/icon-192.png`);
    expect(find('name', 'theme-color')?.content).toBe(PALETTE.indigoDeep);
  });

  it('mark the page as a home-screen app on Android and iOS', () => {
    expect(find('name', 'mobile-web-app-capable')?.content).toBe('yes');
    expect(find('name', 'apple-mobile-web-app-capable')?.content).toBe('yes');
    expect(find('name', 'apple-mobile-web-app-status-bar-style')?.content).toBe('black');
    expect(find('name', 'apple-mobile-web-app-title')?.content).toBe('BOOP-16');
  });

  it('are injected into the head of every page as Vite tag descriptors', () => {
    const descriptors = installTagDescriptors(BASE);
    expect(descriptors).toHaveLength(tags.length);
    for (const d of descriptors) expect(d.injectTo).toBe('head');
  });
});
