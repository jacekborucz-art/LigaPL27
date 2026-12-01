# Plan kroku M1: jeden zawodnik w ruchu (piaskownica ruchu, do zgody właściciela)

Stan Dec 1, 2026, gałąź `silnik-2d`. **Czeka na zgodę właściciela. Kodu jeszcze nie zmieniono.**
Podstawa: `docs/silnik-akcje.md` rozdz. 2.8 (ruch) i „Krok M”, `docs/fm2005-analiza.md` sesja 2, obszar S2.1.

## Po co (prosto)

Pierwszy szczebel drabinki: jeden zawodnik na pustym boisku biega do wskazanych punktów. Ma się ruszać jak człowiek:
rozpędza się stopniowo, nie skręca ostro w pełnym biegu, hamuje przed celem, męczy się po sprintach, bokiem i tyłem
biega wolniej. Szybki zawodnik ma dobiegać wyraźnie szybciej niż wolny. Wszystko poza meczem, gra bez zmian.
Wynik ogląda się w prostym podglądzie 2D (kropka na boisku i jej ślad).

## Co powstanie (tylko nowe pliki, żadnych zmian w kodzie gry)

1. `src/engine/actions/motion.js`: czyste funkcje ruchu, bez losowania i bez dostępu do meczu:
   - `moveParams(atrybuty, kondycja, pogoda)`: prędkość sprintu i truchtu, przyspieszenie, hamowanie, szybkość obrotu,
     z naszych atrybutów (SZY szybkość, ZWI zwinność, SIL siła, WYT wytrzymałość; gra nie ma osobnego atrybutu
     przyspieszenia, więc liczy się z SZY, ZWI i SIL) i z `condSpeed` z `teams.js` (tylko odczyt);
   - `stepMotion(stan, cel, dt, parametry)`: jeden krok 0,2 s (rozdz. 2.8): ograniczenie przyspieszenia i hamowania,
     skręt malejący z prędkością, utrata prędkości przy ostrym zwrocie, hamowanie przed celem bez „przestrzelenia”,
     obrót w miejscu na końcu;
   - ustawienie ciała osobno od kierunku biegu (patrzy na piłkę albo na rywala): bieg bokiem i tyłem wolniejszy,
     krok odstawny obrońcy (potrzebne w M2);
   - `effortStep` i zmęczenie chwilowe: koszt wysiłku rośnie z prędkością, maleje z WYT; po serii sprintów prędkość
     spada, w truchcie i marszu wraca;
   - `timeToReach(odległość, prędkość, parametry)`: szybki wzór czasu dotarcia z rozdz. 2.8 do decyzji.
2. `tests/motion.m1.test.mjs`: testy scenariuszy (lista niżej).
3. `tools/ruch-m1.mjs`: liczy scenariusze i zapisuje tory do pliku JSON; pomiar kosztu (22 zawodników przez cały mecz).
4. `tools/podglad-ruchu.html`: prosta strona do oglądania torów z pliku JSON na boisku 105 x 68 m (kropka, ślad,
   prędkość, odtwarzanie i pauza). Tylko dla twórców, poza grą. Na PC i telefonie.
5. Stałe [SZAC] w `ACT.move` (`src/engine/actions/config.js`, tylko dopisanie).

## Testy (proste i sprawdzalne)

- Zawodnik z SZY 18 dobiega 30 m wyraźnie szybciej niż z SZY 8; sprint 30 m w granicach realnych czasów [SZAC: ok. 4,0-4,8 s].
- Nigdy nie przekracza swojej prędkości maksymalnej ani przyspieszenia; skręt na krok nie większy niż pozwala prędkość.
- Zwrot o 180° w pełnym sprincie trwa dłużej niż w truchcie (łuk albo wyhamowanie), a w miejscu obraca się szybko.
- Dobiega do celu i staje w promieniu 0,3 m bez oscylacji wokół celu.
- Bieg tyłem i bokiem wolniejszy niż przodem, z mniejszą stratą przy wysokiej ZWI.
- Po 10 sprintach z rzędu prędkość spada; po minucie marszu wraca; wysoka WYT spada wolniej.
- `timeToReach` zgadza się z pełnym ruchem krok po kroku (różnica do 10 % na prostej) i nigdy nie zaniża czasu przy zwrocie.
- Ten sam stan daje ten sam tor (powtarzalność); deszcz i śnieg spowalniają.
- Koszt: 22 zawodników przez cały mecz (ok. 627 000 kroków) mierzony w narzędziu; cel do 30 ms na PC [SZAC].

## Co bierzemy z FM2005 i co robimy lepiej

- Bierzemy pomysł: bezwładność, ograniczony skręt, utrata prędkości przy zakręcie, bieg bokiem i tyłem, koszt wysiłku.
- Lepiej: ciągły ruch zamiast tablic i zaokrągleń; czas dotarcia z jednego wzoru zgodnego z ruchem (sprawdzane testem);
  prędkość wybierana z pilności sytuacji, a nie losowana między poziomami; bez losowania w ruchu (losowość tylko w decyzjach
  i rozstrzygnięciach); odległości w linii prostej, nie „sumą osi” (słabość bramkarza FM2005); zabezpieczenie zakresów.

## Jak sprawdzimy, że gra się nie zmieniła

- Żadna zmiana w istniejących plikach gry poza dopisaniem stałych do `config.js` i `npm run sw`.
- `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”.

## Kto pracuje (do zgody)

| Kolejność | Agent | Model, wysiłek | Zadanie |
|---|---|---|---|
| 1 | Programista silnika | Opus, high | `motion.js`, testy, narzędzie; w osobnym worktree od `silnik-2d` |
| 1 (równolegle) | Grafik | Sonnet, medium | podgląd 2D `tools/podglad-ruchu.html` (PC i telefon) |
| 2 | Matematyk | Opus, high | liczby ruchu [SZAC] wobec realnych danych biegowych, pomiar kosztu |
| 3 | Fizjoterapeuta | Sonnet, medium | zmęczenie od sprintów i powrót sił |
| na końcu | Kontrola jakości | Opus, high | przegląd przed scaleniem do `silnik-2d` |

Szacunek: 2-3 dni pracy agentów [SZAC]. Krok M1 można robić równolegle z domknięciem A.1 (inne pliki).
