# Plan kroku M3: 2 na 2 (podanie, przechwyt, wyjście na pozycję, asekuracja; do zgody właściciela)

Stan Dec 2, 2026, gałąź `silnik-2d` (M1 i M2 scalone). **Czeka na zgodę właściciela. Kodu jeszcze nie zmieniono.**
Podstawa: `docs/silnik-akcje.md` rozdz. 2.3, 2.8, 2.9 (kontrola boiska, czas dotarcia), 3.2-3.3, „Krok M”;
`docs/fm2005-analiza.md` sesja 2 (S2.2 piłka i przechwyt, S2.4 gra bez piłki, S2.7 podanie, wnioski M3);
ruch M1 (`motion.js`), piłka i pojedynek M2 (`ball.js`, `duel.js`).

## Po co (prosto)

Trzeci szczebel: dwóch atakujących z piłką przeciw dwóm obrońcom na pustym boisku. Zawodnik z piłką wybiera:
prowadzić, minąć rywala albo podać. Partner bez piłki szuka wolnego miejsca i wybiega na podanie, czasem „podaj
i biegnij”. Podanie leci prawdziwym torem (po ziemi albo górą), a każdy zawodnik w pobliżu sprawdza, czy zdąży
do piłki: kto pierwszy, ten ją ma. Obrońcy dzielą się zadaniami: jeden naciska na piłkę, drugi kryje partnera
albo asekuruje. Wynik zależy od umiejętności (podanie, wizja, przyjęcie, ustawianie się, przewidywanie), szybkości
i trochę od losu. Gra bez zmian; wszystko widać w podglądzie 2D.

## Co powstanie (nowe pliki i dopisane stałe)

1. `src/engine/actions/ball.js` (rozszerzenie bez zmiany toczenia z M2): lot górą (wysokość, prosty łuk, odbicie
   i przejście w toczenie), punkt i czas, w którym piłka będzie w danym miejscu toru.
2. `src/engine/actions/pass.js`:
   - wybór podania: kandydaci (partner do nogi, podanie na wolne pole przed biegnącym, górą nad rywalem), użyteczność
     (zysk, ryzyko przechwytu z czasów dotarcia rywali wzdłuż całego toru, presja na podającym i odbiorcy), softmax
     jak w kroku A; decydent z WIZ i DEC widzi lepiej, pod presją myli się częściej;
   - wykonanie: siła dobrana do odległości i wygodnej prędkości przyjęcia, rozrzut celu zależny od POD, TEC, presji
     i zmęczenia (losowanie tylko tutaj);
   - przechwyt: dla każdego zawodnika najwcześniejszy punkt toru, do którego zdąży (`timeToReachFrom` z M1 i tor piłki);
     kto pierwszy, ten przejmuje; błąd oceny toru zależny od przewidywania (UST, DEC), bez „rzutu monetą”;
   - pierwszy kontakt odbiorcy: szansa czystego przyjęcia z TEC, prędkości i wysokości piłki, presji i kąta do ciała;
     nieudane przyjęcie daje luźną piłkę (dalej działa jak w M2).
3. `src/engine/actions/offball.js`:
   - atakujący bez piłki: szukanie wolnego miejsca (punkty wokół, ocena przez kontrolę boiska z rozdz. 2.9),
     wybieg na podanie, „podaj i biegnij” zależne od RUC;
   - obrońcy: podział ról (naciska na piłkę albo kryje partnera albo asekuruje za kolegą), krycie strefą albo krycie
     człowieka jako jawny tryb, przejście ról po podaniu (kto teraz naciska).
4. `src/engine/actions/play2v2.js`: `runTwoVsTwo(...)`, koniec: utrata piłki, strzał z pozycji (tylko zapis, bez
   bramkarza: to M4 i M5), aut, faul (z M2), limit czasu.
5. `tests/m3.test.mjs`, `tools/gra-m3.mjs` (serie i scenariusze w formacie podglądu z piłką i zdarzeniami; nowe typy
   zdarzeń: „podanie”, „przechwyt”, „przyjecie”, „zle-przyjecie”, „podaj-i-biegnij”), rozszerzenie podglądu o lot górą
   (wysokość piłki jako cień i wielkość kropki) i linie podań.
6. Stałe [SZAC] w `ACT.pass` i `ACT.offball` (`src/engine/actions/config.js`, tylko dopisanie).

## Testy (proste i sprawdzalne)

- Lepszy podający (POD, WIZ 18) ma wyższą celność i mniej przechwytów niż słaby (8).
- Obrońca z dobrym ustawianiem się (UST 18) przechwytuje częściej; podanie przez linię obrońcy częściej przechwycone
  niż podanie obok.
- Podanie dłuższe i górą trudniejsze do przyjęcia; słaba technika częściej źle przyjmuje.
- Kto pierwszy do piłki: zawodnik, który zdąży wcześniej (czas dotarcia), dostaje piłkę; nigdy dwóch naraz.
- Atakujący z wysokim RUC częściej wychodzi na wolne pole i dostaje podanie; „podaj i biegnij” działa.
- Asekuracja: przy asekuracji obrońca naciskający częściej doskakuje (wiąże się z M2), bez asekuracji trzyma dystans.
- Powtarzalność, brak NaN, zasady ruchu M1 i pojedynku M2 dalej dotrzymane; płynność wyników przy zmianie atrybutów.
- Odsetki bliskie realnym [SZAC, sprawdzi znawca]: celność krótkich podań ok. 80-88 %, długich ok. 50-65 %.

## Co bierzemy z FM2005 i co robimy lepiej

- Bierzemy pomysł: punkt przechwytu po całym torze piłki („czy zdążę”), rejestr „kto pierwszy”, plan podania z rozrzutem
  i próbnym lotem, pozycja bez piłki zależna od położenia piłki, „podaj i biegnij”.
- Lepiej: przechwyt z czasów dotarcia dla wszystkich (w FM2005 dokładnie liczy tylko część zawodników, a do piłki rusza
  „najbliższy” wg samej odległości); wybór podania przez czytelną użyteczność zamiast kaskady progów; siła podania
  dobrana do odbiorcy; krycie człowieka i strefy jako jawne tryby.

## Jak sprawdzimy, że gra się nie zmieniła

- Tylko nowe pliki, dopisane stałe, rozszerzony podgląd, `npm run sw`; `ball.js` bez zmiany toczenia z M2
  (scenariusze M1 i M2 bez zmian bajt w bajt).
- `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”; testy A.1, M1, M2 przechodzą.

## Kto pracuje (do zgody)

| Kolejność | Agent | Model, wysiłek | Zadanie |
|---|---|---|---|
| 1 | Programista silnika | Opus, high | `pass.js`, `offball.js`, `play2v2.js`, lot górą, testy, narzędzie; gdy nie wie jak: FM2005 (analiza, Ghidra) |
| 1 (równolegle) | Grafik | Sonnet, medium | lot górą i linie podań w podglądzie |
| 2 | Znawca futbolu i trener (jeden agent) | Sonnet, medium | cele: celność, przechwyty, wybiegi, asekuracja |
| 3 | Matematyk | Opus, high | kalibracja do celów |
| na końcu | Kontrola jakości | Opus, high | przegląd przed scaleniem do `silnik-2d` |

Szacunek: 4-5 dni pracy agentów [SZAC].
