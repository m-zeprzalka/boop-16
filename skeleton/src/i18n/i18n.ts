/**
 * Minimal I18n for the console shell. Pure module: no DOM, no Phaser.
 * Strings use named placeholders such as `{count}`.
 * Wording rule: the purpose line says "supports exercises set by a therapist"
 * and nothing here makes a medical claim.
 */

export type Lang = 'en' | 'pl';

interface Entry {
  readonly en: string;
  readonly pl: string;
}

const STRINGS = {
  // Purpose line
  'console.purpose': {
    en: 'Supports exercises set by a therapist.',
    pl: 'Wspiera ćwiczenia ustalone przez terapeutę.',
  },

  // Buttons
  'button.eject': { en: 'Eject', pl: 'Wysuń' },
  'button.playAgain': { en: 'Play again', pl: 'Graj jeszcze raz' },
  'button.backToShelf': { en: 'Back to shelf', pl: 'Wróć na półkę' },
  'button.dismiss': { en: 'OK', pl: 'OK' },
  'button.hatch': { en: 'Therapist', pl: 'Terapeuta' },
  'button.closePanel': { en: 'Close', pl: 'Zamknij' },

  // Shelf
  'shelf.empty': {
    en: 'The shelf is empty. No cartridges found.',
    pl: 'Półka jest pusta. Nie znaleziono kartridży.',
  },
  'shelf.goalLabel': { en: 'Goal', pl: 'Cel' },

  // Insert and play
  'insert.title': { en: 'Loading {title}', pl: 'Wczytywanie: {title}' },
  'game.complete': {
    en: 'Well done! All {count} repetitions are done.',
    pl: 'Świetnie! Wszystkie powtórzenia ({count}) są gotowe.',
  },

  // Summary labels
  'summary.title': { en: 'Summary', pl: 'Podsumowanie' },
  'summary.repetitions': { en: 'Repetitions', pl: 'Powtórzenia' },
  'summary.activeTime': { en: 'Active time', pl: 'Czas aktywności' },
  'summary.sessionTime': { en: 'Session time', pl: 'Czas sesji' },
  'summary.wholeSeconds': { en: '{sec} s', pl: '{sec} s' },
  'summary.minutesSeconds': { en: '{min} min {sec} s', pl: '{min} min {sec} s' },
  'summary.longestHold': { en: 'Longest hold', pl: 'Najdłuższe przytrzymanie' },
  'summary.seconds': { en: '{value} s', pl: '{value} s' },

  // Hatch and therapist panel placeholder
  'panel.title': { en: 'Therapist panel', pl: 'Panel terapeuty' },
  'panel.placeholder': {
    en: 'The therapist settings will appear here.',
    pl: 'Ustawienia terapeuty pojawią się tutaj.',
  },

  // Summary messages and repetition counts (therapist-panel)
  'summary.tryAgain': {
    en: 'Nice to see you! Let us try again next time.',
    pl: 'Miło Cię widzieć! Spróbujmy znowu następnym razem.',
  },
  'summary.praise': {
    en: 'Great effort! Every repetition counts.',
    pl: 'Świetny wysiłek! Każde powtórzenie się liczy.',
  },
  'summary.celebrate': {
    en: 'Hooray! The whole exercise is finished!',
    pl: 'Hurra! Całe ćwiczenie jest skończone!',
  },
  'summary.repetitionsCount.one': { en: '{count} repetition', pl: '{count} powtórzenie' },
  'summary.repetitionsCount.few': { en: '{count} repetitions', pl: '{count} powtórzenia' },
  'summary.repetitionsCount.many': { en: '{count} repetitions', pl: '{count} powtórzeń' },

  // Panel structure
  'panel.purpose': {
    en: 'This console supports exercises set by a therapist. It is not a medical device.',
    pl: 'Ta konsola wspiera ćwiczenia ustalone przez terapeutę. To nie jest wyrób medyczny.',
  },
  'panel.group.signal': { en: 'Signal', pl: 'Sygnał' },
  'panel.group.filters': { en: 'Timing filters', pl: 'Filtry czasowe' },
  'panel.group.game': { en: 'Game and menu', pl: 'Gra i menu' },
  'panel.group.display': { en: 'Display and sound', pl: 'Ekran i dźwięk' },
  'panel.group.calibration': { en: 'Sound calibration', pl: 'Kalibracja dźwięku' },
  'panel.group.test': { en: 'Test area', pl: 'Pole testowe' },
  'panel.group.link': { en: 'Link for parent', pl: 'Link dla rodzica' },
  'panel.guide': { en: 'Guide for therapists and parents', pl: 'Instrukcja dla terapeuty i rodzica' },

  // Controls: labels
  'control.signalSource': { en: 'Signal source', pl: 'Źródło sygnału' },
  'control.signalSource.press': { en: 'Button press', pl: 'Naciśnięcie przycisku' },
  'control.signalSource.sound': { en: 'Sound', pl: 'Dźwięk' },
  'control.signalSource.motion': { en: 'Phone movement', pl: 'Ruch telefonu' },
  'control.signalSource.blow': { en: 'Blowing', pl: 'Dmuchanie' },
  'control.motionAngle': { en: 'Target angle', pl: 'Kąt docelowy' },
  'control.timingWindow': { en: 'Timing window', pl: 'Okno czasowe' },
  'control.gameSpeed': { en: 'Game speed', pl: 'Tempo gry' },
  'control.gameSpeed.desc': {
    en: 'How fast things move in a game (a rolling pumpkin, a flight). Lower is slower and easier.',
    pl: 'Jak szybko coś porusza się w grze (toczona dynia, lot). Niżej znaczy wolniej i łatwiej.',
  },
  'control.repetitionsAuto': {
    en: 'Automatic length (the alphabet in letter games)',
    pl: 'Długość automatyczna (alfabet w grach z literami)',
  },
  'control.song': { en: 'Music box song', pl: 'Melodia pozytywki' },
  'control.song.desc': {
    en: 'Auto plays a new song each game.',
    pl: 'Automatycznie: w każdej grze inna melodia.',
  },
  'song.auto': { en: 'Auto', pl: 'Automatycznie' },
  'song.twinkle': { en: 'Twinkle, Twinkle, Little Star', pl: 'Mrugaj, mrugaj, gwiazdko' },
  'song.brahms': { en: 'Brahms Lullaby', pl: 'Kołysanka Brahmsa' },
  'song.kotki': { en: 'Aaa, kotki dwa', pl: 'Aaa, kotki dwa' },
  'song.frere': { en: 'Frere Jacques', pl: 'Panie Janie' },
  'song.lamb': { en: 'Mary Had a Little Lamb', pl: 'Mary miała owieczkę' },
  'song.row': { en: 'Row, Row, Row Your Boat', pl: 'Wiosłuj, wiosłuj łódką' },
  'song.kotek': { en: 'Wlazl kotek na plotek', pl: 'Wlazł kotek na płotek' },
  'song.bridge': { en: 'London Bridge', pl: 'Most londyński' },
  'song.macdonald': { en: 'Old MacDonald', pl: 'Stary MacDonald' },
  'control.acceptanceDelay': { en: 'Acceptance delay', pl: 'Opóźnienie akceptacji' },
  'control.ignoreRepeat': { en: 'Ignore-repeat window', pl: 'Okno ignorowania powtórzeń' },
  'control.holdThreshold': { en: 'Hold threshold', pl: 'Próg przytrzymania' },
  'control.repetitionTarget': { en: 'Repetition target', pl: 'Cel powtórzeń' },
  'control.scanInterval': { en: 'Scanning speed', pl: 'Szybkość skanowania' },
  'control.language': { en: 'Language', pl: 'Język' },
  'control.language.en': { en: 'English', pl: 'English' },
  'control.language.pl': { en: 'Polski', pl: 'Polski' },
  'control.highContrast': { en: 'High contrast', pl: 'Wysoki kontrast' },
  'control.reducedMotion': { en: 'Reduced motion', pl: 'Ograniczony ruch' },
  'control.bigScreen': { en: 'Big screen while playing', pl: 'Duży ekran w czasie gry' },
  'control.theme': { en: 'Time of day', pl: 'Pora dnia' },
  'control.theme.night': { en: 'Night', pl: 'Noc' },
  'control.theme.day': { en: 'Day', pl: 'Dzień' },
  'a11y.theme.toDay': { en: 'Switch to day', pl: 'Przełącz na dzień' },
  'a11y.theme.toNight': { en: 'Switch to night', pl: 'Przełącz na noc' },
  'a11y.language.toPl': { en: 'Polski: switch to Polish', pl: 'Polski: przełącz na polski' },
  'a11y.language.toEn': { en: 'English: switch to English', pl: 'English: przełącz na angielski' },
  'a11y.options': { en: 'Options for the therapist', pl: 'Opcje dla terapeuty' },
  'control.volume': { en: 'Volume', pl: 'Głośność' },
  'control.sensitivity': { en: 'Sensitivity', pl: 'Czułość' },
  'control.stepReveal': { en: 'Show on each step', pl: 'Pokaż na każdym kroku' },
  'control.stepReveal.none': { en: 'Nothing', pl: 'Nic' },
  'control.stepReveal.numbers': { en: 'Numbers', pl: 'Liczby' },
  'control.stepReveal.letters': { en: 'Letters', pl: 'Litery' },

  // Controls: one-sentence descriptions
  'control.signalSource.desc': {
    en: 'Choose what the child does to give the signal.',
    pl: 'Wybierz, co robi dziecko, aby dać sygnał.',
  },
  'control.timingWindow.desc': {
    en: 'How wide the catch window is in timing games. Wider is easier.',
    pl: 'Jak szerokie jest okno złapania w grach na wyczucie czasu. Szersze jest łatwiejsze.',
  },
  'control.motionAngle.desc': {
    en: 'How far the phone must tilt from the start position to count.',
    pl: 'Jak bardzo telefon musi się przechylić od pozycji startowej, by zaliczyć ruch.',
  },
  'control.acceptanceDelay.desc': {
    en: 'The signal must last this long before it counts.',
    pl: 'Sygnał musi trwać tak długo, zanim zostanie zaliczony.',
  },
  'control.ignoreRepeat.desc': {
    en: 'New presses are ignored for this time after a press.',
    pl: 'Nowe naciśnięcia są ignorowane przez ten czas po naciśnięciu.',
  },
  'control.holdThreshold.desc': {
    en: 'How long a signal must last to count as a hold.',
    pl: 'Jak długo sygnał musi trwać, by zaliczyć przytrzymanie.',
  },
  'control.repetitionTarget.desc': {
    en: 'How many repetitions finish the game.',
    pl: 'Ile powtórzeń kończy grę.',
  },
  'control.scanInterval.desc': {
    en: 'How long the highlight stays on each cartridge.',
    pl: 'Jak długo podświetlenie zostaje na każdym kartridżu.',
  },
  'control.sensitivity.desc': {
    en: 'A higher value lets quieter sounds count.',
    pl: 'Wyższa wartość pozwala zaliczać cichsze dźwięki.',
  },
  'control.stepReveal.desc': {
    en: 'Shows a number or a letter on each step the child reaches.',
    pl: 'Pokazuje liczbę lub literę na każdym kroku, do którego dojdzie dziecko.',
  },

  // Units and value text
  'unit.ms': { en: '{value} ms', pl: '{value} ms' },
  'unit.seconds': { en: '{value} s', pl: '{value} s' },
  'unit.percent': { en: '{value}%', pl: '{value}%' },
  'unit.degrees': { en: '{value}°', pl: '{value}°' },
  'value.on': { en: 'On', pl: 'Włączone' },
  'value.off': { en: 'Off', pl: 'Wyłączone' },

  // Calibration wizard
  'calibration.status.notCalibrated': {
    en: 'Not calibrated. Default sensitivity is used.',
    pl: 'Brak kalibracji. Używana jest czułość domyślna.',
  },
  'calibration.status.calibrated': {
    en: 'Calibrated for this visit.',
    pl: 'Skalibrowano na tę wizytę.',
  },
  'calibration.askFirst': {
    en: 'Please do a quick calibration first.',
    pl: 'Najpierw wykonaj szybką kalibrację.',
  },
  'calibration.start': { en: 'Start calibration', pl: 'Rozpocznij kalibrację' },
  'calibration.retry': { en: 'Try again', pl: 'Spróbuj ponownie' },
  'calibration.phase.silence': {
    en: 'Stay quiet for a moment.',
    pl: 'Zachowaj chwilę ciszy.',
  },
  'calibration.phase.sound': {
    en: 'Now make the sound the child will make.',
    pl: 'Teraz wydaj dźwięk, który będzie wydawać dziecko.',
  },
  'calibration.phase.blow': {
    en: 'Now blow into the microphone, like blowing out a candle.',
    pl: 'Teraz dmuchnij w mikrofon, jak przy zdmuchiwaniu świeczki.',
  },
  'calibration.failure.blow': {
    en: 'The blowing was too close to the room noise. Blow closer to the microphone, then try again. The previous setting is kept.',
    pl: 'Dmuchanie było zbyt podobne do hałasu w pomieszczeniu. Dmuchnij bliżej mikrofonu i spróbuj ponownie. Poprzednie ustawienie zostało zachowane.',
  },
  'calibration.progress': { en: 'Calibration progress', pl: 'Postęp kalibracji' },
  'calibration.success': {
    en: 'Calibration done. The microphone is ready.',
    pl: 'Kalibracja zakończona. Mikrofon jest gotowy.',
  },
  'calibration.failure.separation': {
    en: 'The sound was too close to the room noise. Make a louder sound or move closer, then try again. The previous setting is kept.',
    pl: 'Dźwięk był zbyt podobny do hałasu w pomieszczeniu. Wydaj głośniejszy dźwięk lub podejdź bliżej i spróbuj ponownie. Poprzednie ustawienie zostało zachowane.',
  },
  'calibration.failure.samples': {
    en: 'The microphone did not give enough sound data. Check the microphone and try again. The previous setting is kept.',
    pl: 'Mikrofon nie dostarczył dość danych o dźwięku. Sprawdź mikrofon i spróbuj ponownie. Poprzednie ustawienie zostało zachowane.',
  },

  // Level meter
  'meter.label': { en: 'Sound level', pl: 'Poziom dźwięku' },

  // Motion source
  'motion.enable': { en: 'Enable motion', pl: 'Włącz czujnik ruchu' },
  'motion.setStart': { en: 'Set start position', pl: 'Ustaw pozycję startową' },
  'motion.meter': { en: 'Angle from start', pl: 'Kąt od startu' },
  'motion.meter.value': { en: '{angle}° of {target}°', pl: '{angle}° z {target}°' },
  'motion.status.waiting': {
    en: 'Tap Enable motion to use the phone as the signal.',
    pl: 'Dotknij: Włącz czujnik ruchu, aby sygnałem był ruch telefonu.',
  },
  'motion.status.ready': {
    en: 'Motion is on. Hold the phone in the rest position and tap Set start position.',
    pl: 'Czujnik ruchu działa. Trzymaj telefon w pozycji spoczynkowej i dotknij: Ustaw pozycję startową.',
  },
  'motion.status.denied': {
    en: 'Motion access was not allowed. The button press still works.',
    pl: 'Nie zezwolono na dostęp do ruchu. Naciśnięcie przycisku nadal działa.',
  },
  'motion.status.unsupported': {
    en: 'No motion sensor on this device. The button press still works.',
    pl: 'To urządzenie nie ma czujnika ruchu. Naciśnięcie przycisku nadal działa.',
  },
  'meter.gate': { en: 'Gate', pl: 'Próg' },
  'meter.offThreshold': { en: 'Off threshold', pl: 'Próg wyłączenia' },

  // Test area
  'test.pad': {
    en: 'Test pad. Press here to try the filters.',
    pl: 'Pole testowe. Naciśnij tutaj, aby wypróbować filtry.',
  },
  'test.count': { en: 'Accepted signals: {count}', pl: 'Zaliczone sygnały: {count}' },
  'test.raw': { en: 'Raw signal', pl: 'Sygnał surowy' },
  'test.raw.on': { en: 'on', pl: 'włączony' },
  'test.raw.off': { en: 'off', pl: 'wyłączony' },
  'test.log': { en: 'Latest events', pl: 'Ostatnie zdarzenia' },
  'test.entry.press': { en: 'Press at {time} s', pl: 'Naciśnięcie po {time} s' },
  'test.entry.hold': { en: 'Hold at {time} s', pl: 'Przytrzymanie po {time} s' },
  'test.empty': { en: 'No events yet.', pl: 'Brak zdarzeń.' },
  'test.reset': { en: 'Reset test', pl: 'Wyzeruj test' },

  // Copy link
  'link.copy': { en: 'Copy link for parent', pl: 'Kopiuj link dla rodzica' },
  'link.field': { en: 'Link with the current settings', pl: 'Link z bieżącymi ustawieniami' },
  'link.copied': {
    en: 'Link copied. You can send it to the parent.',
    pl: 'Link skopiowany. Możesz go wysłać rodzicowi.',
  },
  'link.copyManually': {
    en: 'The link could not be copied automatically. Please copy the selected text.',
    pl: 'Nie udało się skopiować linku automatycznie. Skopiuj zaznaczony tekst.',
  },

  // Sound error
  'sound.error': {
    en: 'The microphone is not available. Switched to button press.',
    pl: 'Mikrofon jest niedostępny. Przełączono na naciśnięcie przycisku.',
  },
  'sound.error.denied': {
    en: 'The microphone is blocked for this page. Allow it in the browser (the icon next to the address, or the browser in the phone settings), then choose the source again. Switched to button press.',
    pl: 'Mikrofon jest zablokowany dla tej strony. Zezwól na niego w przeglądarce (ikona obok adresu albo przeglądarka w ustawieniach telefonu) i wybierz źródło ponownie. Przełączono na naciśnięcie przycisku.',
  },
  'sound.error.browser': {
    en: 'This browser cannot use the microphone. If the link opened inside an app (Messenger, Facebook, Gmail), open it in Chrome or Safari. Switched to button press.',
    pl: 'Ta przeglądarka nie ma dostępu do mikrofonu. Jeśli link otworzył się w aplikacji (Messenger, Facebook, Gmail), otwórz go w Chrome lub Safari. Przełączono na naciśnięcie przycisku.',
  },
  'sound.error.busy': {
    en: 'The microphone is busy. Close other apps that use it (a call, a recorder), then try again. Switched to button press.',
    pl: 'Mikrofon jest zajęty. Zamknij inne aplikacje, które go używają (rozmowa, dyktafon), i spróbuj ponownie. Przełączono na naciśnięcie przycisku.',
  },
  'mic.help.title': { en: 'How to turn the microphone on', pl: 'Jak włączyć mikrofon' },
  'mic.retry': { en: 'Try the microphone again', pl: 'Spróbuj ponownie z mikrofonem' },
  'mic.help.inApp': {
    en: 'This page is open inside another app (for example Messenger or Facebook), which cannot use the microphone. Tap the menu (the three dots) and choose Open in browser, or copy the link into Chrome (Android) or Safari (iPhone).',
    pl: 'Ta strona jest otwarta w innej aplikacji (np. Messenger albo Facebook), która nie ma dostępu do mikrofonu. Stuknij menu (trzy kropki) i wybierz Otwórz w przeglądarce albo wklej link do Chrome (Android) lub Safari (iPhone).',
  },
  'mic.help.android.site': {
    en: 'In Chrome, tap the icon on the left of the address, then Permissions (or Site settings), then Microphone, and choose Allow.',
    pl: 'W Chrome stuknij ikonę po lewej stronie adresu, potem Uprawnienia (lub Ustawienia witryny), potem Mikrofon, i wybierz Zezwalaj.',
  },
  'mic.help.android.app': {
    en: 'Still off? On the phone open Settings, then Apps, then Chrome, then Permissions, then Microphone, and choose Allow while using the app.',
    pl: 'Nadal nie działa? W telefonie otwórz Ustawienia, potem Aplikacje, potem Chrome, potem Uprawnienia, potem Mikrofon, i wybierz Zezwalaj podczas używania aplikacji.',
  },
  'mic.help.ios.site': {
    en: 'In Safari, tap aA on the left of the address, then Website Settings, then Microphone, and choose Allow (or Ask).',
    pl: 'W Safari stuknij aA po lewej stronie adresu, potem Ustawienia witryny, potem Mikrofon, i wybierz Zezwalaj (lub Pytaj).',
  },
  'mic.help.ios.settings': {
    en: 'Still off? On the iPhone open Settings, then Safari (in Apps), then Microphone, and choose Ask or Allow. Then reload this page.',
    pl: 'Nadal nie działa? W iPhonie otwórz Ustawienia, potem Safari (w Aplikacjach), potem Mikrofon, i wybierz Pytaj lub Zezwalaj. Potem odśwież tę stronę.',
  },
  'mic.help.desktop': {
    en: 'Click the icon on the left of the address, set Microphone to Allow, then reload the page.',
    pl: 'Kliknij ikonę po lewej stronie adresu, ustaw Mikrofon na Zezwalaj i odśwież stronę.',
  },
  'mic.help.browser': {
    en: 'Open the page in Chrome, Safari, Edge or Firefox, at its https:// address.',
    pl: 'Otwórz stronę w Chrome, Safari, Edge lub Firefox, pod adresem zaczynającym się od https://.',
  },
  'mic.help.busy': {
    en: 'End the call or close the recorder or any other app that uses the microphone, then try again.',
    pl: 'Zakończ rozmowę albo zamknij dyktafon lub inną aplikację, która używa mikrofonu, i spróbuj ponownie.',
  },
  'mic.help.noDevice': {
    en: 'Connect a microphone or a headset with a microphone, then try again.',
    pl: 'Podłącz mikrofon lub słuchawki z mikrofonem i spróbuj ponownie.',
  },
  'mic.help.reload': {
    en: 'Reload the page and try again. If it still does not work, open the page in Chrome (Android) or Safari (iPhone).',
    pl: 'Odśwież stronę i spróbuj ponownie. Jeśli dalej nie działa, otwórz stronę w Chrome (Android) lub Safari (iPhone).',
  },
  'sound.error.noDevice': {
    en: 'No microphone was found. Switched to button press.',
    pl: 'Nie znaleziono mikrofonu. Przełączono na naciśnięcie przycisku.',
  },

  // Accessible labels
  'a11y.eject': { en: 'Eject the cartridge', pl: 'Wysuń kartridż' },
  'a11y.bigScreenOn': { en: 'Big screen: show only the TV while playing', pl: 'Duży ekran: w czasie gry tylko telewizor' },
  'a11y.bigScreenOff': { en: 'Back to the whole console', pl: 'Wróć do całej konsoli' },
  'a11y.hatch': {
    en: 'Open the therapist panel',
    pl: 'Otwórz panel terapeuty',
  },
  'a11y.closePanel': {
    en: 'Close the therapist panel',
    pl: 'Zamknij panel terapeuty',
  },
  'a11y.playAgain': { en: 'Play the game again', pl: 'Zagraj w grę jeszcze raz' },
  'a11y.backToShelf': { en: 'Back to the shelf', pl: 'Wróć na półkę' },
  'a11y.dismiss': { en: 'Close the summary', pl: 'Zamknij podsumowanie' },
  'a11y.cartridge': {
    en: 'Cartridge: {title}. Goal: {goal}',
    pl: 'Kartridż: {title}. Cel: {goal}',
  },
  'a11y.tvScreen': { en: 'TV screen', pl: 'Ekran telewizora' },
  'a11y.shelf': { en: 'Cartridge shelf', pl: 'Półka z kartridżami' },
} as const satisfies Record<string, Entry>;

const TABLE: Readonly<Record<string, Entry>> = STRINGS;

export const STRING_KEYS: readonly string[] = Object.keys(STRINGS);

export type PluralFormPl = 'one' | 'few' | 'many';

/** Polish plural form of a count: 1 is one; 2-4 (except 12-14) is few; the rest is many. */
export function pluralKeyPl(n: number): PluralFormPl {
  const a = Math.abs(Math.trunc(n));
  if (a === 1) return 'one';
  const last = a % 10;
  const last2 = a % 100;
  if (last >= 2 && last <= 4 && !(last2 >= 12 && last2 <= 14)) return 'few';
  return 'many';
}

/** Key of the repetition-count string for `n` in `lang` (EN: one or many). */
export function repetitionsCountKey(n: number, lang: Lang): string {
  if (lang === 'pl') return `summary.repetitionsCount.${pluralKeyPl(n)}`;
  return Math.abs(Math.trunc(n)) === 1
    ? 'summary.repetitionsCount.one'
    : 'summary.repetitionsCount.many';
}

/**
 * Returns the string for `key` in `lang`, replacing `{name}` placeholders from
 * `values`. A placeholder with no value is left as written. An unknown key
 * returns the key itself and writes one console warning.
 */
export function t(
  key: string,
  lang: Lang,
  values?: Record<string, string | number>,
): string {
  const entry = Object.prototype.hasOwnProperty.call(TABLE, key)
    ? TABLE[key]
    : undefined;
  if (entry === undefined) {
    console.warn(`i18n: unknown string key "${key}"`);
    return key;
  }
  const text = entry[lang];
  if (values === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name)
      ? String(values[name])
      : match,
  );
}
