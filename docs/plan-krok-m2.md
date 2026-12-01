# Plan kroku M2: pojedynek 1 na 1 (piaskownica ruchu, do zgody właściciela)

Stan Dec 1, 2026, gałąź `silnik-2d` (M1 scalony). **Czeka na zgodę właściciela. Kodu jeszcze nie zmieniono.**
Podstawa: `docs/silnik-akcje.md` rozdz. 2.8, 3.2-3.3, „Krok M”; `docs/fm2005-analiza.md` sesja 2 (S2.3 pojedynek,
wnioski M2); `docs/przeglad-fizjo-m1.md` (zmęczenie a urazy); ruch z kroku M1 (`src/engine/actions/motion.js`).

## Po co (prosto)

Drugi szczebel: na pustym boisku zawodnik z piłką biegnie na obrońcę. Zawodnik prowadzi piłkę (piłka odskakuje
od nogi, przy szybkim biegu dalej), próbuje minąć rywala zwodem albo szybkością. Obrońca decyduje: doskoczyć
i odebrać, czy cofać się i trzymać dystans, czekając na lepszy moment. Wynik zależy od umiejętności obu, ich
szybkości, zmęczenia i trochę od losu. Faul jest możliwy, częściej przy wejściu z tyłu i u agresywnych.
Wszystko poza meczem, gra bez zmian. Pojedynki ogląda się w podglądzie 2D z M1 (z piłką i wynikiem pojedynku).

## Co powstanie (tylko nowe pliki i dopisane stałe)

1. `src/engine/actions/ball.js`: piłka na ziemi: pozycja, prędkość, toczenie z hamowaniem (murawa, deszcz), dotknięcie
   piłki przez zawodnika (kierunek i siła), czyste funkcje, bez losowania. Lot górą dopiero w M3.
2. `src/engine/actions/duel.js`:
   - prowadzenie piłki: dotknięcia co pewien czas zależny od techniki (TEC, DRY) i prędkości; piłka odskakuje od nogi
     na odległość zależną od prędkości i techniki; „luźna” piłka to szansa dla obrońcy;
   - decyzja obrońcy (doskok, trzymanie dystansu bokiem i tyłem z M1, odbiór): z porównania czasów dotarcia do piłki
     (`timeToReachFrom` z M1), pozycji między napastnikiem a bramką i ryzyka minięcia; bez losowania „na ślepo”;
   - decyzja atakującego: zwód i minięcie, przyspieszenie z piłką, zmiana kierunku, osłona piłki;
   - rozstrzygnięcie chwili kontaktu: szansa jako funkcja sigmoid z różnicy atrybutów (ODB, UST, SIL, SZY obrońcy kontra
     DRY, TEC, ZWI, SIL napastnika), odległości piłki od nóg, kąta wejścia i zmęczenia; wynik: odbiór czysty, piłka
     wybita (luźna), minięcie, faul; wślizg tylko gdy piłka poza zasięgiem kroku (wyższe ryzyko faulu);
   - faul: osobna, czytelna szansa z agresji (AGR), kąta wejścia (z tyłu częściej), wślizgu i zmęczenia; sędzia
     i kartki dopiero w kroku D (tu tylko zapis zdarzenia „faul”);
   - mnożnik ryzyka urazu od zmęczenia chwilowego tylko przy zdarzeniu (sprint, wślizg), wg zalecenia fizjoterapeuty;
     tylko zapis, bez losowania urazu (urazy w kroku D).
   - Losowanie: osobny generator z ziarnem scenariusza, tylko w rozstrzygnięciach i decyzjach; ruch bez losowania.
3. `tests/duel.m2.test.mjs`: testy z listy niżej.
4. `tools/pojedynki-m2.mjs`: serie pojedynków (np. 1000 na parę profili), tabele odsetków, scenariusze do podglądu
   w tym samym formacie co M1 z dodatkiem piłki (`ball: [[t, x, y], ...]`) i zdarzeń (`events: [[t, "odbiór" ...]]`).
5. `tools/podglad-ruchu.html`: dopisanie rysowania piłki i zdarzeń (zgodnie wstecz z plikami M1).
6. Stałe [SZAC] w `ACT.duel` i `ACT.ball` (`src/engine/actions/config.js`, tylko dopisanie).

## Testy (proste i sprawdzalne)

- Obrońca z ODB 18 wygrywa z dryblerem DRY 8 wyraźnie częściej niż odwrotnie; równi zawodnicy około połowy na połowę.
- Wolniejszy obrońca częściej trzyma dystans niż doskakuje; szybki napastnik częściej mija szybkością.
- Piłka daleko od nogi (szybkie prowadzenie, słaba technika) daje więcej udanych odbiorów.
- Wejście z tyłu i wślizg dają więcej fauli niż odbiór z przodu; agresywny obrońca fauluje częściej.
- Zmęczony obrońca przegrywa częściej niż świeży.
- 1000 pojedynków daje stabilne odsetki; ten sam start i ziarno dają ten sam przebieg (powtarzalność).
- Ruch w pojedynku nie łamie zasad z M1 (prędkość, przyspieszenie, skręt); brak NaN w skrajnych danych.
- Odsetki zbliżone do realnych [SZAC, sprawdzi znawca]: udany drybling ok. 45-55 %, faul w ok. 10-15 % prób odbioru.

## Co bierzemy z FM2005 i co robimy lepiej

- Bierzemy pomysł: jedna funkcja chwili kontaktu (szybkość piłki, kąt do ciała, odległość), obrońca wybiera
  „atakuj albo trzymaj dystans”, blok kontra wślizg zależnie od zasięgu, faul z agresji i kąta wejścia.
- Lepiej: decyzje z czasów dotarcia i jawnego ryzyka zamiast progów; szansa odbioru jako czytelny wzór zamiast
  iloczynów losowań; faul jako osobny wynik z czytelną szansą; prowadzenie piłki z jawną odległością od nogi;
  zabezpieczenie zakresów losowania (słabość FM2005: zakres zero lub ujemny).

## Jak sprawdzimy, że gra się nie zmieniła

- Tylko nowe pliki, dopisane stałe w `config.js`, rozszerzony podgląd, `npm run sw`.
- `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”; testy M1 i A.1 dalej przechodzą.

## Kto pracuje (do zgody)

| Kolejność | Agent | Model, wysiłek | Zadanie |
|---|---|---|---|
| 1 | Programista silnika | Opus, high | `ball.js`, `duel.js`, testy, narzędzie; worktree od `silnik-2d`; gdy nie wie jak: FM2005 (analiza, Ghidra) |
| 1 (równolegle) | Grafik | Sonnet, medium | piłka i zdarzenia w podglądzie |
| 2 | Matematyk | Opus, high | kalibracja odsetków pojedynków |
| 3 | Znawca futbolu i trener (jeden agent) | Sonnet, medium | realizm pojedynków: kiedy doskok, kiedy dystans, ile udanych dryblingów i fauli |
| 3 (równolegle) | Sędzia | Sonnet, medium | rodzaje fauli przy odbiorze i wślizgu (przygotowanie do kroku D) |
| na końcu | Kontrola jakości | Opus, high | przegląd przed scaleniem do `silnik-2d` |

Szacunek: 3-4 dni pracy agentów [SZAC].
