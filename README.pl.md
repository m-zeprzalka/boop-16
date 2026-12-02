# BOOP-16

**One boop. Every game.** („Jeden boop. Każda gra.")

[English version](README.md)

![BOOP-16: przytulny pokój w pixel arcie, telewizor z sześcioma grami, 16-bitowa konsola z dużymi klawiszami End i ustawień oraz półka z kartridżami](docs/images/boop-16-console.png)

Dzieci z niepełnosprawnościami są w większości pomijane przez gry. Większość gier wymaga dwóch szybkich rąk. Wiele dzieci w terapii potrafi wykonać jeden ruch, wydać jeden dźwięk albo tylko poruszyć ustami.

**BOOP-16** to konsola retro w przeglądarce, w której w każdą grę gra się **jednym sygnałem**. Terapeuta wybiera sygnał dopasowany do dziecka: jedno stuknięcie lub jeden klawisz, dźwięk, ruch telefonu albo otwarcie buzi.

- **Zagraj:** https://kiroween-2026-eta.vercel.app/ (w przeglądarce na komputerze, tablecie albo telefonie; niczego nie trzeba instalować; język zmienia klawisz EN/PL na ścianie)
- **Wideo:** [TODO: Michał]
- **Instrukcja dla terapeuty i rodzica** (EN i PL): https://kiroween-2026-eta.vercel.app/guide.html#pl
- **Strona testu sygnałów:** https://kiroween-2026-eta.vercel.app/debug.html

*Opracowany jako „Skeleton Key", wydany jako BOOP-16.* „Boop" to lekkie stuknięcie: jeden sygnał, którym dziecko steruje każdą grą. W środku kryje się „boo" duszka, a 16 to 16-bitowa konsola. Robocza nazwa zostaje w `.kiro/`, który zapisuje pracę tak, jak przebiegała.

## Dla kogo

- **Dzieci z mózgowym porażeniem dziecięcym i niedowładem rąk:** jedno stuknięcie lub jeden klawisz, ciekawy sposób na ćwiczenie ręki i pracy oko–ręka.
- **Dzieci, które nie mogą sprawnie używać rąk:** gra głosem.
- **Dzieci, którym trudno wydawać dźwięki:** gra otwieraniem buzi (kamera na urządzeniu, nic nie jest nagrywane).

**Terapia w domu.** Terapeuta ustawia grę w ośrodku i wysyła jeden link. W domu dziecko ćwiczy dalej z tymi samymi ustawieniami, tak jak inne dzieci grają w gry.

**Ćwiczenia ręki i mowy.** Gry wspierają ćwiczenia z terapii ręki i terapii logopedycznej zadane przez terapeutę: jeden ruch we właściwej chwili, długie przytrzymanie oraz litery, liczby albo zwierzęta do powiedzenia na głos. To nie jest wyrób medyczny.

W Polsce znaleźliśmy bardzo mało gier stworzonych dla tych dzieci.

## Co robi

BOOP-16 to przyjazna konsola retro z sześcioma małymi halloweenowymi grami. W każdą grę gra się **jednym sygnałem włącz/wyłącz**: klikaniem (dowolny klawisz, stuknięcie w ekran albo przełącznik wspomagający działający jak klawisz), głosem dziecka, ruchem twarzy widzianym przez przednią kamerę (otwarcie buzi albo szerokie otwarcie oczu: dla dziecka, które nie może ani stuknąć, ani mówić) albo, na telefonie lub tablecie, ruchem telefonu. Sposób gry wybierasz na ekranie telewizora na początku każdej gry. Terapeuta może dostroić czasy i liczbę powtórzeń, a potem wysłać rodzicowi link, żeby dziecko mogło zagrać w to samo ćwiczenie w domu.

## Co powiedzieli terapeuci

Terapeuci, którzy wypróbowali BOOP-16, byli bardzo zadowoleni z takiego uzupełnienia terapii i pracy z dziećmi w domu. Chcą dalej rozwijać aplikację, bo widzą w niej duży potencjał. Najbardziej docenili to, że każdą grę można dopasować do stanu funkcjonalnego dziecka. Można też tworzyć nowe gry, a jedynym ograniczeniem jest wyobraźnia.

## Dlaczego Skeleton Crew

Zgłaszamy projekt w kategorii **Skeleton Crew**. Konsola retro i przyjazny halloweenowy styl to wybory projektowe, dzięki którym szablon jest łatwy do zrozumienia dla dzieci, rodziców i terapeutów.

| Warstwa | Co to jest | Rola |
| --- | --- | --- |
| **Szablon (Skeleton Crew)** | Konsola w `skeleton/`; każda gra to kartridż w `apps/` | **Rdzeń zgłoszenia** |
| Retro | Konsola 16-bit, kartridże, animacja wkładania, telewizor CRT | Wybór projektowy: zrozumiała metafora „jedna konsola, wymienne gry" |
| Halloween | Przyjazne duszki, dynie, świece | Wybór projektowy: zabawa bez strachu („scare me, then make it easy") |

Konsola jest szablonem. Każda gra to kartridż we własnym folderze. Nowy folder z plikiem `cartridge.json` sam pojawia się na półce. Konsola, silnik sygnału, panel ustawień i wspólna grafika są w `skeleton/`; sześć gier w `apps/` importuje tylko z `skeleton/src/index.ts` i nigdy z siebie nawzajem. Zobacz [Jak działa szablon](#jak-działa-szablon) i [Dodaj nowy kartridż](#dodaj-nowy-kartridż).

## Wypróbuj

**Online:** https://kiroween-2026-eta.vercel.app/

Nic nie rusza samo. Każdy krok to kliknięcie albo stuknięcie:

1. **Wybierz grę** na ekranie telewizora (albo kliknij kartridż na półce). Kartridż wsuwa się do konsoli, a obraz przybliża się do telewizora.
2. **Jak chcesz grać?** Stuknij **Klikanie** (stukaj w ekran lub naciśnij dowolny klawisz), **Głos** (wydaj dźwięk; przeglądarka zapyta o mikrofon dopiero teraz) albo, gdy jest kamera, **Twarz** (otwórz buzię; przeglądarka zapyta o kamerę dopiero teraz). Przy grze twarzą mały lustrzany obraz z kamery z miernikiem ruchu stoi przy instrukcji, obok jej klawisza z głośniczkiem, nigdy na grze.
3. **Przeczytaj instrukcję pod telewizorem** (mały pasek na telefonie lub tablecie trzymanym pionowo, na tablecie i na komputerze; kolumna obok telewizora na telefonie trzymanym poziomo; tabliczka przy półce, gdy duży ekran jest wyłączony). Mówi, co robić, np. „Stuknij, a duszek skoczy!", i nigdy nie zasłania gry, która jest największa na ekranie. Za pierwszym razem spokojna animowana ikonka pokazuje, jak grać, przez kilka pierwszych powtórzeń; potem to samo zdanie zostaje, ciszej. Stuknij **klawisz z głośniczkiem** na instrukcji, a urządzenie przeczyta ją na głos własnym głosem w języku konsoli (przy grze głosem powie też literę lub słowo do powiedzenia, „Powiedz: A!"). Czyta tylko po stuknięciu, a mikrofon nigdy nie bierze jego słów za głos dziecka.
4. **Zakończ** (pomarańczowy klawisz; domek na pasku dużego ekranu) kończy grę i pokazuje podsumowanie z przyciskami **Zagraj jeszcze raz** i **Wróć do gier**.
5. **Ukończ grę i zdobądź naklejkę.** Każda ukończona gra daje słodką naklejkę ze zwierzątkiem (24 do zebrania). Klawisz z **albumem** na ścianie otwiera album na ekranie telewizora: naklejki, które już masz, z ich nazwami, i cienie tych, które dopiero przyjdą.

- Na ścianie: przełącznik **słońce/księżyc** (wygląd dzienny lub nocny konsoli i wszystkich gier), mały klawisz **EN/PL** i **album z naklejkami**. Konsola startuje po angielsku; polski włącza tylko ten klawisz, ustawienia albo link z `lang=pl` (język przeglądarki nie ma znaczenia).
- Na telewizorze i na półce gry stoją w stałej kolejności: Strażnik Świecy, Łap Dynię, Skok Duszka, Lot Duszka, Magiczny Kociołek, Pozytywka. Po grze (na ekranie końca gry albo w podsumowaniu) kliknięcie innego kartridża od razu go uruchamia: ten z konsoli wraca na półkę.
- Klawisz z **zębatką** otwiera ustawienia: język, dzień czy noc, głośność, wysoki kontrast i „Przywróć ustawienia domyślne". Liczby zmienia się tylko dużymi przyciskami **−** i **+** (bez suwaków, więc palec przewijający panel niczego nie zmieni), a po każdej zmianie przez kilka sekund widać **Cofnij**. Reszta czeka w zwiniętej sekcji **Ustawienia zaawansowane (dla terapeuty)**: kalibracja i czułość mikrofonu, filtry czasowe, pole testowe, powtórzenia, litery, liczby lub **zwierzęta** na krokach, okno złapania, tempo gry, melodia pozytywki, **skanowanie jednym przyciskiem** (podświetlenie przesuwa się samo, a jeden sygnał wybiera), **ruch telefonu** (telefony i tablety), **ruch twarzy** (otwarta buzia albo szeroko otwarte oczy) i jego czułość, duży ekran, mniej ruchu, album z naklejkami (ile naklejek i „Wyczyść album z naklejkami"), link dla rodzica (także jako kod QR do zeskanowania telefonem rodzica) i instrukcja. Przy ustawieniach domyślnych nie są potrzebne.
- Każda gra działa też na własnej stronie, np. `apps/music-box/`.
- **Strona testu sygnałów:** [`debug.html`](https://kiroween-2026-eta.vercel.app/debug.html) pokazuje na żywo poziom mikrofonu, próg i każde zdarzenie sygnału (press, release, hold), więc terapeuta może sprawdzić stuknięcie, głos albo przełącznik dziecka przed grą.

**Instrukcja dla terapeuty i rodzica** (jedna strona, EN i PL): [`guide.html`](https://kiroween-2026-eta.vercel.app/guide.html#pl).

**Instalacja i tryb offline.** BOOP-16 to aplikacja webowa, którą można zainstalować. Otwórz ją raz z internetem, a potem wybierz „Zainstaluj aplikację" (Chrome, Edge, Android) albo Udostępnij, potem „Do ekranu początkowego" (Safari na iPhonie i iPadzie). Po pierwszej wizycie konsola, każda gra i linki z ustawieniami od terapeuty działają bez sieci. Aplikacja zapisuje tylko własne pliki i niczego nigdzie nie wysyła.

## Funkcje

- **Jeden sygnał, cztery sposoby.** Klawisz lub przełącznik, głos, ruch twarzy i przechylenie telefonu dają tę samą oś czasu włącz/wyłącz. Jeden czysty silnik sygnału zamienia ją na `press`, `release` i `hold`, więc każda gra działa z każdym źródłem, a gra nigdy nie wie, skąd przyszedł sygnał.
- **Czasy terapeuty w każdej grze.** Opóźnienie akceptacji (drżenie, przypadkowy dotyk), okno ignorowania powtórzeń (podwójne uderzenia) i próg przytrzymania są stosowane raz, w silniku, zanim gra zobaczy sygnał.
- **Jeden link zamiast konta.** Wszystkie ustawienia są w adresie URL. Terapeuta kopiuje jeden link dla rodzica albo daje go zeskanować jako kod QR; nic nie jest zapisywane na serwerze, bo go nie ma.
- **Gra twarzą** (dla dziecka, które nie może ani stuknąć, ani mówić). Wybierz **Twarz**, a dziecko otwiera buzię (albo, w ustawieniach zaawansowanych, szeroko otwiera oczy): przednia kamera i mały model twarzy działający na urządzeniu zamieniają to w ten sam jeden sygnał, więc działa z nim każda z sześciu gier. Przy instrukcji widać mały lustrzany obraz z kamery z miernikiem (instrukcja mówi „Ustaw się przed kamerą", dopóki twarzy nie widać); ruch trzeba chwilę przytrzymać, więc mówienie czy spojrzenie się nie liczą, a bez twarzy nic się nie liczy. Nic nie opuszcza urządzenia: model pochodzi z tej strony i pobiera się dopiero przy pierwszej grze twarzą.
- **Album z naklejkami i zwierzęta na krokach.** 24 słodkie naklejki ze zwierzątkami, narysowane w kodzie jak cała reszta. Ukończona gra daje nową („Nowa naklejka!"), a album na ścianie otwiera się na ekranie telewizora; jest zapisany tylko na tym urządzeniu. Ukryta opcja w ustawieniach zaawansowanych pokazuje te same zwierzęta na planszach gier zamiast liter (chmurki Skoku Duszka, tabliczki Strażnika Świecy, lampiony Lotu Duszka, karteczki Magicznego Kociołka); przy grze głosem karty Pozytywki i Łap Dynię pokazują wtedy zwierzątko do nazwania. Domyślnie zostają litery.
- **Da się przejść jednym sygnałem i to jest udowodnione.** Testy property-based i niezmienniki same znajdują każdy kartridż i dowodzą, że da się go ukończyć jednym sygnałem przy dowolnych ustawieniach filtrów, że postęp nigdy nie spada, a podsumowanie liczy każdy przyjęty sygnał.
- **Zrobione dla dziecka, które gra.** W grze spacja z przełącznika wspomagającego zawsze jest sygnałem, nigdy akcją menu; ekran nie gaśnie w czasie gry; długi dotyk nie otwiera menu; na telefonie i tablecie gra przybliża się na cały ekran; wygląd dzienny i nocny; wysoki kontrast; ograniczony ruch; ciche, łagodne dźwięki; ustawienia domyślne dla małych dzieci (liczy się głos blisko urządzenia, a ciche rozmowy z drugiego końca sali nie; krótkie przytrzymanie, mały ruch, alfabet na kolejnych krokach); nie da się przegrać, nic nie miga.
- **Szablon.** Nowy folder w `apps/` z `cartridge.json` to nowy kartridż na półce. Skill Kiro `new-cartridge` pisze spec i pliki.

### Zmiany po testach z dziećmi i terapeutą

- **Prosto i bez pomyłek** (po wypróbowaniu przez terapeutę). Nic się nie rusza, nie startuje i nie słucha, dopóki nie klikniesz: podświetlenie nie wędruje już po kartridżach, przypadkowy sygnał nie uruchamia gry, mikrofon działa tylko w czasie gry na głos, a ustawienia nigdy nie otwierają się same. Telewizor pokazuje gry z nazwami, sposób gry wybiera się na początku każdej gry, każda gra mówi dziecku, co robić, EJECT to teraz **Zakończ**, a ustawienia pokazują pięć rzeczy, resztę chowając dla terapeuty. Skanowanie jednym przyciskiem zostało jako opcja zaawansowana. Dmuchanie wycofaliśmy jako sygnał: dziecku, które mocno dmucha w mikrofon, może się zakręcić w głowie.
- **Czytelniej w czasie gry** (po pierwszych testach z dziećmi). Instrukcja gry zeszła z obrazu telewizora, obok niego albo nad niego, więc nigdy nie zasłania gry. Ustawienia zmienia się tylko dużymi przyciskami − i +, a po każdej zmianie jest Cofnij. Dziecko może mówić w czasie muzyki pozytywki: mikrofon działa z redukcją echa, a gdy konsola gra własny dźwięk, głos musi być wyraźnie głośniejszy od progu, zamiast być pomijany. Cichsze dźwięki, odrobinę wyższy próg głosu (mniej szumu z pokoju), kliknięcie innego kartridża po grze od razu go uruchamia, domyślnie angielski, gry w stałej kolejności i czytelna ikonka mikrofonu dla głosu.
- **Najpierw gra** (po próbach na telefonach). Na telefonie lub tablecie trzymanym pionowo i na tablecie 4:3 instrukcja jest teraz małym paskiem pod telewizorem, zwykłym tekstem z małą ikonką, więc gra jest największa na ekranie; na telefonie trzymanym poziomo to zwarta kolumna, a na komputerze ten sam mały pasek pod telewizorem. **Klawisz z głośniczkiem** na instrukcji czyta ją na głos wbudowanym głosem przeglądarki (po angielsku lub po polsku, tylko głos z urządzenia), wyłącznie po stuknięciu; gdy czyta, mikrofon tego nie liczy. Link dla rodzica jest też widoczny jako **kod QR** w ustawieniach.
- **Głos blisko urządzenia** (po testach w sali terapii). Cichy głos terapeuty z drugiego końca sali poruszał duszkiem, więc domyślny próg głosu jest teraz o około 7 dB wyższy: liczy się zwykły głos blisko urządzenia, a ciche rozmowy z drugiego końca sali nie. Dla bardzo cichego dziecka **Czułość mikrofonu** w ustawieniach zaawansowanych przywraca niższy próg. Gdy konsola gra własną muzykę, głos musi być teraz tylko trochę głośniejszy niż zwykle (1,5 raza próg), więc dziecko może mówić literki w czasie melodii pozytywki, zamiast czekać na koniec każdej frazy.

## Gry

| Kartridż | Co robi dziecko | Cel terapii | Najlepsze sygnały |
| --- | --- | --- | --- |
| **Ghost Hop** (Skok Duszka) | Każdy sygnał to skok przyjaznego duszka na kolejną dużą dynię, która się zapala. Duże litery (domyślnie cały alfabet) lub liczby pojawiają się na chmurkach od razu po lądowaniu. Nie da się przegrać. | Przyczyna i skutek | przycisk, dźwięk |
| **Candle Keeper** (Strażnik Świecy) | Przytrzymaj sygnał (domyślnie krótko, 0,3 s): pierścień blasku nad głową duszka się wypełnia, a kolejna latarnia zapala się od razu, z dużą literą na tabliczce; potem duszek leci dalej. Wcześniejsze puszczenie to odpoczynek, nie porażka. | Długie przytrzymanie | dźwięk, przycisk |
| **Music Box** (Pozytywka) | Każde powtórzenie przekręca kluczyk nawiedzonej pozytywki o jeden ząbek i gra kolejną frazę kołysanki: dziewięć tradycyjnych melodii, jedna wybrana w panelu albo w każdej grze inna. Szybkie powtórzenia liczą się od razu; czeka najwyżej jedna fraza. Przy głosie duża karta pokazuje literę do wypowiedzenia. | Liczenie powtórzeń | ruch, przycisk |
| **Pumpkin Catch** (Łap Dynię) | Daj sygnał, gdy duża toczona dynia jest nad zapadnią nad koszykiem, a wpadnie do środka. Zapadnia to okno (jej szerokość zależy od „Okna czasowego”), a toczenie od „Tempa gry”. Nad zapadnią dynia się rozświetla, a przy sygnale w innym miejscu podskakuje; po chybieniach zapadnia się poszerza, a dynia czeka. Przy głosie karta pokazuje literę do wypowiedzenia. | Wyczucie czasu | przycisk |
| **Ghost Glide** (Lot Duszka) | Gdy sygnał trwa, duszek łagodnie się wznosi; gdy ustaje, opada jak piórko. Unieś go do blasku papierowych lampionów, które nadlatują na trzech wysokościach. Ominięty lampion wraca i czeka; lądowanie to odpoczynek. Przy głosie każdy lampion pokazuje literę do wypowiedzenia. | Utrzymanie i wyczucie czasu | przycisk, dźwięk |
| **Magic Pot** (Magiczny Kociołek) | Duszek chce składnik (duży obrazek w dymku). Światełko przechodzi od przegródki do przegródki; sygnał, gdy świeci właściwa, wrzuca składnik do kociołka. Zła się kołysze i zostaje; po pomyłkach światło czeka na właściwej. Na koniec tęcza i kapelusz czarownicy. | Wybieranie (skanowaniem, umiejętność potrzebna do komunikacji alternatywnej) | przycisk, dźwięk, ruch |

Każda sesja kończy się podsumowaniem: powtórzenia, czas sesji i najdłuższe przytrzymanie.

## Jak działa szablon

```
źródło sygnału -> adapter -> silnik sygnału (filtry terapeuty) -> press / release / hold -> gra
```

- **Adaptery** (`skeleton/src/adapters/`) zamieniają źródło na oś czasu włącz/wyłącz: naciśnięcie (klawisze, wskaźnik, dotyk), dźwięk (poziom mikrofonu nad skalibrowanym progiem, z histerezą) ruch (pochylenie telefonu względem pozycji startowej, z wektora grawitacji, z histerezą) i twarz (ruch twarzy z przedniej kamery: wynik `jawOpen` albo `eyeWide` z modelu twarzy działającego na urządzeniu, wygładzony, z histerezą, z krótkim przytrzymaniem, żeby naturalny ruch się nie liczył, z chwilą spokoju na początek (po znalezieniu twarzy ruch liczy się dopiero, gdy odczyt był spokojny przez 0,8 s, więc kamera, która jeszcze ustawia światło, nigdy nie zrobi ruchu; wskazówka mówi wtedy „Przygotuj się…”), i nigdy włączony bez twarzy; model, który zawodzi na układzie graficznym, przechodzi na procesor; czyste reguły są w `face-gate.ts`).
- **Silnik sygnału** (`skeleton/src/engine/`) to czysty TypeScript bez DOM i bez zegara: stosuje opóźnienie akceptacji, ignorowanie powtórzeń i próg przytrzymania, a wysyła tylko `press`, `release` i `hold`. Dlatego każde źródło działa w każdej grze, a gra nigdy nie wie, skąd przyszedł sygnał.
- **Konsola** (`skeleton/src/console/`) znajduje kartridże, pokazuje je na telewizorze i na półce, odtwarza animację wkładania, pyta o sposób gry, uruchamia grę na ekranie telewizora z instrukcją pod nim lub obok (nigdy na grze; klawisz z głośniczkiem czyta ją na głos) i pokazuje ustawienia oraz podsumowanie. Mikrofon, czujnik ruchu i kamera działają tylko w czasie gry. Wszystkie ustawienia są w adresie URL.
- **Gra** to kartridż: `cartridge.json` (id, tytuły i cel terapii po angielsku i polsku, najlepsze sygnały, kolory i grafika naklejki, `howTo`: jedno krótkie zdanie dla klikania i jedno dla głosu, do instrukcji, oraz opcjonalne `order`, miejsce gry na liście gier), `logic.ts` (czysta logika: `create`, `update(state, events, elapsedMs)`, `progress`, `isComplete`; opcjonalnie `sayPrompt`, litera lub słowo, które gra pokazuje dziecku do powiedzenia, czytane po instrukcji przez klawisz z głośniczkiem), `scene.ts` (scena Phasera, która tylko rysuje stan i nigdy nie czyta wejścia), `index.html` i `main.ts`. Aplikacje importują tylko z `skeleton/src/index.ts` i nigdy z siebie nawzajem.

### Dodaj nowy kartridż

1. Utwórz `apps/<id>/` z plikami `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` i `main.ts` (skopiuj `index.html` i `main.ts` z innej gry i zmień id).
2. Zaimplementuj kontrakt z `skeleton/src/cartridge.ts`. `logic.ts` ma być czysty i sterowany tylko przez `press`, `release`, `hold` i upływ czasu.
3. Uruchom testy: zestaw niezmienników w `tests/invariants/` sam znajdzie nowy kartridż i udowodni, że da się go ukończyć jednym sygnałem przy dowolnych ustawieniach filtrów.

Kartridż pojawi się na półce bez zmian w kodzie konsoli. W Kiro skill `new-cartridge` (`.kiro/skills/new-cartridge/SKILL.md`) przeprowadza te kroki ze specem design-first.

## Uruchomienie i testy

```
npm install
npm run dev          # http://localhost:5173/kiroween-2026/
```

```
npm run typecheck    # TypeScript, tryb strict
npm test             # wszystkie testy: jednostkowe, property-based (fast-check) i niezmienniki
npm run test:skeleton    # testy jednostkowe i property
npm run test:invariants  # każdy kartridż da się przejść jednym sygnałem
npm run build        # statyczny build w dist/
```

Hosting: aplikacja działa na Vercelu od korzenia domeny (`vercel.json` buduje z `BASE_PATH=/`). Bez `BASE_PATH` build używa ścieżki bazowej `/kiroween-2026/`, takiej, jakiej użyłby GitHub Pages; zadziała każdy statyczny hosting.

Mikrofon, kamera i czujnik ruchu wymagają HTTPS (albo localhost). Ruch telefonu jest dostępny na telefonach i tabletach, gdy włączysz go w ustawieniach zaawansowanych; na iPhonie prosi o zgodę, gdy stukniesz **Ruch**. **Twarz** jest dostępna wszędzie, gdzie przeglądarka widzi kamerę. Pliki modelu twarzy (około 15 MB: środowisko WebAssembly MediaPipe i `skeleton/face/face_landmarker.task`) serwuje sama strona z folderu `face/` i pobierają się dopiero przy pierwszej grze twarzą; potem trzyma je pamięć offline, a nikt inny ich nie pobiera.

## Prywatność

Bez kont. Nic nie jest nagrywane ani wysyłane. Wszystko działa na Twoim urządzeniu.

Z mikrofonu brany jest tylko poziom głośności, który nigdy nie jest zapisywany, a mikrofon działa tylko w czasie gry na głos. Kamera działa tylko w czasie gry twarzą: jej obraz trafia do modelu twarzy działającego na tym urządzeniu (MediaPipe Face Landmarker, w przeglądarce), który zwraca tylko kilka liczb (jak szeroko otwarte są buzia albo oczy); żaden obraz nie jest zapisywany, nagrywany ani wysyłany, a pliki modelu pochodzą z tej strony, nie z usługi w chmurze. Ostatnie ustawienia, to, które gry pokazały już instrukcję na pierwszy raz, album z naklejkami (które naklejki zostały zdobyte) oraz, jeśli układ graficzny urządzenia nie poradził sobie z modelem twarzy, notatka, by uruchamiać go na procesorze, są w pamięci lokalnej tej przeglądarki, tylko na tym urządzeniu. Czytanie instrukcji na głos używa tylko głosu działającego na urządzeniu (synteza mowy przeglądarki), więc zdanie nigdy go nie opuszcza. Aplikacja nie używa podczas działania żadnego LLM ani AI w chmurze; jedyny model uczenia maszynowego to ten mały model twarzy na urządzeniu, i tylko w grze twarzą.

## To nie jest wyrób medyczny

To nie jest wyrób medyczny. Wspiera ćwiczenia zadane przez terapeutę.

## Co dalej

W dziewięć dni zbudowaliśmy z Kiro konsolę i sześć kartridży. Po dłuższych testach z dziećmi i terapeutami ten sam szablon może urosnąć w bibliotekę gier na różne potrzeby.

## Biblioteki

| Biblioteka | Do czego | Licencja |
| --- | --- | --- |
| [Phaser](https://phaser.io) 3.90.0 | Rysowanie i animacja | MIT |
| [Vite](https://vite.dev) | Serwer deweloperski i build | MIT |
| [TypeScript](https://www.typescriptlang.org) | Język | Apache-2.0 |
| [Vitest](https://vitest.dev) | Testy | MIT |
| [fast-check](https://fast-check.dev) | Testy property-based | MIT |
| @types/node | Typy Node do testów | MIT |
| [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) (`@mediapipe/tasks-vision`) 0.10.35 | Środowisko modelu twarzy (WebAssembly), na urządzeniu, ładowane tylko do gry twarzą; ta wersja nie zbiera statystyk użycia | Apache-2.0 |
| [Model MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (`face_landmarker.task`, float16, wersja 1) | Wyniki ruchów twarzy (`jawOpen`, `eyeWide`) do gry twarzą; trzymany w `skeleton/face/` | Apache-2.0 |

Cała grafika jest rysowana w kodzie jako tablice pikseli (także ikony aplikacji, tworzone podczas budowania), a cały dźwięk syntezowany w Web Audio: bez plików graficznych i dźwiękowych, bez cudzych postaci i muzyki. Kołysanki to tradycyjne melodie z domeny publicznej we własnej aranżacji.

Kod QR linku dla rodzica tworzy nasz własny mały koder (`skeleton/src/console/qr-code.ts`, sprawdzony na wektorach testowych ze standardu), a czytanie na głos korzysta z wbudowanej syntezy mowy przeglądarki: do żadnego z nich nie ma biblioteki.

Krój pisma też jest nasz: **BOOP Pixel**, proporcjonalny font pikselowy w odmianie zwykłej i pogrubionej (z polskimi literami), zapisany jako dane pikseli w `skeleton/src/console/art/font.ts`. Canvas rysuje jego piksele, a build zamienia te same piksele w dwa małe pliki TrueType dla panelu ustawień i instrukcji, więc każde słowo w aplikacji, na ekranie telewizora i w DOM, jest złożone jednym krojem. Bez cudzych plików fontów.

## Ujawnienie

BOOP-16 (robocza nazwa „Skeleton Key") powstał na Kiroween 2026, od 2026-11-25, przy użyciu **Kiro we współpracy z Claude Opus 5.5** (Anthropic).

- **Kiro** (CLI) wykonał większą część początkowej pracy i dał projektowi szkielet oparty na specyfikacjach: specy, steering, hooki, własnych agentów, skill `new-cartridge` i konfigurację MCP w `.kiro/`, a także pierwsze wersje silnika sygnału, konsoli, panelu terapeuty, systemu graficznego i pierwszych gier. Specy `signal-engine`, `console-shell`, `therapist-panel`, `retro-redesign`, `ghost-hop` i `candle-keeper` powstały w Kiro. Zobacz `KIRO_USAGE.md`.
- **Claude Opus 5.5** budował na tej pracy, według speców i steeringu z Kiro. Od 2026-11-28, gdy skończyły się nam kredyty Kiro, robił udoskonalenia, poprawki i późniejsze funkcje: pozostałe zadania ze speców, późniejsze wymagania i specy kolejnych funkcji w tym samym formacie `.kiro/specs`, a także grafikę pikselową, testy, przeglądy i redakcję tekstów po angielsku, trzymając się kontroli, które uruchamiają hooki Kiro (typecheck, testy, niezmienniki).
- Cała grafika jest rysowana w kodzie, a cały dźwięk syntezowany w Web Audio: bez cudzych postaci, muzyki i obrazów. Biblioteki są wymienione wyżej. W samej aplikacji nie działa żadna AI poza modelem twarzy na urządzeniu, używanym tylko w grze twarzą; nic nie opuszcza urządzenia.

## Licencja

MIT. Zobacz `LICENSE`.
