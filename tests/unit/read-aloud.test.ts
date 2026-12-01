// Reading the instructions aloud (console-shell Requirement 44): the voice choice, the text, the reader.
import { describe, expect, it } from 'vitest';
import {
  READ_ALOUD_LABEL,
  SPEECH_IDLE_END_MS,
  SPEECH_MUTE_TICK_MS,
  chooseVoice,
  createReadAloud,
  readAloudState,
  readAloudText,
  speechVolume,
  voiceSpeaks,
  type SpeechSynthesisLike,
  type UtteranceLike,
  type VoiceLike,
} from '../../skeleton/src/console/read-aloud';
import { t } from '../../skeleton/src/i18n/i18n';

const voice = (name: string, lang: string, extra: Partial<VoiceLike> = {}): VoiceLike => ({
  name,
  lang,
  localService: true,
  default: false,
  ...extra,
});

describe('voiceSpeaks', () => {
  it('matches the language and its regions in any spelling, never a longer code', () => {
    expect(voiceSpeaks({ lang: 'pl-PL' }, 'pl')).toBe(true);
    expect(voiceSpeaks({ lang: 'pl' }, 'pl')).toBe(true);
    expect(voiceSpeaks({ lang: 'PL_pl' }, 'pl')).toBe(true);
    expect(voiceSpeaks({ lang: 'en-US' }, 'en')).toBe(true);
    expect(voiceSpeaks({ lang: 'en_GB' }, 'en')).toBe(true);
    expect(voiceSpeaks({ lang: 'eng' }, 'en')).toBe(false);
    expect(voiceSpeaks({ lang: 'de-DE' }, 'en')).toBe(false);
    expect(voiceSpeaks({ lang: 'en-US' }, 'pl')).toBe(false);
    expect(voiceSpeaks({ lang: '' }, 'pl')).toBe(false);
  });
});

describe('chooseVoice', () => {
  const voices: VoiceLike[] = [
    voice('Deutsch', 'de-DE', { default: true }),
    voice('US English', 'en-US'),
    voice('British English', 'en-GB'),
    voice('Online Polish', 'pl-PL', { localService: false }),
    voice('Polish', 'pl-PL'),
    voice('Australian English', 'en-AU'),
  ];

  it('picks a voice of the language that runs on the device', () => {
    expect(chooseVoice(voices, 'pl')?.name).toBe('Polish');
  });

  it('prefers the browser default, then en-GB, then en-US, then any other region', () => {
    expect(chooseVoice(voices, 'en')?.name).toBe('British English');
    expect(chooseVoice([...voices, voice('Default Aussie', 'en-AU', { default: true })], 'en')?.name).toBe('Default Aussie');
    expect(chooseVoice([voice('A', 'en-AU'), voice('B', 'en-US')], 'en')?.name).toBe('B');
    expect(chooseVoice([voice('A', 'en-AU'), voice('B', 'en-IN')], 'en')?.name).toBe('A');
  });

  it('never picks a network voice (the sentence would leave the device), and gives null without a voice', () => {
    expect(chooseVoice([voice('Online Polish', 'pl-PL', { localService: false })], 'pl')).toBeNull();
    expect(chooseVoice([voice('US English', 'en-US')], 'pl')).toBeNull();
    expect(chooseVoice([], 'en')).toBeNull();
    expect(chooseVoice(undefined, 'en')).toBeNull();
    expect(chooseVoice(null, 'pl')).toBeNull();
  });
});

describe('readAloudText', () => {
  it('reads the sentence alone when the game shows nothing to say', () => {
    expect(readAloudText('Tap to make the ghost hop!', '', 'en')).toBe('Tap to make the ghost hop!');
    expect(readAloudText('  Stuknij, a duszek skoczy!  ', '  ', 'pl')).toBe('Stuknij, a duszek skoczy!');
  });

  it('adds the letter or word to say after the sentence, in the console language', () => {
    expect(readAloudText('Say the letter on the card to wind the music box!', 'A', 'en')).toBe(
      `Say the letter on the card to wind the music box! ${t('read.say', 'en', { what: 'A' })}`,
    );
    expect(readAloudText('Powiedz literę z karty, a pozytywka zagra!', 'Ą', 'pl')).toBe(
      'Powiedz literę z karty, a pozytywka zagra! Powiedz: Ą!',
    );
    expect(readAloudText('', 'apple', 'en')).toBe('Say: apple!');
  });
});

describe('speechVolume and readAloudState', () => {
  it('is full at the default volume and above, softer below, silent at 0', () => {
    expect(speechVolume(50)).toBe(1);
    expect(speechVolume(100)).toBe(1);
    expect(speechVolume(25)).toBe(0.5);
    expect(speechVolume(0)).toBe(0);
    expect(speechVolume(Number.NaN)).toBe(0);
  });

  it('shows why the key cannot read: no voice first, then the sound off', () => {
    expect(readAloudState(false, false, 50)).toBe('noVoice');
    expect(readAloudState(false, false, 0)).toBe('noVoice');
    expect(readAloudState(true, false, 0)).toBe('soundOff');
    expect(readAloudState(true, false, 50)).toBe('ready');
    expect(readAloudState(true, true, 50)).toBe('speaking');
  });

  it('has a label in both languages for every state', () => {
    for (const key of Object.values(READ_ALOUD_LABEL)) {
      expect(t(key, 'en')).not.toBe(key);
      expect(t(key, 'pl')).not.toBe(key);
    }
  });
});

/** A fake speech synthesizer: records what it was asked to say; the test fires the events. */
function fakeSynth(voices: VoiceLike[]) {
  const spoken: UtteranceLike[] = [];
  const listeners: Array<() => void> = [];
  let cancelled = 0;
  const synth: SpeechSynthesisLike & { speaking: boolean } = {
    speaking: false,
    pending: false,
    speak(u) {
      spoken.push(u);
      synth.speaking = true;
    },
    cancel() {
      cancelled += 1;
      synth.speaking = false;
    },
    getVoices: () => voices,
    addEventListener: (_type, l) => listeners.push(l),
    removeEventListener: (_type, l) => {
      const i = listeners.indexOf(l);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  return { synth, spoken, listeners, cancels: () => cancelled };
}

function harness(voices: VoiceLike[]) {
  const fake = fakeSynth(voices);
  let clock = 0;
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const changes: boolean[] = [];
  let ticks = 0;
  let voicesChanged = 0;
  const reader = createReadAloud({
    synth: fake.synth,
    createUtterance: (text) => ({ text, lang: '', voice: null, volume: 1, rate: 1, onstart: null, onend: null, onerror: null }),
    now: () => clock,
    setInterval: (fn) => {
      const id = nextTimer++;
      timers.set(id, fn);
      return id;
    },
    clearInterval: (id) => timers.delete(id as number),
    onSpeakingChange: (on) => changes.push(on),
    onSpeakingTick: () => {
      ticks += 1;
    },
    onVoicesChange: () => {
      voicesChanged += 1;
    },
  });
  const advance = (ms: number) => {
    for (let t0 = 0; t0 < ms; t0 += SPEECH_MUTE_TICK_MS) {
      clock += SPEECH_MUTE_TICK_MS;
      for (const fn of [...timers.values()]) fn();
    }
  };
  return { ...fake, reader, changes, timers, advance, ticks: () => ticks, voicesChanged: () => voicesChanged };
}

describe('createReadAloud', () => {
  it('reads with the chosen voice, a little slower, at the speech volume, and reports start and end', () => {
    const h = harness([voice('US English', 'en-US'), voice('Polish', 'pl-PL')]);
    expect(h.reader.hasVoice('pl')).toBe(true);
    expect(h.reader.speak('Stuknij, a duszek skoczy!', 'pl', 25)).toBe(true);
    const u = h.spoken[0]!;
    expect(u.text).toBe('Stuknij, a duszek skoczy!');
    expect(u.voice?.name).toBe('Polish');
    expect(u.lang).toBe('pl-PL');
    expect(u.volume).toBe(0.5);
    expect(u.rate).toBeLessThan(1);
    expect(h.reader.speaking).toBe(true);
    expect(h.changes).toEqual([true]);
    // While it speaks the console is told on every tick (it keeps the voice signal off).
    h.advance(3 * SPEECH_MUTE_TICK_MS);
    expect(h.ticks()).toBe(3);
    u.onend?.({});
    expect(h.reader.speaking).toBe(false);
    expect(h.changes).toEqual([true, false]);
    expect(h.timers.size).toBe(0);
  });

  it('never reads by itself, without a voice, with the sound off or an empty text', () => {
    const h = harness([voice('US English', 'en-US')]);
    expect(h.spoken).toHaveLength(0);
    expect(h.reader.speak('Tap to play!', 'pl', 50)).toBe(false);
    expect(h.reader.speak('Tap to play!', 'en', 0)).toBe(false);
    expect(h.reader.speak('   ', 'en', 50)).toBe(false);
    expect(h.spoken).toHaveLength(0);
    expect(h.changes).toEqual([]);
  });

  it('stops at once, and a late end event of a stopped utterance changes nothing', () => {
    const h = harness([voice('US English', 'en-US')]);
    h.reader.speak('Tap to play!', 'en', 50);
    const first = h.spoken[0]!;
    h.reader.stop();
    expect(h.cancels()).toBeGreaterThan(0);
    expect(h.reader.speaking).toBe(false);
    expect(h.changes).toEqual([true, false]);
    h.reader.speak('Tap to play!', 'en', 50);
    first.onend?.({});
    expect(h.reader.speaking).toBe(true);
    expect(h.changes).toEqual([true, false, true]);
    h.spoken[1]!.onerror?.({});
    expect(h.changes).toEqual([true, false, true, false]);
  });

  it('takes a synthesizer that went idle without an end event as finished', () => {
    const h = harness([voice('US English', 'en-US')]);
    h.reader.speak('Tap to play!', 'en', 50);
    h.synth.speaking = false;
    h.advance(SPEECH_IDLE_END_MS - SPEECH_MUTE_TICK_MS);
    expect(h.reader.speaking).toBe(true);
    h.advance(2 * SPEECH_MUTE_TICK_MS);
    expect(h.reader.speaking).toBe(false);
    expect(h.changes).toEqual([true, false]);
  });

  it('reports voices that load late, and does nothing without speech synthesis', () => {
    const h = harness([]);
    expect(h.reader.hasVoice('en')).toBe(false);
    for (const l of h.listeners) l();
    expect(h.voicesChanged()).toBe(1);
    h.reader.destroy();
    expect(h.listeners).toHaveLength(0);
    const none = createReadAloud({ synth: undefined, createUtterance: () => { throw new Error('never'); } });
    expect(none.hasVoice('en')).toBe(false);
    expect(none.speak('Tap to play!', 'en', 50)).toBe(false);
    none.stop();
    none.destroy();
  });
});
