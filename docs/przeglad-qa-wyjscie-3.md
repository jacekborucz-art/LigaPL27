# Przegląd kontroli jakości 3: wyjście bramkarza na 11-15 m w sam na sam (Dec 8, 2026)

Agent: QA (Opus), diff `silnik-2d...wip-gk-wyjscie-3` (baza 6e3efde, commity 2896179, dad0552, 1eaf3a0, 9b65b44),
tylko odczyt kodu gry, eksperymenty na kopiach z `git archive` poza repozytorium. Poprzedni przegląd:
`docs/przeglad-qa-wyjscie-2.md` (R1-R4). Ocena znawcy: (b) scalić z zastrzeżeniami (punkty Z1-Z4 niżej).

Werdykt: SCALIĆ do `silnik-2d` (TAK). Zmiana kodu to 5 linii (`config.js` 634 `ooSee: 40`, `keeper.js` 229, 232, 800,
817), działa tylko w scenie sam na sam. Gra bez zmian bit w bit, scenariusze M1-M3 bajt w bajt, `sw.js` spójny,
146/146 testów, bez NaN, płynnie (największy skok 3,39 p.p., próg 5). Trzy mutacje z zadania padają na testach.
Warunek QA 2 R1 (test bezwzględny „bramkarz stoi przy strzale”) spełniony. Zastrzeżenia znawcy i nowe ustalenia to
sprawy na M5, nie blokują (gra nie używa `keeper.js`).

## Ustalenia

- Z1 ŚREDNIE (znawca, M5): scena sam na sam nie jest miarą jakości bramkarza, dopóki napastnik jest zastępczy (strzela
  po progu odstępu 5 m albo lobuje z reguły zależnej od atrybutów bramkarza). Odsetki obron 1na1 z tej sceny nie
  służą do strojenia ani do oceny profili.
- Z2 ŚREDNIE (znawca, znane, M5): JNJ 4 / 18 w sam na sam 37,96 / 69,80 % (+31,8 p.p., cel 8-12; przed poprawką
  +21,7). JNJ 1-20: 33,7 -> 74,8 %, płynnie (największy skok 3,39 p.p. przy JNJ 14 -> 15). Przyczyna: reguła lobu czyta
  `kp.setDist` z JNJ (QA 2 R2), a głębiej stojący bramkarz częściej jest w zasięgu tej reguły.
- Z3 NISKIE (znawca, M5): `ooSee` 40 m jest wcześnie wobec oczekiwań znawcy; 35 m daje ten sam wynik. Pomiar
  (2000 scen na punkt, `ooSee` 20-46 m): od 35 m do 46 m wynik identyczny (obrony 51,97 %, głębokość 11,00 m), bo
  starty napastnika w kalibracji są z 31-39 m. Zmiana na 35 m to decyzja M5, nie warunek scalenia.
- Z4 ŚREDNIE (znawca, M5): każdy bramkarz decyduje w tej samej chwili. Kalibracja 2000: decyzja wyjścia przy piłce
  34,2 m we wszystkich profilach; głębokość przy strzale zależy tylko od zasięgu `ooMax` (WYJ, JNJ). UST nie zmienia ani
  chwili, ani głębokości (UST 1-20: 11,00-10,99 m). Wpływ UST na obrony spadł: UST 4 / 18 48,65 / 55,01 % (+6,4 p.p.,
  w QA 2 +11,8), zostaje tylko przez ustawienie w poprzek i reakcję.
- Q8 NISKIE (nowe, M5): przy domyślnym `ooSee` prędkość napastnika (SZY) nie zmienia wyjścia. Pomiar 1000 scen:
  SZY 4 / 10 / 18: głębokość 11,00 / 11,00 / 11,00 m (przy `ooSee` 25: 7,23 / 6,64 / 5,97 m). Przyczyna: decyzja zapada
  w pierwszym kroku (`keeper.js` 823, `ooGo.t` 0,2 s), gdy napastnik jeszcze stoi (odczyt `vA` 0, czyli `ooVMin` 4 m/s),
  a podjęta głębokość tylko rośnie (`stepKeeper` 313, `floor` w `ooExitDepth` 267). Na 40 m to nie szkodzi (bramkarz
  zdąży i stoi), ale wyścig czasu (C2, D2, UST) działa tylko przy późnym rozpoznaniu. Do M5 razem z Z4.
- Q9 NISKIE: WYJ dalej prawie nie zmienia obron (WYJ 1-20: 51,3-53,1 %, największy skok 1,02 p.p.), zmienia głębokość
  9,2 -> 13,0 m. QA 2 R3 bez zmian.
- Q10 INFORMACJA: nowy test „wyjście 11-15 m” ma próg prędkości przy strzale 0,5 m/s (warunek QA 2 R1), a WYJ/JNJ 20
  ma średnio ok. 0,37 m/s; zapas mniejszy niż przy domyślnym profilu, ale mutacja bez hamowania daje 1,76 m/s.

## Punkt 1: gra bez zmian

- `node tools/wzorzec-lokalny.mjs` (worktree gałęzi): obecny, krok1, krok2 zgodne, „Wynik: obecna gra bez zmian (bit
  w bit wobec wzorca)”.
- `keeper.js` nie jest importowany przez kod gry (grep `src`: tylko komentarz w `config.js` 524).
- Scenariusze `ruch-m1`, `pojedynki-m2`, `gra-m3` wygenerowane w kopiach gałęzi i `silnik-2d`: identyczne ze sobą i z
  zapisanymi w repozytorium; `bramkarz-m4-scenariusze.json` z kopii gałęzi identyczny z zapisanym; `node tools/sw-list.cjs`
  w kopii daje `sw.js` identyczny z zapisanym.

## Punkt 2: ścieżka `ooSee`

- `isOneOnOne(bx, by, defenders, goal, maxD = KP.ooDist)` (`keeper.js` 229, 232). Wywołania: 817 (scena sam na sam,
  `seeD`), 864 (luźna piłka, domyślne `ooDist` 25), 1012 (luźna piłka domyślne 25; sam na sam bierze `stats.oneOnOne`
  ustawione w 818-820), testy 207-208 (domyślne). Poza sceną sam na sam nic nie podaje `maxD`.
- `seeD` (800): `Number.isFinite(cfg.ooSee) ? cfg.ooSee : KP.ooSee`. Tekst, NaN, Infinity: domyślne 40.
- `keeperSpot` 203: ułamek `ooFrac` dalej liczony od `KP.ooDist`; przy piłce dalej niż 25 m składnik jest ujemny, więc
  głębokość daje tylko decyzja `ooRun.dep`; bez decyzji (`-Infinity`) wynik 0, czyli zwykłe ustawienie. Bez skoku.
- Commity: 2896179 (wersja robocza z dopiskiem współautora Haiku) i dad0552 mają identyczne zmiany `src/` i `tests/`
  (`git diff 2896179 dad0552 -- src tests` pusty); dad0552 dodaje `sw.js`, opis sceny w `tools/bramkarz-m4.mjs` i
  `bramkarz-m4-scenariusze.json`. Treść poprawna.
- Komentarze po polsku, bez długiej pauzy w dodanym tekście (0 wystąpień), bez przeformatowania.

## Punkt 3: testy (`git diff silnik-2d...wip-gk-wyjscie-3 -- tests/`)

1. 338 (test QA UST, głębokość i bieg przy strzale): dodane `ooSee: KP.ooDist`. Dawna scena bit w bit, progi bez zmian.
   Intencja zachowana (UST jako opóźnienie odczytu w wyścigu czasu); przy domyślnym 40 m UST nie zmienia głębokości (Z4).
2. 701-704 (UST nie bliżej linii): `late = { ooSee: KP.ooDist }`, próg bez zmian. Intencja zachowana.
3. 777 (C2, błąd odczytu prędkości): późne rozpoznanie. Intencja zachowana; przy 40 m mechanizm nie działa (Q8).
4. 792 (D2, SZY napastnika): późne rozpoznanie. Intencja zachowana; przy 40 m SZY bez wpływu (Q8).
5. Nowe 854-878 „wyjście 11-15 m”: decyzja przy piłce ponad 28 m, głębokość przy strzale `ooMax` -0,3/+0,2 m, prędkość
   przy strzale poniżej 0,5 m/s, przeciętny ponad 10,7 m, WYJ/JNJ 20 poniżej 16 m. Próg 0,5 m/s to wartość z QA 2 R1
   (w wersji roboczej rozważano 0,3; WYJ/JNJ 20 ma ok. 0,37). Do przyjęcia (Q10).
6. Nowe 880-889 płynność względem `ooSee` 22-40 m (płycej przy późnym rozpoznaniu, skok poniżej 1,5 m na 2 m). Dobre.
7. Nowe 891-900 bramkarz stoi przy późnym rozpoznaniu, średnio poniżej 0,5 m/s. Zamyka QA 2 R1.

Żaden próg nie został osłabiony; żaden test nie został usunięty. Wcześniejsze cztery testy dalej sprawdzają to samo
na tej samej scenie, nowe pilnują nowej ścieżki.

## Mutacje (kopia z `git archive`, `node --test tests/keeper.m4.test.mjs`, 47 testów)

| mutacja | miejsce | wynik |
|---|---|---|
| ignoruj `ooSee` (`isOneOnOne(vx, vy, [], goal)`) | `keeper.js` 817 | zabita (2 testy „wyjście 11-15 m”, decyzja przy 22,5 m) |
| bez czasu hamowania (`+ vArr / brake` usunięte) | `keeper.js` 286 | zabita (test „bramkarz stoi”, 1,76 m/s) |
| `ooSee: 25` | `config.js` 634 | zabita (2 testy „wyjście 11-15 m”) |

## Punkt 4: poprawność i przypadki skrajne (`edge.mjs`, 1922 sceny i wywołania)

- Atrybuty bramkarza WYJ, UST, JNJ, REF, SZY: 0, 1, 20, `undefined`, NaN, tekst, -50, 1e9; napastnik SZY, PRZ, WYT, DRY:
  0, 1, 20, `undefined`, NaN, 1e6, -10; `cfg.ooSee`: 0, -5, NaN, Infinity, -Infinity, 1e9, '30', 5, 12, 25, 40, 60:
  0 wyjątków, 0 wartości nieskończonych (głębokość, odstęp, pozycja i prędkość bramkarza, siła i odległość strzału,
  decyzja wyjścia). `ooSee` 0 lub ujemne: brak sam na sam, scena kończy się zwykłym strzałem.
- Piłka przy 40 m: start 39,4-40,6 m od bramki, decyzja w 0,2 s przy piłce 38,5-39,7 m, głębokość 11,00 m. Start
  z 50 m: decyzja przy 38,1 m (po wejściu w 40 m z opóźnieniem odczytu). Napastnik przy linii (bramkarz na linii):
  sam na sam bez decyzji wyjścia (`ooGo` brak), głębokość 0,41-0,44 m, bez NaN.
- `ooExitDepth` z bramkarzem na linii, 1 cm przed nią i za nią, `vA` 0, 1e-9, 4, 8, 1e6, Infinity, -Infinity, NaN,
  `undefined`, piłka 0,3-40 m: zawsze liczba albo `-Infinity`.
- Tylko pogłębianie: `stepKeeper` 313 (`d > run.dep`) i `floor: run.dep` (312, 267); test E bez zmian, przechodzi.
- Bez przedwczesnego końca: 2000 scen, żaden strzał z ponad 25 m, najwcześniejszy strzał po 2,8 s.

## Punkt 5: płynność (2000 scen na punkt, starty jak w kalibracji)

| przegląd | obrony 1 -> 20 | największy skok | głębokość |
|---|---|---|---|
| WYJ 1-20 | 52,18 -> 52,41 % | 1,02 p.p. (15 -> 16) | 9,20 -> 13,00 m |
| UST 1-20 | 46,48 -> 55,78 % | 0,83 p.p. (3 -> 4) | 11,00 -> 10,99 m |
| JNJ 1-20 | 33,71 -> 74,75 % | 3,39 p.p. (14 -> 15) | 9,20 -> 13,00 m |
| `ooSee` 20-46 m | 42,65 -> 51,97 % | 3,64 p.p. (20 -> 21) | 4,63 -> 11,00 m, skok do 0,73 m (28 -> 29) |

Bez skoku ponad 5 p.p. Prędkość bramkarza przy strzale w przeglądzie `ooSee`: najwyżej 0,88 m/s przy 20 m, 0,60 przy
30 m, 0 od 33 m.

## Punkt 6: polecenia i wyniki

```
node tools/wzorzec-lokalny.mjs                        -> obecny, krok1, krok2 zgodne; obecna gra bez zmian
node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs \
  tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs   -> tests 146, pass 146, fail 0 (3 min 26 s)
node tools/bramkarz-m4-kalibracja.mjs 2000            -> przeciętny 71,0 [68-72], 1na1 52,6 [40-45]; świetny 1na1
                                                         84,0 [48-54]; słaby 1na1 33,5 [33-38]; III liga 1na1 31,0
                                                         [30-36]; głębokość przy strzale 11,00 / 13,40 / 9,40 / 9,20 m;
                                                         decyzja przy piłce 34,2 m (wszystkie profile); loby 50,5-76,0 %;
                                                         rozstęp świetny - słaby 14,0 [8-10]; odchyłka łączna 51,9
node tools/ruch-m1.mjs, pojedynki-m2.mjs, gra-m3.mjs (kopie gałęzi i silnik-2d)  -> cmp: identyczne
node tools/bramkarz-m4.mjs, node tools/sw-list.cjs (kopia gałęzi)               -> cmp z zapisanymi: identyczne
mutacje (3), sweep.mjs, edge.mjs, szy.mjs (skrypty QA w katalogu tymczasowym)   -> wyniki wyżej
```

## Warunki na M5 (z tego przeglądu, oprócz QA 2 R2-R4, Q3 i Q6)

1. Scena sam na sam nie jest miarą jakości bramkarza, dopóki napastnik jest zastępczy (Z1).
2. Reguła lobu czyta `kp.setDist` (JNJ) i `kp.lobMul`: decyzja napastnika z obserwowalnego stanu; potem ponownie JNJ
   (teraz +31,8 p.p., cel 8-12) (Z2, QA 2 R2).
3. Chwila decyzji wyjścia zależna od bramkarza (UST: czytanie gry, WYJ), z ponowną oceną przy przyspieszającym
   napastniku zamiast jednej decyzji przy stojącym; `ooSee` rozważyć 35 m (Z3, Z4, Q8).
