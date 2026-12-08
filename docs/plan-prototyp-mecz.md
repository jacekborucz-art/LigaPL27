# Plan: prototyp meczu 2D (pokaz kluczowych akcji i pelnego meczu), Dec 8, 2026

Cel (decyzja wlasciciela): w mozliwie krotkim czasie zbudowac prototyp, ktory pokaze co najmniej kluczowe akcje meczu,
najlepiej caly mecz do obejrzenia w podgladzie 2D. Priorytet: dzialajacy pelny mecz (nawet uproszczony) przed
dopracowaniem pojedynczych elementow. Dopracowanie kolejno: po pokazie pelnego meczu.

## Co juz mamy (scalone do silnik-2d)
- M1 ruch zawodnika, M2 pojedynek 1 na 1, M3 2 na 2 (podania, przechwyty, gra bez pilki), M4 bramkarz.
- Podglad 2D (tools/podglad-ruchu.html) do odtwarzania scen (wzor JSON: players frames, ball, events, passes, goal).
- Mapa decyzji: docs/decyzje-zawodnika.md.

## Zasada architektury (nowa, zeby nie psuc gry)
- Nowy modul `src/engine/match2d/` (tylko nowe pliki). Nic w `src/engine/match/` ani w grze nie zmieniamy.
- Silnik 2D skladany z istniejacych klockow: ruch (motion.js), pilka (ball.js), decyzje i pojedynki (duel.js, pass.js,
  offball.js), bramka i bramkarz (goal.js, keeper.js), boisko (pitch.js), formacje (src/data/formations.js).
- Glowna petla: krok 0,2 s, zawodnicy 22 + pilka, decyzje co 0,4 s, stan posiadania (kto ma pilke, druzyna w ataku).
- Wyjscia: wynik meczu z przebiegu (zasada 9: bez sterowania wynikiem), statystyki z dziennika zdarzen, pliki
  JSON w formacie podgladu: (a) klipy kluczowych akcji (gol, strzal, obrona, faul, rozny), (b) caly mecz jako
  jeden plik z kluczowymi klatkami co 1 s (zeby plik byl mały i dało się oglądać x2, x4, x8).

## Etapy i przydzial (rownolegle tam gdzie sie da)
Etap 1 (dzisiaj): szkielet meczu 2D: 22 zawodników w formacji, pilka, rozpoczecie, posiadanie, podania i strzaly
  z istniejacych funkcji, aut i wznowienie z miejsca, gol i koniec polowy. Narzedzie `tools/mecz2d.mjs`: jeden mecz
  od startu do konca (90 min symulowanego czasu), wypisuje statystyki i zapisuje JSON pelnego meczu. Programista (Opus).
Etap 2 (rownolegle z etapem 1): zespol AI: role (bramkarz, obrona, pomoc, atak), zasady ustawienia wzgledem pilki,
  pressing, asekuracja, przejscie po stracie. Znawca futbolu i trener (Sonnet) pisze spec (docs/zespol-ai-2d.md)
  z wartosciami [SZAC] i zasadami; programista wdraza.
Etap 3: stale fragmenty uproszczone (rozny, rzut wolny, rzut karny) z modulow M6 (jeszcze nie zrobione: wstawic proste
  wersje: rozny = dosrodkowanie w pole + bramkarz/obrona, wolny = strzal lub dosrodkowanie).
Etap 4: kalibracja do wynikow realnego meczu (cele: ok. 2,7 gola, 24 strzaly, 26 fauli, posiadanie ok. 50 %), matematyk
  (Opus). Testy: `npm test`-owe testy silnika 2D bez zmian, testy meczu (dlugosc, brak NaN, gole 0-7, zdarzenia spojne).
Etap 5: podglad pelnego meczu: lista akcji, skok do minuty, tempo x2-x8 (grafik, Sonnet).
Etap 6: QA (Opus) i decyzja o scaleniu do silnik-2d (decyzja zespolu, wlasciciel dostaje raport).

## Kryteria gotowosci prototypu (pierwszy pokaz)
- Pelny mecz (90 min) przechodzi bez bledu, w czasie rzedu sekund na PC.
- Co najmniej: gole, strzaly, obrony bramkarza, faule, auty, rozne, zmiany posiadania; wszystko w pliku JSON.
- Mozna obejrzec w podgladzie: klipy kluczowych akcji i caly mecz w skroconym tempie.
- Zgodnosc z celami statystycznymi w rozsadnym zakresie (nie dopasowujemy na sile, kalibracja tylko mechanika).

## Co nie wchodzi w prototyp
- Zmiany i taktyka gracza w meczu, kontuzje, kartki wg przepisow (krok D), VAR, rzuty karne (poza prostym).
- Dopracowanie kazdej decyzji (to po pokazie).

## Wykonanie
Programista silnika (Opus) buduje etap 1; zespol AI (Sonnet, znawca) etap 2; grafik (Sonnet) etap 5 po pierwszym
pliku meczu. Kazdy etap commitowany na wlasnej galezi `wip-mecz-<etap>` od `silnik-2d`, scalanie po QA.
Decyzje merytoryczne podejmuja znawca i QA; wlasciciel dostaje raport po zakonczeniu pokazu.

## Etap 1: status (Dec 8, 2026, gałąź wip-mecz-1)
Działa: pełny mecz 2D (2 x 45 min + stałe 2 min w każdej połowie, krok 0,2 s, decyzje co 0,4 s) w `src/engine/match2d/`
(`match.js` silnik meczu, `teams2d.js` jedenastka z kadry, `viewer.js` zapis do podglądu), narzędzie `tools/mecz2d.mjs`
(statystyki, czas, plik `tools/mecz2d-mecz.json`: do 40 klipów kluczowych akcji co 0,2 s i scenariusz `pelny-mecz` co 1 s,
ok. 5 MB), testy `tests/mecz2d.test.mjs` (5 testów, 20 meczów, ok. 40 s). Wdrożony zakres MUST spec zespołu AI
(`docs/zespol-ai-2d.md` z wip-mecz-2, rozdz. 10): stany drużyny, linia L i przesunięcie boczne (taktyka średnia), role,
pressing z wyzwalaczami i blok, kontrpressing i kontra (skrócone), wybór akcji 4.2-4.11, spalony z błędem oceny, stałe
fragmenty proste (aut, od bramki, rożny, wolny). Gra bez zmian (nic w `src/engine/match/` ani w grze).
Czas: ok. 1,8-2,5 s na mecz (symulacja) + 0,1-0,2 s zapis (Windows, Node 24).
Stan statystyk (Legia 4-2-3-1 - Lech 4-3-3, 20 ziaren): gole średnio ok. 3,5 (0-8), strzały ok. 28-30, celne ok. 50 %,
posiadanie gospodarzy średnio 49 %, faule ok. 24, auty ok. 25-30, rożne ok. 2-3 (za mało), podania ok. 1500 (za dużo,
czas gry efektywnej ok. 80 min przy krótkich przerwach ze spec 6), celność podań ok. 90 % (za wysoko), spalone ok. 0-1.

### Decyzje (programista silnika, etap 1)
1. Symulacja zawsze z gospodarzami atakującymi w prawo; zmiana stron tylko w zapisie (druga połowa odbita x -> 105 - x,
   y -> 68 - y). Fizyka symetryczna, więc to samo co zmiana stron.
2. Doliczony czas: stałe 2 min w każdej połowie (`ACT.match2d.addT`). Bez kartek, zmian, kontuzji, zmęczenia meczowego
   (kondycja stała, zmęczenie chwilowe z M1 działa).
3. Bez rzutów karnych: faul w polu karnym = rzut wolny 18 m od linii bramkowej (zdarzenie `karny-pominiety`).
4. Rozrzut kopnięć dłuższych niż 25 m liczony jak dla 25 m (`scatterLen`): `ACT.pass.dirLong` z M3 (kalibrowany do ok.
   25-30 m) dawał przy podaniu górą na 40 m odchylenie ok. 48 st. (piłki do tyłu, samobóje). M3 bez zmian.
5. Podanie długie tylko z pOk >= 0,35 (`longOk`) i tylko bez bezpiecznego krótkiego albo jako zmiana skrzydła (spec 4.8).
   Bezpieczeństwo `s` ze spec mapowane na pOk z `pass.js` (s 1,0 s ~ pOk 0,8; 1,2 s ~ 0,72).
6. Linia obrony nigdy przed piłką: L <= max(piłka - 4 m, 6 m), cofanie do 6 m/s (spec 2.1 dawało dolną granicę 22 m,
   czyli obrona przed strzelcem w polu karnym; 1,3 „bez strzału z pola karnego”).
7. Blok strzału (zastępczo do M6): rywal do 1,8 m od linii strzału blokuje z szansą 0,75 x (1 - odległość / 1,8);
   odbicie +-150 st. od kierunku do tyłu.
8. Celowanie: 50 % w róg (0,75-1,0 połowy szerokości), 50 % bliżej środka (0,1-0,6); siła 21-28 m/s; xgK 4 zamiast 6.
9. Bramkarz: ustawienie ze spec 1.2 (próba z `keeperSpot` z M4 dała więcej goli z bliska, wycofana); obrona strzału
   `resolveShot` (M4); w polu karnym łapie piłkę rywala z szansą 0,85 (bez łapania podań własnej drużyny); podanie do
   bramkarza tylko po ziemi do 20 m.
10. Wolny zawodnik (brak rywala w 5 m) trzyma piłkę o 0,8 s dłużej (spec 4: czas z piłką rośnie, gdy wolny).
11. Mur przy rzucie wolnym nie jest ustawiany jawnie (LATER); rywale stoją 9,15 m od piłki, blok strzału działa.
12. Faul taktyczny po stracie (5.1) i kartki: nie w etapie 1 (LATER w spec 10).

### Ograniczenia i sprawy do kalibracji (etap 4)
- Gole ok. 3,5 na mecz (cel 2,4-2,9), strzały celne ok. 50 % (cel 35 %), rożne 2-3 (cel 9), podania ok. 1500 (cel 800-900),
  celność podań ok. 90 % (cel 78-84 %), spalone prawie zero (cel 4), dośrodkowania 10-20 (cel 28-36).
- Auty: cel spec ok. 20 jest niższy niż realne ligi (35-40); model daje ok. 25-30 (do decyzji matematyka).
- Wyjście bramkarza sam na sam (M4 ooExit) nie jest włączane w meczu; dośrodkowanie bramkarz rozstrzyga prosto (szansa
  złapania), bez `crossCall`.

### Weryfikacja etapu 1 (uruchomione Dec 8, 2026)
- `node tools/mecz2d.mjs 1`: Legia 4:1 Lech, 1,90 s; `2`: 4:3, 1,75 s; `3`: 0:1, 1,93 s. Plik `tools/mecz2d-mecz.json`
  (ziarno 1) 5,2 MB, 40 klipów + pełny mecz.
- `node --test tests/mecz2d.test.mjs`: 5/5 (ok. 39 s). `node tools/wzorzec-lokalny.mjs`: obecna gra bez zmian (bit w bit).
- M1-M4: po ponownym wygenerowaniu `tools/*-scenariusze.json` git diff pusty. `npm run sw`: nowe pliki w liście offline,
  `tests/core.test.mjs` 12/12.
- `npm test`: 1347/1354; 5 niezdanych (4 złote skróty + czas sezonu z pucharami 23 s przy limicie 15 s) nie zdaje także
  kod bazowy 7fbb941 na tym komputerze (znane różnice środowiska, stąd wzorzec lokalny); 2 testy czasu przechodzą osobno.
