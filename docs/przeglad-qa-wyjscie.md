# Przegląd kontroli jakości: wyjście bramkarza w sam na sam zależne od czasu (Dec 8, 2026)

Agent: QA (Opus), diff `silnik-2d..wip-gk-wyjscie` (`750c232..410b081`), tylko odczyt kodu gry, eksperymenty na kopiach
z `git archive` poza repozytorium. Plan i decyzje: `docs/plan-bramkarz-wyjscie.md`.

Werdykt: SCALIĆ do `silnik-2d` (TAK), z ustaleniami Q1-Q3 zapisanymi jako warunki na M5. Gra bez zmian bit w bit,
scenariusze M1-M4 bajt w bajt, 133/133 testów, nowa mechanika poprawna, deterministyczna i płynna. Odsetek obron
sam na sam po zmianie zależy jednak prawie wyłącznie od zastępczej reguły lobu, przez co WYJ działa odwrotnie
(Q1), a wpływ UST spadł (Q2). Programista to opisał w dzienniku i w planie; źródło (decyzja napastnika) należy do M5,
a plan zabrania dostrajania liczb pod cele, więc nie blokuję, ale testy WYJ i UST trzeba przywrócić w M5.

## Ustalenia

- Q1 WYSOKIE (do M5, warunek): WYJ obniża obrony sam na sam. Seria 2000 na punkt (starty jak w kalibracji): WYJ 1
  47,4 %, WYJ 4 47,5 %, WYJ 10 45,7 %, WYJ 16 43,7 %, WYJ 18 44,8 %, WYJ 20 45,8 % (niemonotonicznie, dołek przy 16).
  Próba 3000: WYJ 18 44,8 %, WYJ 10 46,3 %, WYJ 4 47,4 %. Przed zmianą (`silnik-2d`): WYJ 4 38,5 %, WYJ 18 44,7 %
  (+6 p.p.). To jest sprzeczne z decyzją architekta z Dec 3, 2026 („WYJ nie obniża obron”). Nowy test
  (`tests/keeper.m4.test.mjs` ok. 503: `Math.abs(w18 - w4) < 5 && Math.abs(w10 - w4) < 5`) dopuszcza odwrócenie
  do 5 p.p., czyli ukrywa ten problem. Przyczyna: reguła lobu (`keeper.js` ok. 957-960, `sig((głębokość - chipDep) /
  chipSoft)`, chipDep 4 m) zależy tylko od głębokości bramkarza; dalsze wyjście (większy zasięg z WYJ) to jeszcze więcej
  lobów. Ocena zmiany testu: uzasadniona tylko tymczasowo, dopóki napastnik jest zastępczy; intencja testu nie jest
  zachowana. Warunek M5: przywrócić kierunek (WYJ 18 broni co najmniej tak często jak WYJ 4, z małą tolerancją).
- Q2 ŚREDNIE (do M5, warunek): wpływ UST w sam na sam spadł z ok. 12,6 p.p. (UST 4 kontra 18, 2000 prób,
  `silnik-2d`: 34,5 % kontra 47,1 %) do ok. 4,0 p.p. (45,1 % kontra 49,1 %); w próbie testu (1500): 45,8 % kontra
  48,3 % (2,5 p.p.). Próg 4 -> 1 p.p. zachowuje kierunek, ale przy tej próbie 1 p.p. jest blisko szumu. Znawca M4 chciał
  większej wagi UST w sam na sam (SHOULD). Warunek M5: próg z powrotem 4 p.p.
- Q3 ŚREDNIE (znane, do M5): zastępcza reguła lobu steruje wynikiem. Loby 97,8-99,9 % we wszystkich profilach
  (kalibracja 2000), więc odsetek obron sam na sam to w praktyce odsetek obronionych lobów: świetny 74,9 % (cel 48-54),
  słaby 30,0 % (cel 33-38), rozstęp profili w sam na sam 45 p.p. (cel ok. 16), rozstęp mieszanki 14,0 p.p. (cel 8-10).
  Szybszy napastnik jest broniony częściej (SZY 20: 50,7 %, SZY 1: 43,1 %, 500 prób), bo bramkarz wychodzi płycej i
  lob jest trudniejszy. Reguła jest opisana jako zastępcza w `config.js` i w dzienniku; liczby nie były dostrajane.
  Nie blokuje scalenia (gra jej nie używa), ale wyniki sam na sam z M4 nie są miarodajne do czasu decyzji napastnika.
- Q4 ŚREDNIE: testy mutacyjne, 17 mutacji na kopii, `tests/keeper.m4.test.mjs`: 10 zabitych, 7 przeżyło:
  - B2 WYJ bez zasięgu i odwagi (`ooWyj` 0, `ooMargWyj` 0): test „głębokość rośnie z WYJ” sprawdza tylko brak spadku
    (`d >= prev - 1e-6`), nie wzrost; trzeba sprawdzić np. WYJ 20 głębiej niż WYJ 1 o co najmniej 0,5 m.
  - C UST bez wpływu na odczyt (`ooReadUst` 0) i C2 bez błędu odczytu w ogóle: brak testu odczytu prędkości z UST.
  - D2 scena podaje stałą prędkość napastnika (`ooRun.vA = 6`): zależność od prędkości jest sprawdzona tylko w
    `ooExitDepth` (mutacja D zabita), nie w scenie; potrzebny test sceny z wolnym i szybkim napastnikiem.
  - H błąd `ooErr` pominięty w wyjściu: brak testu trafności wyjścia z WYJ.
  - L i L2 dobieranie siły lobu (`chipBisN` 0 albo warunek wyłączony): zmiana zachowania sceny bez testu.
  - E cofanie dozwolone (bez `floor`, `run.dep = d`) zabija tylko test UST; test „bez cofania się” jej nie łapie
    (20 ziaren, domyślne atrybuty, pomija pierwsze 0,6 s po decyzji).
  - Zabite: A (brak wyjścia), G (keeperSpot ignoruje `run.dep`), B (WYJ bez wpływu, z `ooErrWyj`), B3 (tylko odwaga,
    zabita przypadkiem przez szum bisekcji), D (ignoruje prędkość w `ooExitDepth`), E, F (zapas 0), J (bez porównania
    czasu), K (strzał przy 9 m), N (zapas 2x).
- Q5 NISKIE: `ooExitDepth` (`keeper.js` ok. 262) traktuje `vA = Infinity` jak 0, czyli najwolniejszego napastnika
  (`ooVMin` 4 m/s, najdalsze wyjście 7,34 m), a `vA = 1e6` daje `-Infinity` (brak wyjścia). Ze sceny nieosiągalne
  (prędkość zawsze skończona), ale niespójne; lepiej `+Infinity` jako brak wyjścia.
- Q6 NISKIE: przy UST 20 bramkarz cofa się po decyzji wyjścia o 0,10-0,11 m w 16 z 400 scen (zmiana kierunku prostej
  przy ruchu piłki); pozostałe profile i napastnicy SZY 1 i 20: 0 cofnięć ponad 5 cm na 400 scen.
- Q7 NISKIE: `tools/bramkarz-m4.mjs` wypisuje „strzał, gdy bramkarz bliżej niż ok. 9 m” (teraz 5 m); znane, w dzienniku.
  Gdy przy `vMax` lob dalej nie dolatuje, `speed = vMax` bez sprawdzenia (rzadkie, bez NaN).

## Sprawdzone i poprawne

- Gra bez zmian: `node tools/wzorzec-lokalny.mjs`: obecny, krok1, krok2 zgodne, „Wynik: obecna gra bez zmian (bit w bit
  wobec wzorca)”. `keeper.js` importują tylko `tools/bramkarz-m4.mjs`, `tools/bramkarz-m4-kalibracja.mjs`,
  `tests/keeper.m4.test.mjs` i `sw.js` (lista plików); zmiany w `config.js` tylko w bloku `ACT.keeper` (nowe stałe
  `ooMarg*`, `ooRead*`, `ooVMin`, `ooGridN`, `ooBisN`, `chipBisN`; zmienione `ooWyj` 0 -> 0,2, `ooShootGap` 9 -> 5);
  żadna z nich nie występuje poza `keeper.js`.
- Scenariusze: `ruch-m1`, `pojedynki-m2`, `gra-m3` wygenerowane ponownie w kopiach `silnik-2d` i `wip-gk-wyjscie`:
  identyczne bajt w bajt ze sobą i z zapisanymi; `bramkarz-m4-scenariusze.json` z kopii gałęzi identyczny z zapisanym.
- Testy: 7 plików, 133/133 (3 min 34 s).
- `ooExitDepth`: porównanie `timeToReachFrom` (sprint, M1) + zapas z czasem napastnika do punktu `setDist` przed punktem;
  zapas 0,4 s minus 0,015 s na punkt WYJ, w granicach 0,1-0,8 s, plus błąd `ooErr` do +-0,4 s, nie mniej niż 0;
  siatka 12 punktów od najdalszego i 8 kroków bisekcji, pętle ograniczone; bez losowania. Pogłębianie tylko w górę
  (`floor: run.dep`, `if (d > run.dep)`). Przypadki skrajne: bramkarz na linii 4,76 m, piłka za bramkarzem `-Infinity`,
  piłka 6 m `-Infinity`, `vA` 0 i ujemne jak 4 m/s, `vA` 1e6 `-Infinity`, stan bramkarza NaN `-Infinity`, bez NaN.
- Sceny: atrybuty 0, 1, 20, `undefined`, NaN, tekst, napastnik SZY 1 i 20: 0 wyników NaN (500 scen na przypadek);
  scena kończy się najpóźniej po `sceneMaxSteps`; 50/50 scen identycznych przy powtórzeniu (pełny JSON). Losowanie:
  dwa nowe `rng.next()` na `ooRead` tylko w scenie sam na sam; inne sceny bez zmiany ciągu losowego.
- Płynność (2000 prób na punkt): WYJ 1-20 największy skok 1,0 p.p., UST 1-20 1,1 p.p. (próg 5 p.p.).
- Mechanika zgodna z planem: głębokość przy strzale przeciętnego 7,93 m (przed 3,4 m), bliżej linii niż 5 m 0,0 %,
  odstęp od piłki 4,23 m (zalecenie znawcy 4-6 m), decyzja przy piłce 22,5 m od linii.
- Zasady kodu: komentarze po polsku, `[SZAC]` przy nowych stałych (`config.js` ok. 620-629, 694-698), brak długiej
  pauzy w nowym tekście, bez przeformatowania istniejącego kodu, `config.js` dalej CRLF (711/711 linii), `keeper.js` LF
  jak wcześniej; `npm run sw` w kopii daje identyczny `sw.js`.

## Polecenia i wyniki

```
node tools/wzorzec-lokalny.mjs                       -> obecny, krok1, krok2: zgodny ze wzorcem
node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs \
  tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs   -> tests 133, pass 133, fail 0
node tools/bramkarz-m4-kalibracja.mjs 2000           -> przeciętny 1na1 45,3 [40-45]; świetny 74,9 [48-54];
                                                        słaby 30,0 [33-38]; III liga 27,5 [30-36]; loby 97,8-99,9 %;
                                                        rozstęp świetny - słaby 14,0 [8-10]; odchyłka łączna 40,9
node tools/ruch-m1.mjs, pojedynki-m2.mjs, gra-m3.mjs  (kopie silnik-2d i gałęzi) -> cmp: identyczne
node tools/bramkarz-m4.mjs (kopia gałęzi)            -> cmp z zapisanym JSON: identyczny
node tools/sw-list.cjs (kopia gałęzi)                -> cmp z sw.js: identyczny
```

Skrypty QA (poza repozytorium): seria WYJ i UST 1-20 z przypadkami skrajnymi, pomiar cofania się, 17 mutacji.

## Warunki na M5 (z tego przeglądu)

1. Decyzja napastnika (strzał, lob, minięcie) zamiast reguły lobu zależnej tylko od głębokości (Q3).
2. Przywrócić test WYJ: WYJ 18 nie broni rzadziej niż WYJ 4 (Q1); próg UST w sam na sam 4 p.p. (Q2).
3. Testy na przeżyłe mutacje: wzrost głębokości z WYJ, odczyt prędkości z UST, prędkość napastnika w scenie,
   błąd `ooErr`, siła lobu, cofanie się dla kilku profili bez pomijania 0,6 s (Q4).
4. `vA = Infinity` jako brak wyjścia (Q5); napis „ok. 9 m” w `tools/bramkarz-m4.mjs` (Q7).
