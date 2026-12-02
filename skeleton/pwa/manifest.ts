/**
 * The web app manifest and the head tags every page gets, so the console and
 * each game can be installed to a home screen. Pure data; the colours come
 * from the console palette. URLs in the manifest are relative to the manifest
 * itself, which sits at the base root, so they follow the Vite base path.
 */
import { PALETTE } from '../src/console/art/palette';
import { APPLE_TOUCH_ICON, MANIFEST_ICONS } from './icons';

/** The manifest file name, at the base root. */
export const MANIFEST_FILE = 'manifest.webmanifest';

export const APP_NAME = 'BOOP-16';
export const APP_DESCRIPTION =
  'One boop. Every game. A retro game console where children with disabilities play every game with one signal.';

/** The splash screen and the page share the console wall colour. */
export const BACKGROUND_COLOR = PALETTE.indigoDeep;
/** The browser and status bar colour: the same night blue, so the frame and the page meet without a seam. */
export const THEME_COLOR = PALETTE.indigoDeep;

export interface ManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: 'image/png';
  readonly purpose: 'any' | 'maskable';
}

export interface WebAppManifest {
  readonly id: string;
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly lang: string;
  readonly dir: 'ltr';
  readonly start_url: string;
  readonly scope: string;
  readonly display: 'fullscreen';
  readonly display_override: readonly string[];
  readonly orientation: 'any';
  readonly background_color: string;
  readonly theme_color: string;
  readonly categories: readonly string[];
  readonly icons: readonly ManifestIcon[];
}

/**
 * The manifest. `start_url`, `scope` and `id` are `./`: the base root, wherever
 * the site is hosted. Fullscreen first (Android), then standalone (iOS and
 * desktop, which have no fullscreen app mode).
 */
export function webAppManifest(): WebAppManifest {
  return {
    id: './',
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    lang: 'en',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'any',
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    categories: ['games', 'education', 'health', 'kids'],
    icons: MANIFEST_ICONS.map((icon) => ({
      src: icon.fileName,
      sizes: `${icon.size}x${icon.size}`,
      type: 'image/png' as const,
      purpose: icon.purpose,
    })),
  };
}

/** One tag for the page head: a name and its attributes. */
export interface HeadTag {
  readonly tag: 'link' | 'meta';
  readonly attrs: Readonly<Record<string, string>>;
}

/**
 * The install tags every HTML page gets in its head, for a site served at
 * `base` (the Vite base path, with a trailing slash).
 */
export function installHeadTags(base: string): readonly HeadTag[] {
  const favicon = MANIFEST_ICONS[0] as (typeof MANIFEST_ICONS)[number];
  return [
    { tag: 'link', attrs: { rel: 'manifest', href: `${base}${MANIFEST_FILE}` } },
    { tag: 'meta', attrs: { name: 'theme-color', content: THEME_COLOR } },
    {
      tag: 'link',
      attrs: { rel: 'icon', type: 'image/png', sizes: `${favicon.size}x${favicon.size}`, href: `${base}${favicon.fileName}` },
    },
    {
      tag: 'link',
      attrs: {
        rel: 'apple-touch-icon',
        sizes: `${APPLE_TOUCH_ICON.size}x${APPLE_TOUCH_ICON.size}`,
        href: `${base}${APPLE_TOUCH_ICON.fileName}`,
      },
    },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: APP_NAME } },
  ];
}
