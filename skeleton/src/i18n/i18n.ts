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
  'button.end': { en: 'End', pl: 'Zakończ' },
  'button.playAgain': { en: 'Play again', pl: 'Zagraj jeszcze raz' },
  'button.backToGames': { en: 'Back to the games', pl: 'Wróć do gier' },
  'button.closePanel': { en: 'Close', pl: 'Zamknij' },

  // Home: the games menu on the TV and the shelf
  'home.title': { en: 'Choose a game', pl: 'Wybierz grę' },
  'home.hint': {
    en: 'Choose a game on the TV or on the shelf.',
    pl: 'Wybierz grę na ekranie lub na półce.',
  },
  'shelf.empty': { en: 'No games found.', pl: 'Nie znaleziono gier.' },

  // Insert
  'insert.title': { en: 'Loading {title}', pl: 'Wczytywanie: {title}' },

  // How do you want to play?
  'choose.title': { en: 'How do you want to play?', pl: 'Jak chcesz grać?' },
  'choose.press': { en: 'Tap', pl: 'Klikanie' },
  'choose.press.hint': { en: 'Tap the screen or press a key', pl: 'Stukaj w ekran lub naciśnij klawisz' },
  'choose.sound': { en: 'Voice', pl: 'Głos' },
  'choose.sound.hint': { en: 'Make a sound', pl: 'Wydaj dźwięk' },
  'choose.motion': { en: 'Move', pl: 'Ruch' },
  'choose.motion.hint': { en: 'Tilt the phone', pl: 'Przechyl telefon' },

  // The tutorial banner, when a game has no sentence of its own
  'tutorial.press': { en: 'Tap to play!', pl: 'Stuknij, aby grać!' },
  'tutorial.voice': { en: 'Make a sound to play!', pl: 'Wydaj dźwięk, aby grać!' },
  'tutorial.motion': { en: 'Tilt the phone, then bring it back!', pl: 'Przechyl telefon i wróć do startu!' },

  // Summary labels
  'summary.title': { en: 'Well played!', pl: 'Dobra zabawa!' },
  'summary.repetitions': { en: 'Repetitions', pl: 'Powtórzenia' },
  'summary.activeTime': { en: 'Active time', pl: 'Czas aktywności' },
  'summary.sessionTime': { en: 'Session time', pl: 'Czas gry' },
  'summary.wholeSeconds': { en: '{sec} s', pl: '{sec} s' },
  'summary.minutesSeconds': { en: '{min} min {sec} s', pl: '{min} min {sec} s' },
  'summary.longestHold': { en: 'Longest hold', pl: 'Najdłuższe przytrzymanie' },
  'summary.seconds': { en: '{value} s', pl: '{value} s' },

  // Summary messages and repetition counts
  'summary.tryAgain': {
    en: 'Nice to see you! Let us try again next time.',
    pl: 'Miło Cię widzieć! Spróbujmy znowu następnym razem.',
  },
  'summary.praise': {
    en: 'Great effort! Every repetition counts.',
    pl: 'Świetnie! Każde powtórzenie się liczy.',
  },
  'summary.celebrate': {
    en: 'Hooray! You did the whole game!',
    pl: 'Hurra! Cała gra skończona!',
  },
  'summary.repetitionsCount.one': { en: '{count} repetition', pl: '{count} powtórzenie' },
  'summary.repetitionsCount.few': { en: '{count} repetitions', pl: '{count} powtórzenia' },
  'summary.repetitionsCount.many': { en: '{count} repetitions', pl: '{count} powtórzeń' },

  // Settings panel
  'panel.title': { en: 'Settings', pl: 'Ustawienia' },
  'panel.purpose': {
    en: 'This console supports exercises set by a therapist. It is not a medical device.',
    pl: 'Ta konsola wspiera ćwiczenia ustalone przez terapeutę. To nie jest wyrób medyczny.',
  },
  'panel.reset': { en: 'Reset to default settings', pl: 'Przywróć ustawienia domyślne' },
  'panel.reset.confirm': {
    en: 'Set every setting back to its default?',
    pl: 'Przywrócić wszystkie ustawienia domyślne?',
  },
  'panel.reset.yes': { en: 'Yes, reset', pl: 'Tak, przywróć' },
  'panel.reset.no': { en: 'Cancel', pl: 'Anuluj' },
  // Shown for a few seconds after any change in the panel; puts the previous value back.
  'panel.undo': { en: 'Undo', pl: 'Cofnij' },
  'panel.advanced': { en: 'Advanced settings (for therapists)', pl: 'Ustawienia zaawansowane (dla terapeuty)' },
  'panel.advanced.desc': {
    en: 'Fine-tuning of the signal and the games. You do not need it to play.',
    pl: 'Dokładne ustawienia sygnału i gier. Do zabawy nie są potrzebne.',
  },
  'panel.group.voice': { en: 'Voice and microphone', pl: 'Głos i mikrofon' },
  'panel.group.filters': { en: 'Signal timing', pl: 'Czas sygnału' },
  'panel.group.test': { en: 'Try the signal', pl: 'Wypróbuj sygnał' },
  'panel.group.game': { en: 'Games', pl: 'Gry' },
  'panel.group.scanning': { en: 'Scanning', pl: 'Skanowanie' },
  'panel.group.motion': { en: 'Phone movement', pl: 'Ruch telefonu' },
  'panel.group.display': { en: 'Screen', pl: 'Ekran' },
  'panel.group.link': { en: 'Link for the parent', pl: 'Link dla rodzica' },
  'panel.guide': { en: 'Guide for therapists and parents', pl: 'Instrukcja dla terapeuty i rodzica' },
  'panel.group.album': { en: 'Sticker album', pl: 'Album z naklejkami' },
  'panel.album.count': {
    en: 'Stickers collected on this device: {count} of {total}.',
    pl: 'Naklejki zebrane na tym urządzeniu: {count} z {total}.',
  },
  'panel.album.desc': {
    en: 'Each finished game gives a new sticker. The album is kept on this device only.',
    pl: 'Każda ukończona gra daje nową naklejkę. Album jest tylko na tym urządzeniu.',
  },
  'panel.album.clear': { en: 'Clear the sticker album', pl: 'Wyczyść album z naklejkami' },
  'panel.album.clear.confirm': {
    en: 'Take every sticker out of the album on this device?',
    pl: 'Usunąć wszystkie naklejki z albumu na tym urządzeniu?',
  },
  'panel.album.clear.yes': { en: 'Yes, clear', pl: 'Tak, wyczyść' },
  'panel.album.clear.no': { en: 'Cancel', pl: 'Anuluj' },
  'panel.album.cleared': { en: 'The sticker album is empty now.', pl: 'Album z naklejkami jest teraz pusty.' },

  // The sticker album on the TV and the new sticker on the completion
  'album.title': { en: 'Sticker album', pl: 'Album z naklejkami' },
  'album.empty': { en: 'Finish a game to get a sticker!', pl: 'Ukończ grę, a dostaniesz naklejkę!' },
  'album.page': { en: '{page} / {pages}', pl: '{page} / {pages}' },
  'album.close': { en: 'Close', pl: 'Zamknij' },
  'album.new': { en: 'New sticker!', pl: 'Nowa naklejka!' },
  'a11y.album.open': {
    en: 'Sticker album: {count} of {total} stickers',
    pl: 'Album z naklejkami: {count} z {total} naklejek',
  },
  'a11y.album.close': { en: 'Close the sticker album', pl: 'Zamknij album z naklejkami' },
  'a11y.album.next': { en: 'Next page of the album', pl: 'Następna strona albumu' },
  'a11y.album.previous': { en: 'Previous page of the album', pl: 'Poprzednia strona albumu' },
  'a11y.album.new': { en: 'New sticker: {name}', pl: 'Nowa naklejka: {name}' },

  // The animals of the stickers and of the plates
  'animal.cat': { en: 'Cat', pl: 'Kot' },
  'animal.dog': { en: 'Dog', pl: 'Pies' },
  'animal.owl': { en: 'Owl', pl: 'Sowa' },
  'animal.bat': { en: 'Bat', pl: 'Nietoperz' },
  'animal.fox': { en: 'Fox', pl: 'Lis' },
  'animal.hedgehog': { en: 'Hedgehog', pl: 'Jeż' },
  'animal.frog': { en: 'Frog', pl: 'Żaba' },
  'animal.rabbit': { en: 'Rabbit', pl: 'Królik' },
  'animal.bear': { en: 'Bear', pl: 'Miś' },
  'animal.squirrel': { en: 'Squirrel', pl: 'Wiewiórka' },
  'animal.mouse': { en: 'Mouse', pl: 'Mysz' },
  'animal.duck': { en: 'Duck', pl: 'Kaczka' },
  'animal.fish': { en: 'Fish', pl: 'Rybka' },
  'animal.turtle': { en: 'Turtle', pl: 'Żółw' },
  'animal.snail': { en: 'Snail', pl: 'Ślimak' },
  'animal.ladybug': { en: 'Ladybug', pl: 'Biedronka' },
  'animal.butterfly': { en: 'Butterfly', pl: 'Motyl' },
  'animal.bee': { en: 'Bee', pl: 'Pszczoła' },
  'animal.pig': { en: 'Pig', pl: 'Świnka' },
  'animal.cow': { en: 'Cow', pl: 'Krowa' },
  'animal.sheep': { en: 'Sheep', pl: 'Owca' },
  'animal.chick': { en: 'Chick', pl: 'Kurczak' },
  'animal.horse': { en: 'Horse', pl: 'Koń' },
  'animal.deer': { en: 'Deer', pl: 'Jelonek' },

  // Controls: labels
  'control.motionControl': { en: 'Phone movement as a way to play', pl: 'Ruch telefonu jako sposób gry' },
  'control.motionControl.desc': {
    en: 'Adds a Move button on phones and tablets: the child tilts the phone.',
    pl: 'Na telefonie i tablecie dodaje przycisk Ruch: dziecko przechyla telefon.',
  },
  'control.motionAngle': { en: 'Tilt angle', pl: 'Kąt przechylenia' },
  'control.timingWindow': { en: 'Catch window', pl: 'Okno złapania' },
  'control.gameSpeed': { en: 'Game speed', pl: 'Tempo gry' },
  'control.gameSpeed.desc': {
    en: 'How fast things move in a game. Lower is slower and easier.',
    pl: 'Jak szybko rzeczy poruszają się w grze. Niżej znaczy wolniej i łatwiej.',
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
  'song.kotek': { en: 'Wlazł kotek na płotek', pl: 'Wlazł kotek na płotek' },
  'song.bridge': { en: 'London Bridge', pl: 'Most londyński' },
  'song.macdonald': { en: 'Old MacDonald', pl: 'Stary MacDonald' },
  'control.acceptanceDelay': { en: 'Wait before it counts', pl: 'Czekaj, zanim się liczy' },
  'control.ignoreRepeat': { en: 'Pause after a signal', pl: 'Przerwa po sygnale' },
  'control.holdThreshold': { en: 'Hold length', pl: 'Długość przytrzymania' },
  'control.repetitionTarget': { en: 'Repetitions in a game', pl: 'Powtórzenia w grze' },
  'control.scanning': { en: 'One-switch scanning', pl: 'Skanowanie jednym przyciskiem' },
  'control.scanning.desc': {
    en: 'A light moves over the games and buttons by itself, and the signal picks. Off: only a click or a tap chooses.',
    pl: 'Podświetlenie samo przechodzi po grach i przyciskach, a sygnał wybiera. Wyłączone: wybiera tylko kliknięcie lub stuknięcie.',
  },
  'control.scanInterval': { en: 'Scanning speed', pl: 'Tempo skanowania' },
  'control.language': { en: 'Language', pl: 'Język' },
  'control.language.en': { en: 'English', pl: 'English' },
  'control.language.pl': { en: 'Polski', pl: 'Polski' },
  'control.highContrast': { en: 'High contrast', pl: 'Wysoki kontrast' },
  'control.reducedMotion': { en: 'Less movement on screen', pl: 'Mniej ruchu na ekranie' },
  'control.bigScreen': { en: 'Big screen while playing', pl: 'Duży ekran w czasie gry' },
  'control.theme': { en: 'Day or night', pl: 'Dzień czy noc' },
  'control.theme.night': { en: 'Night', pl: 'Noc' },
  'control.theme.day': { en: 'Day', pl: 'Dzień' },
  'a11y.theme.toDay': { en: 'Switch to day', pl: 'Przełącz na dzień' },
  'a11y.theme.toNight': { en: 'Switch to night', pl: 'Przełącz na noc' },
  'a11y.language.toPl': { en: 'Polski: switch to Polish', pl: 'Polski: przełącz na polski' },
  'a11y.language.toEn': { en: 'English: switch to English', pl: 'English: przełącz na angielski' },
  'a11y.options': { en: 'Settings', pl: 'Ustawienia' },
  'control.volume': { en: 'Volume', pl: 'Głośność' },
  'control.sensitivity': { en: 'Microphone sensitivity', pl: 'Czułość mikrofonu' },
  'control.stepReveal': { en: 'Letters, numbers or animals on the steps', pl: 'Litery, liczby lub zwierzęta na krokach' },
  'control.stepReveal.none': { en: 'Nothing', pl: 'Nic' },
  'control.stepReveal.numbers': { en: 'Numbers', pl: 'Liczby' },
  'control.stepReveal.letters': { en: 'Letters', pl: 'Litery' },
  'control.stepReveal.animals': { en: 'Animals', pl: 'Zwierzęta' },

  // Controls: one-sentence descriptions
  'control.highContrast.desc': {
    en: 'Black, white and yellow, for children who see less.',
    pl: 'Czarny, biały i żółty, dla dzieci, które słabiej widzą.',
  },
  'control.timingWindow.desc': {
    en: 'How wide the catch area is in timing games. Wider is easier.',
    pl: 'Jak szerokie jest miejsce złapania w grach na czas. Szersze jest łatwiejsze.',
  },
  'control.motionAngle.desc': {
    en: 'How far the phone must tilt from the start position to count.',
    pl: 'Jak mocno telefon musi się przechylić od pozycji startowej, żeby się liczyło.',
  },
  'control.acceptanceDelay.desc': {
    en: 'The signal must last this long to count. It helps with touches by accident.',
    pl: 'Sygnał musi trwać tyle, żeby się liczył. Pomaga przy przypadkowych dotknięciach.',
  },
  'control.ignoreRepeat.desc': {
    en: 'After a signal counts, new ones are ignored for this time. It helps with shaky hands.',
    pl: 'Po zaliczonym sygnale kolejne są pomijane przez ten czas. Pomaga przy drżeniu rąk.',
  },
  'control.holdThreshold.desc': {
    en: 'How long a signal must last to count as a hold in the hold games.',
    pl: 'Jak długo trzeba trzymać sygnał w grach z przytrzymaniem.',
  },
  'control.repetitionTarget.desc': {
    en: 'How many repetitions finish a game.',
    pl: 'Ile powtórzeń kończy grę.',
  },
  'control.scanInterval.desc': {
    en: 'How long the light stays on each game or button.',
    pl: 'Jak długo podświetlenie zostaje na każdej grze lub przycisku.',
  },
  'control.sensitivity.desc': {
    en: 'Higher: quieter sounds count too.',
    pl: 'Wyżej: liczą się też cichsze dźwięki.',
  },
  'control.stepReveal.desc': {
    en: 'Shows a number, a letter or an animal on each step the child reaches (with the voice, the letter to say or the animal to name).',
    pl: 'Pokazuje liczbę, literę lub zwierzątko na każdym kroku, do którego dojdzie dziecko (przy grze głosem literę do powiedzenia lub zwierzątko do nazwania).',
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
    en: 'Not calibrated yet. The usual sensitivity is used.',
    pl: 'Jeszcze bez kalibracji. Używana jest zwykła czułość.',
  },
  'calibration.status.calibrated': {
    en: 'Calibrated for this visit.',
    pl: 'Skalibrowano na tę wizytę.',
  },
  'calibration.askFirst': {
    en: 'For the best result, calibrate the microphone for this room.',
    pl: 'Dla najlepszego wyniku skalibruj mikrofon w tym pokoju.',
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
  'calibration.progress': { en: 'Calibration progress', pl: 'Postęp kalibracji' },
  'calibration.success': {
    en: 'Calibration done. The microphone is ready.',
    pl: 'Kalibracja zakończona. Mikrofon jest gotowy.',
  },
  'calibration.failure.separation': {
    en: 'The sound was too close to the room noise. Make a louder sound or move closer, then try again. The previous setting is kept.',
    pl: 'Dźwięk był zbyt podobny do hałasu w pokoju. Wydaj głośniejszy dźwięk lub podejdź bliżej i spróbuj ponownie. Poprzednie ustawienie zostało zachowane.',
  },
  'calibration.failure.samples': {
    en: 'The microphone gave too little sound. Check the microphone and try again. The previous setting is kept.',
    pl: 'Mikrofon dał za mało dźwięku. Sprawdź mikrofon i spróbuj ponownie. Poprzednie ustawienie zostało zachowane.',
  },

  // Level meter
  'meter.label': { en: 'Sound level', pl: 'Poziom dźwięku' },
  'meter.gate': { en: 'Counts from here', pl: 'Liczy się od tego miejsca' },
  'meter.offThreshold': { en: 'Ends below here', pl: 'Kończy się poniżej' },

  // Motion source
  'motion.enable': { en: 'Turn on the motion sensor', pl: 'Włącz czujnik ruchu' },
  'motion.setStart': { en: 'Set the start position', pl: 'Ustaw pozycję startową' },
  'motion.meter': { en: 'Angle from the start', pl: 'Kąt od startu' },
  'motion.meter.value': { en: '{angle}° of {target}°', pl: '{angle}° z {target}°' },
  'motion.status.waiting': {
    en: 'Tap Turn on the motion sensor to try it here.',
    pl: 'Stuknij Włącz czujnik ruchu, aby to wypróbować.',
  },
  'motion.status.ready': {
    en: 'The sensor is on. Hold the phone at rest and tap Set the start position.',
    pl: 'Czujnik działa. Trzymaj telefon spokojnie i stuknij Ustaw pozycję startową.',
  },
  'motion.status.denied': {
    en: 'The phone did not allow the motion sensor. Tapping still works.',
    pl: 'Telefon nie pozwolił na czujnik ruchu. Klikanie nadal działa.',
  },
  'motion.status.unsupported': {
    en: 'This device has no motion sensor. Tapping still works.',
    pl: 'To urządzenie nie ma czujnika ruchu. Klikanie nadal działa.',
  },

  // Test area
  'test.pad': {
    en: 'Try it here: tap, press or hold.',
    pl: 'Wypróbuj tutaj: stuknij, naciśnij lub przytrzymaj.',
  },
  'test.count': { en: 'Signals that counted: {count}', pl: 'Zaliczone sygnały: {count}' },
  'test.raw': { en: 'Signal now', pl: 'Sygnał teraz' },
  'test.raw.on': { en: 'on', pl: 'włączony' },
  'test.raw.off': { en: 'off', pl: 'wyłączony' },
  'test.log': { en: 'Latest signals', pl: 'Ostatnie sygnały' },
  'test.entry.press': { en: 'Press at {time} s', pl: 'Naciśnięcie po {time} s' },
  'test.entry.hold': { en: 'Hold at {time} s', pl: 'Przytrzymanie po {time} s' },
  'test.empty': { en: 'No signals yet.', pl: 'Jeszcze brak sygnałów.' },
  'test.reset': { en: 'Start the test again', pl: 'Zacznij test od nowa' },

  // Copy link
  'link.copy': { en: 'Copy the link for the parent', pl: 'Kopiuj link dla rodzica' },
  'link.field': { en: 'Link with these settings', pl: 'Link z tymi ustawieniami' },
  'link.copied': {
    en: 'Link copied. You can send it to the parent.',
    pl: 'Link skopiowany. Możesz go wysłać rodzicowi.',
  },
  'link.copyManually': {
    en: 'The link could not be copied by itself. Please copy the selected text.',
    pl: 'Nie udało się skopiować linku. Skopiuj zaznaczony tekst.',
  },

  // Microphone errors
  'sound.error.short': {
    en: 'The microphone did not start, so you play by tapping. Help: Settings (the gear).',
    pl: 'Mikrofon się nie włączył, więc grasz klikaniem. Pomoc: Ustawienia (zębatka).',
  },
  'sound.error': {
    en: 'The microphone is not available. You play by tapping now.',
    pl: 'Mikrofon jest niedostępny. Teraz grasz klikaniem.',
  },
  'sound.error.denied': {
    en: 'The microphone is blocked for this page. Allow it in the browser (the icon next to the address, or the browser in the phone settings), then choose Voice again. You play by tapping now.',
    pl: 'Mikrofon jest zablokowany dla tej strony. Zezwól na niego w przeglądarce (ikona obok adresu albo przeglądarka w ustawieniach telefonu) i znów wybierz Głos. Teraz grasz klikaniem.',
  },
  'sound.error.browser': {
    en: 'This browser cannot use the microphone. If the link opened inside an app (Messenger, Facebook, Gmail), open it in Chrome or Safari. You play by tapping now.',
    pl: 'Ta przeglądarka nie ma dostępu do mikrofonu. Jeśli link otworzył się w aplikacji (Messenger, Facebook, Gmail), otwórz go w Chrome lub Safari. Teraz grasz klikaniem.',
  },
  'sound.error.busy': {
    en: 'The microphone is busy. Close other apps that use it (a call, a recorder), then try again. You play by tapping now.',
    pl: 'Mikrofon jest zajęty. Zamknij inne aplikacje, które go używają (rozmowa, dyktafon), i spróbuj ponownie. Teraz grasz klikaniem.',
  },
  'sound.error.noDevice': {
    en: 'No microphone was found. You play by tapping now.',
    pl: 'Nie znaleziono mikrofonu. Teraz grasz klikaniem.',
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

  // Accessible labels
  'a11y.end': { en: 'End the game and go back to the games', pl: 'Zakończ grę i wróć do gier' },
  'a11y.bigScreenOn': { en: 'Big screen: the TV fills the screen while playing', pl: 'Duży ekran: telewizor na cały ekran w czasie gry' },
  'a11y.bigScreenOff': { en: 'Show the whole room', pl: 'Pokaż cały pokój' },
  'a11y.closePanel': { en: 'Close the settings', pl: 'Zamknij ustawienia' },
  'a11y.playAgain': { en: 'Play this game again', pl: 'Zagraj w tę grę jeszcze raz' },
  'a11y.backToGames': { en: 'Back to the games', pl: 'Wróć do gier' },
  'a11y.game': { en: 'Play {title}', pl: 'Zagraj: {title}' },
  'a11y.cartridge': {
    en: 'Cartridge: {title}. Goal: {goal}',
    pl: 'Kartridż: {title}. Cel: {goal}',
  },
  'a11y.choose.press': { en: 'Tap: tap the screen or press a key', pl: 'Klikanie: stukaj w ekran lub naciśnij klawisz' },
  'a11y.choose.sound': { en: 'Voice: make a sound', pl: 'Głos: wydaj dźwięk' },
  'a11y.choose.motion': { en: 'Move: tilt the phone', pl: 'Ruch: przechyl telefon' },
  // The settings panel's steppers and its Undo button
  'a11y.stepper.less': { en: '{setting}: less', pl: '{setting}: mniej' },
  'a11y.stepper.more': { en: '{setting}: more', pl: '{setting}: więcej' },
  'a11y.settingValue': { en: '{setting}: {value}', pl: '{setting}: {value}' },
  'a11y.undo': { en: 'Undo the change to {setting}', pl: 'Cofnij zmianę: {setting}' },
  'a11y.undo.reset': { en: 'Undo the reset to default settings', pl: 'Cofnij przywrócenie ustawień domyślnych' },
  'a11y.undone': { en: 'Undone: {setting}', pl: 'Cofnięto: {setting}' },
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
