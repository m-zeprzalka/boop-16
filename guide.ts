import { registerServiceWorker } from './skeleton/src/index';
import { installFontFaces } from './skeleton/src/console/font-face';

// The guide works offline too: the same service worker as every other page.
registerServiceWorker();

// The guide is set in the console's own pixel font, Olinek Pixel (the TrueType files the build makes from font.ts).
installFontFaces(document, import.meta.env.BASE_URL);
