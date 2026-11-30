import { describe, it, expect } from 'vitest';
import {
  SETTINGS_STORAGE_KEY,
  readStoredSettingsText,
  writeStoredSettingsText,
} from '../../skeleton/src/settings/settings-store';
import type { StorageLike } from '../../skeleton/src/settings/settings-store';
import {
  TUTORIALS_STORAGE_KEY,
  readSeenTutorialsText,
  writeSeenTutorialsText,
} from '../../skeleton/src/settings/settings-store';
import {
  DEFAULT_CONSOLE_SETTINGS,
  decodeConsoleSettings,
  encodeConsoleSettings,
} from '../../skeleton/src/settings/console-settings';

function memoryStorage(): StorageLike & { data: Map<string, string>; keys: string[] } {
  const data = new Map<string, string>();
  const keys: string[] = [];
  return {
    data,
    keys,
    getItem(key) {
      keys.push(key);
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      keys.push(key);
      data.set(key, value);
    },
  };
}

describe('Settings_Store', () => {
  it('uses the documented key', () => {
    expect(SETTINGS_STORAGE_KEY).toBe('skeleton-key.settings');
  });

  it('reads and writes only under SETTINGS_STORAGE_KEY', () => {
    const s = memoryStorage();
    writeStoredSettingsText(s, 'v=1&lang=en');
    expect(readStoredSettingsText(s)).toBe('v=1&lang=en');
    expect(s.keys.every((k) => k === SETTINGS_STORAGE_KEY)).toBe(true);
    expect([...s.data.keys()]).toEqual([SETTINGS_STORAGE_KEY]);
  });

  it('returns null when nothing is stored', () => {
    expect(readStoredSettingsText(memoryStorage())).toBeNull();
  });

  it('returns null when getItem throws', () => {
    const s: StorageLike = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {},
    };
    expect(readStoredSettingsText(s)).toBeNull();
  });

  it('does not throw when setItem throws', () => {
    const s: StorageLike = {
      getItem: () => null,
      setItem() {
        throw new Error('quota');
      },
    };
    expect(() => writeStoredSettingsText(s, 'v=1')).not.toThrow();
  });

  it('treats undefined storage as no text and a no-op write', () => {
    expect(readStoredSettingsText(undefined)).toBeNull();
    expect(() => writeStoredSettingsText(undefined, 'v=1')).not.toThrow();
  });

  it('returns null when the stored value is not a string', () => {
    const s = { getItem: () => 42, setItem() {} } as unknown as StorageLike;
    expect(readStoredSettingsText(s)).toBeNull();
  });

  it('keeps stepReveal only inside the stored settings query string', () => {
    const s = memoryStorage();
    const query = encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'numbers' });
    writeStoredSettingsText(s, query);
    expect([...s.data.entries()]).toEqual([[SETTINGS_STORAGE_KEY, query]]);
    expect(query).toContain('reveal=numbers');
    const ctx = { browserLanguageStartsWithPl: false, prefersReducedMotion: false };
    expect(decodeConsoleSettings(readStoredSettingsText(s) ?? '', ctx).stepReveal).toBe('numbers');
  });

  it('remembers the games whose tutorial was shown under its own key, and survives broken storage', () => {
    const s = memoryStorage();
    expect(readSeenTutorialsText(s)).toBeNull();
    writeSeenTutorialsText(s, 'ghost-hop,music-box');
    expect(readSeenTutorialsText(s)).toBe('ghost-hop,music-box');
    expect(s.data.get(TUTORIALS_STORAGE_KEY)).toBe('ghost-hop,music-box');
    expect(s.data.has(SETTINGS_STORAGE_KEY)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as StorageLike;
    expect(readSeenTutorialsText(broken)).toBeNull();
    expect(() => writeSeenTutorialsText(broken, 'x')).not.toThrow();
    expect(readSeenTutorialsText(undefined)).toBeNull();
  });
});
