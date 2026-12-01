// Pure structural validation of a parsed cartridge.json (Requirement 2.7).
// No DOM, no Phaser.

import type { HowTo, LabelColors, LocalizedText, Manifest, SignalSourceKind } from '../cartridge';

export type ManifestValidationError = string;

export type ManifestValidationResult =
  | { readonly ok: true; readonly manifest: Manifest }
  | { readonly ok: false; readonly errors: ManifestValidationError[] };

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SIGNAL_KINDS: readonly SignalSourceKind[] = ['press', 'sound', 'motion'];
/** The longest how-to sentence: it must fit the instruction plaque under or beside the TV. */
export const HOW_TO_MAX_LENGTH = 80;
/** The place on the games list a manifest may ask for: a whole number in this range (1 comes first). */
export const ORDER_MIN = 1;
export const ORDER_MAX = 999;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function checkLocalized(data: unknown, field: string, errors: string[]): LocalizedText | null {
  if (!isRecord(data)) {
    errors.push(`${field}: must be an object with "en" and "pl" strings`);
    return null;
  }
  let ok = true;
  for (const lang of ['en', 'pl'] as const) {
    if (!isNonEmptyString(data[lang])) {
      errors.push(`${field}.${lang}: must be a non-empty string`);
      ok = false;
    }
  }
  return ok ? { en: data.en as string, pl: data.pl as string } : null;
}

export function validateManifest(data: unknown): ManifestValidationResult {
  if (!isRecord(data)) {
    return { ok: false, errors: ['manifest: must be a JSON object'] };
  }
  const errors: string[] = [];

  let id: string | null = null;
  if (typeof data.id !== 'string' || !KEBAB_CASE.test(data.id)) {
    errors.push('id: must be a non-empty kebab-case string');
  } else {
    id = data.id;
  }

  const title = checkLocalized(data.title, 'title', errors);
  const therapyGoal = checkLocalized(data.therapyGoal, 'therapyGoal', errors);

  let bestSignals: SignalSourceKind[] | null = null;
  if (!Array.isArray(data.bestSignals) || data.bestSignals.length === 0) {
    errors.push('bestSignals: must be a non-empty list of "press", "sound", "motion"');
  } else {
    const bad = data.bestSignals.filter((s) => !SIGNAL_KINDS.includes(s as SignalSourceKind));
    if (bad.length > 0) {
      errors.push('bestSignals: every entry must be one of "press", "sound", "motion"');
    } else {
      bestSignals = data.bestSignals as SignalSourceKind[];
    }
  }

  let labelColors: LabelColors | null = null;
  if (!isRecord(data.labelColors)) {
    errors.push('labelColors: must be an object with "background", "accent" and "text"');
  } else {
    let ok = true;
    for (const key of ['background', 'accent', 'text'] as const) {
      const value = data.labelColors[key];
      if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
        errors.push(`labelColors.${key}: must be a #rrggbb string`);
        ok = false;
      }
    }
    if (ok) {
      labelColors = {
        background: data.labelColors.background as string,
        accent: data.labelColors.accent as string,
        text: data.labelColors.text as string,
      };
    }
  }

  let labelArt: string | undefined;
  if (data.labelArt !== undefined) {
    if (!isNonEmptyString(data.labelArt)) {
      errors.push('labelArt: when present, must be a non-empty string naming a label art key');
    } else {
      labelArt = data.labelArt;
    }
  }

  let defaultRepetitions: number | 'alphabet' | undefined;
  if (data.defaultRepetitions !== undefined) {
    const value = data.defaultRepetitions;
    if (value === 'alphabet' || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100)) {
      defaultRepetitions = value;
    } else {
      errors.push('defaultRepetitions: when present, must be "alphabet" or a whole number from 1 to 100');
    }
  }

  let howTo: HowTo | undefined;
  if (data.howTo !== undefined) {
    if (!isRecord(data.howTo)) {
      errors.push('howTo: when present, must be an object with "press" and "voice" sentences');
    } else {
      const press = checkLocalized(data.howTo.press, 'howTo.press', errors);
      const voice = checkLocalized(data.howTo.voice, 'howTo.voice', errors);
      for (const [field, text] of [['howTo.press', press], ['howTo.voice', voice]] as const) {
        if (text === null) continue;
        for (const lang of ['en', 'pl'] as const) {
          if (text[lang].length > HOW_TO_MAX_LENGTH) {
            errors.push(`${field}.${lang}: must be at most ${HOW_TO_MAX_LENGTH} characters`);
          }
        }
      }
      if (press !== null && voice !== null) howTo = { press, voice };
    }
  }

  let order: number | undefined;
  if (data.order !== undefined) {
    const value = data.order;
    if (typeof value === 'number' && Number.isInteger(value) && value >= ORDER_MIN && value <= ORDER_MAX) {
      order = value;
    } else {
      errors.push(`order: when present, must be a whole number from ${ORDER_MIN} to ${ORDER_MAX}`);
    }
  }

  if (errors.length > 0 || id === null || title === null || therapyGoal === null ||
      bestSignals === null || labelColors === null) {
    return { ok: false, errors };
  }

  const manifest: Manifest = {
    id,
    title,
    therapyGoal,
    bestSignals,
    labelColors,
    ...(labelArt === undefined ? {} : { labelArt }),
    ...(defaultRepetitions === undefined ? {} : { defaultRepetitions }),
    ...(howTo === undefined ? {} : { howTo }),
    ...(order === undefined ? {} : { order }),
  };
  return { ok: true, manifest };
}
