# Kalibracja gry 2 na 2, krok M3 (matematyk), Dec 2, 2026

Agent: matematyk, kalibracja (Opus). Worktree `LigaPL27-wt-m3`, gałąź `wip-m3` (HEAD a571c2e), bez commitów.
Zmienione tylko liczby i ich komentarze w `ACT.pass` i `ACT.offball` (`src/engine/actions/config.js`, CRLF
zachowane); `ACT.duel`, `ACT.move`, `ACT.ball` bez zmian. Logika bez zmian; potrzebne zmiany logiki opisane niżej.
Cele z tabeli znawcy (`docs/przeglad-znawca-m3.md`) są [SZAC]; wyniki serii to [POM] (`node tools/gra-m3-kalibracja.mjs
3000`: seria A ziarna 1-3000, B 100001-103000, wartość = średnia A i B).

## Podsumowanie dla właściciela (prosto)

Wcześniej zawodnik z piłką w akcji 2 na 2 prawie nie podawał (mniej niż jedno podanie na akcję), więc prawie każda
akcja kończyła się pojedynkiem: za dużo odbiorów i fauli, za mało przechwyconych podań.
Teraz podaje ok. dwa razy na akcję, częściej pod presją, i wyniki są dużo bliżej prawdziwej piłki: odbiór ok. 40 %
akcji zamiast 45 %, przechwyt ok. 14 % zamiast 6 %, faul ok. 10 % zamiast 13 %, aut ok. 6 % zamiast 3 %.
Długie podania są teraz trudniejsze (większy rozrzut po ziemi, trudniejsze przyjęcie piłki górą), a przewaga szybkości
napastników przy strzale spadła z +15 do ok. +9 punktów procentowych.
Łączna odchyłka od celów znawcy spadła z 235 do 77 punktów; reszty (faule, długie podania, różnica dobry i słaby
podający, jeden-dwa) nie da się poprawić samymi liczbami bez zmiany logiki, opisanej dla programisty.
Gra się nie zmieniła; wszystkie 93 testy przechodzą, w tym testy płynności.

## Wyniki przed i po wobec celów [POM]

Strzał, przechwyt, odbiór, faul, aut w % akcji; krótkie, długie w % celności; złe przyjęcia w % kontaktów;
jeden-dwa w % podań (nie strojone, wymaga logiki podania zwrotnego w kroku B). Komórka: „przed -> po [cel]”.

| Zestaw | Strzał | Przechwyt | Odbiór | Faul | Aut | Krótkie | Długie | Złe prz. | Jeden-dwa | Wolny |
|---|---|---|---|---|---|---|---|---|---|---|
| Wszyscy 10 | 31,8 -> 28,5 [24-30] | 6,4 -> 13,9 [9-13] | 45,3 -> 41,7 [32-40] | 13,4 -> 9,7 [6-9] | 3,1 -> 5,7 [4-7] | 79,4 -> 79,8 [79-85] | 66,4 -> 61,2 [48-57] | 11,2 -> 11,4 [8-12] | 0,2 -> 2,4 [5-9] | 65,1 -> 57,6 [55-70] |
| Wszyscy 12 | 32,6 -> 30,1 [27-33] | 6,9 -> 15,5 [9-13] | 43,8 -> 38,8 [32-40] | 14,2 -> 10,2 [6-9] | 2,5 -> 5,1 [4-7] | 81,6 -> 81,2 [83-88] | 70,0 -> 64,9 [52-62] | 7,9 -> 9,2 [6-10] | 0,4 -> 2,6 [6-10] | 59,9 -> 53,2 [55-70] |
| Dobry podający | 34,6 -> 34,1 [30-36] | 6,8 -> 14,0 [8-11] | 44,2 -> 38,9 [33-40] | 12,8 -> 9,4 [6-9] | 1,5 -> 3,2 [4-7] | 80,6 -> 82,5 [86-91] | 75,2 -> 67,4 [62-72] | 9,8 -> 10,5 [6-9] | 0,4 -> 3,4 [8-14] | 64,2 -> 55,6 [55-70] |
| Słaby podający | 30,9 -> 28,2 [22-28] | 6,3 -> 13,8 [11-15] | 46,1 -> 40,6 [33-40] | 13,6 -> 9,8 [6-9] | 3,1 -> 7,1 [4-7] | 79,2 -> 79,7 [74-80] | 65,6 -> 58,7 [46-54] | 10,9 -> 11,4 [8-12] | 0,2 -> 2,3 [3-6] | 65,6 -> 57,9 [55-70] |
| Dobry obrońca | 20,1 -> 20,0 [20-26] | 6,6 -> 18,2 [13-17] | 55,2 -> 45,1 [40-47] | 16,1 -> 11,1 [6-9] | 1,9 -> 5,3 [4-7] | 74,9 -> 77,0 [77-81] | 60,2 -> 58,2 [50-56] | 12,3 -> 11,3 [9-12] | 0,1 -> 1,9 [4-7] | 57,5 -> 51,9 [55-70] |
| Słaba technika | 23,9 -> 24,6 [22-27] | 4,8 -> 12,3 [9-12] | 53,9 -> 46,1 [40-46] | 14,8 -> 10,6 [6-9] | 2,7 -> 6,1 [4-7] | 75,9 -> 75,8 [77-82] | 63,5 -> 56,0 [47-54] | 14,6 -> 15,4 [12-17] | 0,2 -> 1,9 [3-6] | 67,7 -> 59,3 [55-70] |
| Strefa | 31,8 -> 28,5 [25-31] | 6,4 -> 13,9 [10-14] | 45,3 -> 41,7 [33-41] | 13,4 -> 9,7 [6-9] | 3,1 -> 5,7 [4-7] | 79,4 -> 79,8 [80-85] | 66,4 -> 61,2 [50-58] | 11,2 -> 11,4 [8-12] | 0,2 -> 2,4 [5-9] | 65,1 -> 57,6 [55-70] |
| Człowiek | 34,2 -> 35,8 [30-36] | 4,4 -> 9,5 [6-10] | 45,7 -> 39,5 [36-44] | 13,6 -> 10,5 [6-9] | 2,0 -> 4,6 [4-7] | 79,6 -> 82,6 [76-82] | 62,5 -> 61,9 [50-58] | 10,6 -> 9,8 [8-12] | 1,6 -> 5,8 [5-9] | 40,1 -> 37,0 [25-40] |

- Odchyłka od celów (p.p. poza przedziałami, z jeden-dwa i RUC): przed 234,6, po 77,0; bez jeden-dwa ok. 56.
  Rozrzut serii A i B: do 3,0 p.p. (wszyscy 10 i strefa), w pozostałych do 1,4 p.p.
- RUC 16 kontra 6, „wolny” [cel +8-10 p.p.]: strefa 8,3 -> 5,9 (poza), człowiek 12,9 -> 8,9 (w celu).
- SZY 16 atakujących kontra wszyscy 10 (2 x 2000 akcji): strzał +8,7 p.p. (przed ok. +15; cel +5-8).
- Podań na akcję (wszyscy 10): ok. 0,84 -> ok. 2,0.
- „Strefa” i „Wszyscy 10” to ta sama konfiguracja (domyślne krycie strefą), stąd te same liczby.

## Zmienione stałe

| Stała | Było | Jest | Po co | Odchyłka po cofnięciu tej jednej (1500 akcji, 8 zestawów) |
|---|---|---|---|---|
| `ACT.offball.aCarry` | 0 | -0.3 | nosiciel podawał za rzadko (0,84 podania na akcję): za dużo odbiorów i fauli, za mało przechwytów i autów | +67,7 p.p. |
| `ACT.offball.aCarryPress` | 0.6 | 0.8 | pod presją częściej podanie niż prowadzenie | +8,1 p.p. |
| `ACT.pass.dirLong` | 0.2 | 0.5 | większy rozrzut podań ponad 25 m: długie po ziemi były celne w ok. 71 %; więcej autów (cel 4-7 %) | +16,0 p.p. |
| `ACT.pass.kAir` | 1.0 | 1.4 | piłka w locie trudniejsza do przyjęcia: złe przyjęcia podań górą ok. 20 % (znawca 12-18 %); przy 2,2 było 31 % | +15,1 p.p. |
| `ACT.pass.bInt` | 1.2 | 1.0 | rzadziej czysty przechwyt, częściej trącenie piłki | +4,2 p.p. |

Sprawdzone i bez zmian: `lossK`, `uCoverEng`, `dCover` (-1,1 p.p., szum), `dirSkill`, `disguise` (+0,3 p.p., cofnięte),
`estErr` (większy pogarszał: mniej podań, więcej odbiorów), `riskScale`, `kOff` (podnosił złe przyjęcia krótkich),
`loftErr`, `bRecv`, `readErr`, `intR` (mniejszy zasięg dawał więcej podań i więcej przechwytów), `arriveMax`, `vComf`
(bez wpływu na długie). Bez sztucznych sufitów: tylko współczynniki istniejących wzorów.

Metoda: próby pojedynczych pokręteł, przeszukiwanie po jednej stałej w pamięci (8 zestawów po 800 akcji, odchyłka
bez jeden-dwa: 85,1 -> 52,3), potwierdzenie na 2 x 3000, sprawdzenie każdej stałej z osobna i cofnięcie tych bez
efektu.

## Weryfikacja (uruchomione Dec 2, 2026)

- `node --test tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs tests/core.test.mjs
  tests/actions.off.test.mjs tests/actions.shadow.test.mjs`: 93 testy, 93 zaliczone (w tym płynność POD, UST, RUC
  i SZY). Konfliktów z testami nie było.
- `npm run sw`: 458 plików, nowa wersja.
- `node tools/wzorzec-lokalny.mjs`: „Wynik: obecna gra bez zmian (bit w bit wobec wzorca).”
- `node tools/ruch-m1.mjs`, `node tools/pojedynki-m2.mjs`: `git diff --stat` scenariuszy M1 i M2 pusty.
- `node tools/gra-m3.mjs`: serie, kontrolowane podania i 9 scenariuszy zapisane (`tools/gra-m3-scenariusze.json`).

## Potrzebne zmiany logiki (do zgody, nie wdrożone)

1. **Faul w 2 na 2: osobne przesunięcie szansy faulu (parametr 2 na 2, M2 bez zmian).** Faul na próbę odbioru
   w 2 na 2 to ok. 10 % (jak w pojedynku M2, cel M2 11-15 % prób), a prób jest ok. 1 na akcję, więc faul ok. 10 %
   akcji (cel 6-9). Mniej pojedynków (więcej podań) dałoby mniej fauli, ale przechwyty są już na górnej granicy
   (ok. 14 %). Emulacja w pamięci (przesunięcie logitu przez `ACT.duel.f0` tylko na czas próby, 1500 akcji) [POM]:
   -0,4 daje faul 7,1 % (wszyscy 10), 7,5 % (dobry obrońca, słaba technika), 6,7 % (człowiek); -0,7 daje ok. 5-6 %
   (za mało). Skutek uboczny: odbiór rośnie o ok. 1-3 p.p. (mniej akcji kończy faul), więc po zmianie trzeba
   powtórzyć kalibrację `aCarry` (ok. -0,35) tym narzędziem. Uzasadnienie piłkarskie [SZAC]: w 2 na 2 przy asekuracji
   i drugim napastniku obrońca rzadziej wchodzi „na ostatniej szansie”.

   Zmiana w `src/engine/actions/play2v2.js`: nowa funkcja zaraz po linii 46 (po definicjach pomocniczych, bo używa
   `clampNum`). 6 linii powyżej miejsca wstawienia (41-46):

   ```js
   const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
   const clamp01 = (v) => clampNum(v, 0, 1, 0);
   const r2 = (v) => Math.round(v * 100) / 100;
   const hyp = (x, y) => Math.sqrt(x * x + y * y);
   const speedOf = (st) => hyp(st.vx, st.vy);
   const headOf = (st) => (speedOf(st) > MV.vStill ? Math.atan2(st.vy, st.vx) : st.face);
   ```

   Wstawić:

   ```js
   /** Szansa faulu z pojedynku M2 przesunięta w logicie o ACT.offball.foulAdj (2 na 2; M2 bez zmian). */
   function foulChance2(D, g) {
     const p = clampNum(foulChance(D, g), 1e-9, 1 - 1e-9, 0.5);
     return sig(Math.log(p / (1 - p)) + OB.foulAdj);
   }
   ```

   6 linii poniżej (47-52, bez zmian):

   ```js
   const clampY = (y) => clampNum(y, DU.edge, PITCH.width - DU.edge, GY);
   const clampX = (x) => clampNum(x, DU.edge, GX - DU.edge, GX / 2);

   /** Położenie (0-1) najbliższego punktu odcinka z ostatniego wywołania segDist. */
   let segU = 0;
   /** Odległość punktu (px, py) od odcinka (ax, ay)-(bx, by); zapisuje segU. */
   ```

   Potem w dwóch miejscach
   `foulChance(D, g)` zamienić na `foulChance2(D, g)`: w `pressDecide` (linia 385, `const pF = foulChance(D, g);`
   w bloku `if (t >= tackleReady && dBall <= DU.standR)`, żeby decyzja znała tę samą szansę) i w `resolveTackle`
   (linia 403, pierwsza linia funkcji). W `ACT.offball` (CRLF) nowe linie zaraz po `oneTwoT: 3,` (przed zamykającym
   `};`), 6 linii powyżej to `freeDist: 5, freeLane: 0.7,` i komentarz jeden-dwa:

   ```js
     // Przesunięcie logitu szansy faulu z M2 w grze 2 na 2 (asekuracja, mniej wejść na ostatniej szansie). [SZAC]
     foulAdj: -0.4,
   ```

   Przypadki: `foulAdj` 0 daje dokładnie M2 (sig(logit(p)) = p, z przycięciem 1e-9); test „faule występują, mniej
   niż 30 % prób” zostaje prawdziwy (ok. 7 %); rekord próby zapisuje `pF` już przesunięte (sędzia w kroku D widzi
   faktyczną szansę). Gra bez zmian (play2v2.js poza meczem).
2. **Długie podania za celne (ok. 61 %, cel 48-57).** Rozrzut (`dirLong`, `loftErr`), prędkość dojścia
   (`arriveMax`, `vComf`) i trudność przyjęcia zmieniają celność długich tylko o 1-4 p.p., bo podający w ocenie
   (`evalPass`) dokładnie widzi ryzyko i wybiera tylko bezpieczne długie (kontrolowane: 30 m po ziemi obok obrońcy
   85,6 % celnych). Do decyzji: błąd oceny rosnący z długością podania w `evalPass` (dziś `errDist` 10 m nasyca go
   już przy 10 m), np. mnożnik `1 + estLong x max(0, len - longLen) / longLen` przy `errSd`. Zmiana logiki,
   do kalibracji po zgodzie.
3. **Różnica dobry i słaby podający w krótkich za mała (82,5 i 79,7; cel 86-91 i 74-80).** Słaby podający (POD/WIZ 8)
   ma umiejętność krótkiego podania 9 wobec 10 (wagi POD 0,5, TEC 0,2, DEC 0,15, OPA 0,15), więc atrybuty prawie go
   nie różnicują; większe `dirSkill` i `disguise` rozszerzały różnicę, ale dobry podający strzelał wtedy za często
   (ok. 41 %) i podawał więcej (więcej przechwytów). Do decyzji znawcy i architekta: większa waga WIZ w ocenie podania
   (dziś mnożnik błędu oceny 1,4 - 0,04 x S, czyli tylko 0,84-1,04 między 18 a 8) albo cel krótkich mierzony na
   podaniu kontrolowanym.
4. **Przechwyty u dobrego podającego i Ekstraklasy (14-15,5 %, cel 8-13).** Więcej podań to więcej przechwytów;
   dobry podający podaje częściej (ok. 2,3 na akcję) i ryzykowniej. Związane z punktem 3.
5. **RUC przy kryciu strefą: różnica „wolny” 5,9 p.p. (cel 8-10).** Spadła z 8,3 przy częstszych podaniach (partner
   częściej dostaje piłkę, więc krócej jest „wolny bez piłki”). Do decyzji: liczyć „wolny” tylko wtedy, gdy nosiciel
   prowadzi piłkę, albo wzmocnić RUC w szukaniu miejsca (`noise0`, `offRuc`), co wymaga osobnej próby.
6. **Jeden-dwa (ok. 2-6 % podań, cel 5-9)**: wymaga podania zwrotnego jako osobnego wyboru (krok B), nie strojone.
7. **Wolny w strefie u dobrego obrońcy i Ekstraklasy (52-53 %, cel 55-70)**: skutek częstszych podań (jak w punkcie 5).

## Po zmianach logiki (programista, Dec 2, 2026)

Decyzja architekta: wdrożone punkty 2 i 3 z listy wyżej; punkt 1 (osobne przesunięcie faulu w 2 na 2) nie, faule
w kroku D z sędzią; punkty 4 i 5 na krok B. Liczby matematyka bez zmian, dostrojone tylko nowe stałe.

Zmiany (`src/engine/actions/pass.js`, `play2v2.js`, nowe stałe w `ACT.pass` i `ACT.offball`, wszystkie [SZAC]):
- Błąd oceny podania rośnie z długością: `errSd x (1 + estLong x max(0, długość - estLen0) / 25 m)`, `estLong` 1,5,
  `estLen0` 15 m (od 15 m, bo „długie” w miarach to też podania górą krótsze niż 25 m).
- Wzrok i decyzja (WIZ 0,5, DEC 0,5) w ocenie: mnożnik błędu `1 - visK x (S - 10)`, `visK` 0,08 (wcześniej
  1,4 - 0,04 x S), granice 0,2-2. W wyborze nosiciela tau z WIZ i DEC zamiast samego DEC: `1 - tauVis x (S - 10)`,
  `tauVis` 0,08.
- Sprawdzony i wyłączony wspólny błąd oceny rywala na cały tor (`errShared`): 0,3-0,8 dawało ok. 17 % przechwytów
  i większą odchyłkę; zostaje 0 (niezależny błąd w punktach jak wcześniej).

Próby (`node tools/gra-m3-kalibracja.mjs 1000 '<nadpisanie>'`, odchyłka łączna): stan matematyka 97,7; tauVis 0,08
66,4; tauVis 0,12 71,1; visK 0,08 + tauVis 0,08 67,4; estLong 2 + tauVis 0,08 68,2; errShared 0,5 83,8.

Wynik (`node tools/gra-m3-kalibracja.mjs 3000`, średnia dwóch serii ziaren) [POM], odchyłka łączna 66,6 p.p.
(wcześniej 77 według tabeli wyżej):

| Zestaw | Strzał | Przechwyt | Odbiór | Faul | Aut | Krótkie | Długie | Złe prz. | Jeden-dwa | Wolny |
|---|---|---|---|---|---|---|---|---|---|---|
| Wszyscy 10 | 27,3 [24-30] | 13,5 [9-13] | 41,4 [32-40] | 10,3 [6-9] | 6,9 [4-7] | 79,5 [79-85] | 58,2 [48-57] | 11,9 [8-12] | 2,5 [5-9] | 58,4 [55-70] |
| Wszyscy 12 | 29,3 [27-33] | 15,9 [9-13] | 38,5 [32-40] | 11,0 [6-9] | 5,0 [4-7] | 80,3 [83-88] | 63,2 [52-62] | 9,5 [6-10] | 2,6 [6-10] | 53,4 [55-70] |
| Dobry podający | 34,1 [30-36] | 12,1 [8-11] | 39,8 [33-40] | 10,4 [6-9] | 3,4 [4-7] | 82,4 [86-91] | 67,5 [62-72] | 10,0 [6-9] | 2,5 [8-14] | 58,1 [55-70] |
| Słaby podający | 26,1 [22-28] | 13,8 [11-15] | 41,5 [33-40] | 10,3 [6-9] | 7,8 [4-7] | 78,6 [74-80] | 56,7 [46-54] | 12,2 [8-12] | 2,7 [3-6] | 58,6 [55-70] |
| Dobry obrońca | 18,9 [20-26] | 17,0 [13-17] | 47,8 [40-47] | 11,3 [6-9] | 4,7 [4-7] | 76,8 [77-81] | 54,4 [50-56] | 12,2 [9-12] | 1,8 [4-7] | 52,3 [55-70] |
| Słaba technika | 22,6 [22-27] | 12,2 [9-12] | 47,6 [40-46] | 11,3 [6-9] | 5,9 [4-7] | 75,4 [77-82] | 51,7 [47-54] | 16,2 [12-17] | 2,2 [3-6] | 60,3 [55-70] |
| Strefa | jak wszyscy 10 [25-31, 10-14, 33-41, 80-85, 50-58] | | | | | | | | | |
| Człowiek | 35,6 [30-36] | 9,0 [6-10] | 39,4 [36-44] | 11,4 [6-9] | 4,4 [4-7] | 82,6 [76-82] | 58,3 [50-58] | 10,5 [8-12] | 5,4 [5-9] | 37,0 [25-40] |

RUC 16 kontra 6 („wolny”): strefa +6,3 p.p. [8-10], człowiek +9,8 p.p. [8-10].

Zostaje (do decyzji):
- Dobry podający nadal 82,4 % krótkich wobec 86-91 (słaby 78,6, w celu): różnica 3,8 p.p. Większy wpływ wzroku
  w ocenie i wyborze dał ok. 1 p.p.; reszta zależy od złych przyjęć (ok. 10 %, zależnych od techniki odbiorcy,
  presji i rozrzutu: `dirSkill`, `kOff`) i blokad tuż przy podającym. Następny krok: większe `dirSkill` albo
  „podanie omijające nogę rywala” jako wybór kierunku (krok B).
- Długie przy wszystkich 10: 58,2 % (cel 48-57): `estLong` 2-3 obniżało długie o 1-3 p.p. kosztem przechwytów.
- Faule 10-11 % akcji (krok D), jeden-dwa 2-3 % (podanie zwrotne jako wybór, krok B).
