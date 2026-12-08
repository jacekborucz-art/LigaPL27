# Przegląd kontroli jakości 2: poprawki wyjścia bramkarza w sam na sam (Dec 8, 2026)

Agent: QA (Opus), diff `silnik-2d..wip-gk-wyjscie-2` (`5a39c60..04ca47e`), tylko odczyt kodu gry, eksperymenty na
kopiach z `git archive` poza repozytorium. Poprzedni przegląd: `docs/przeglad-qa-wyjscie.md` (Q1-Q7).

Werdykt: SCALIĆ do `silnik-2d` (TAK). Warunki Q1 i Q2 z poprzedniego przeglądu spełnione w niezależnym pomiarze
(5000 scen na punkt): WYJ nie obniża obron, UST 18 broni o 11,8 p.p. częściej niż UST 4. Gra bez zmian bit w bit,
scenariusze M1-M3 bajt w bajt, `sw.js` spójny, 143/143 testów, bez NaN, płynnie. Dwie mutacje głównych mechanizmów
poprawki przeżywają testy (R1), a reguła lobu wciąż bierze atrybuty bramkarza do decyzji napastnika (R2); obie sprawy
to warunki na M5, nie blokują (gra nie używa sceny sam na sam, reguła lobu jest opisana jako zastępcza).

## Ustalenia

- R1 ŚREDNIE (warunek M5): czas hamowania w `ooExitDepth` (`keeper.js` 270-286) nie jest chroniony testem. Mutacja
  „bez hamowania” (`+ vArr / brake` usunięte, 285) przeżywa wszystkie 44 testy `keeper.m4`. Wpływ mutacji (3000 scen):
  WYJ 4 / 10 / 18 / 20 = 51,9 / 51,4 / 51,0 / 51,5 % (WYJ 18 - WYJ 4 = -0,87 p.p., test dopuszcza -1), prędkość
  bramkarza przy strzale (domyślny) 1,80 m/s zamiast 0,20 m/s; test „UST 18 stoi” (`u18.v < 0.5 * u4.v`) przechodzi,
  bo sprawdza tylko stosunek (0,67 kontra 2,66 m/s). Mutacja „lob bez lobMul” (980) też przeżywa (WYJ 4 / 18 / 20 =
  52,9 / 52,8 / 52,1 %). Dopiero obie razem pada test WYJ (WYJ 18 - WYJ 4 = -1,34 p.p.). Kierunek WYJ trzymają więc
  dwa mechanizmy po ok. 1 p.p. każdy, a test z tolerancją 1 p.p. przy 3000 scenach jest na granicy szumu. Do M5: test
  „bramkarz przy strzale stoi” w wartościach bezwzględnych (np. średnia prędkość domyślnego bramkarza przy strzale
  poniżej 0,5 m/s, teraz 0,20, mutacja 1,80); składnik `v0` (283) prawie bez znaczenia (mutacja `v0 = 0`: 0,16 kontra
  0,14 m/s, obrony bez zmiany), też bez testu.
- R2 ŚREDNIE (warunek M5, razem z Q3): nowa reguła lobu (`keeper.js` 978-980) nie dodaje liczb i nie jest dostrojona
  pod cel, ale decyzja napastnika czyta atrybuty bramkarza, a nie to, co widać na boisku:
  - drugi czynnik `sig((setDist - odstęp) / chipSoft)`: odstęp przy strzale wynika z progu strzału (`ooShootGap` 5 m
    z rozrzutem) i jest prawie stały (4,33-4,60 m we wszystkich profilach, 1000 scen), a `setDist` zależy tylko od JNJ
    (5,60 m przy JNJ 4, 4,20 m przy JNJ 18). Czynnik to w praktyce mnożnik z JNJ (ok. 0,81 kontra 0,45): JNJ 4 loby
    75,6 %, JNJ 18 45,3 %, obrony 43,9 kontra 65,0 % (+21,1 p.p., cel architekta 8-12). To jest źródło nadmiaru JNJ.
  - `depK x lobMul`: głębszy bramkarz z wysokim WYJ jest lobowany rzadziej (WYJ 20: głębokość 7,60 m, loby 56,2 %;
    WYJ 1: 6,13 m, 63,1 %), czyli odwrotnie niż fizyka lobu; napastnik „wie”, że bramkarz dobrze wychodzi. Trudność
    przelobowania dobrego bramkarza powinna wynikać z jego reakcji na lob, nie z prawdopodobieństwa decyzji strzelca.
  - Brak NaN: `lobMul` i `setDist` są ograniczone (`clampNum`), odstęp liczony z pozycji skończonych; sprawdzone niżej.
  Do M5: decyzja napastnika (strzał, lob, minięcie) z obserwowalnego stanu (głębokość, odstęp, ruch bramkarza do
  przodu), bez `kp.lobMul` i `kp.setDist`.
- R3 NISKIE (do M5): WYJ prawie nie zmienia obron (WYJ 1-20: 52,7-54,0 %, WYJ 18 - WYJ 4 = +0,6 p.p., 5000 scen).
  Warunek Q1 („nie broni rzadziej”) spełniony; pierwotna decyzja architekta z Dec 3, 2026 mówiła o +1-2 p.p.
- R4 NISKIE (znane, do M5): kalibracja M4 3000: odchyłka łączna 52,7 (przed poprawką 40,9); 1na1 przeciętny 52,3 %
  [40-45], świetny 81,0 % [48-54], słaby 32,5 % [33-38], III liga 30,6 % [30-36]; rozstęp 1na1 świetny - słaby
  48,5 p.p. (cel ok. 16). Nie dostrajać przed decyzją napastnika w M5 (zgodnie z planem). Q6 (UST 20 cofa się o ok.
  0,11 m) dalej, test E toleruje 0,15 m.

## Pomiar Q1 i Q2 (własny skrypt, starty jak w kalibracji, ziarna 1-5000)

| profil | gałąź: obrony % | gałąź: loby % | `silnik-2d`: obrony % | `silnik-2d`: loby % |
|---|---|---|---|---|
| WYJ 1 | 53,06 | 63,1 | 47,77 | 98,3 |
| WYJ 4 | 53,30 | 63,4 | 47,33 | 98,7 |
| WYJ 10 | 53,45 | 64,7 | 46,52 | 99,3 |
| WYJ 18 | 53,93 | 58,8 | 45,18 | 99,7 |
| WYJ 20 | 53,47 | 56,2 | 46,10 | 99,8 |
| UST 1 | 45,47 | 66,5 | 45,80 | 98,6 |
| UST 4 | 47,82 | 65,3 | 45,16 | 99,0 |
| UST 10 | 53,45 | 64,7 | 46,52 | 99,3 |
| UST 18 | 59,65 | 61,5 | 49,61 | 99,5 |
| UST 20 | 60,77 | 61,1 | 50,33 | 99,6 |

WYJ: bez spadku (WYJ 18 +0,6 p.p., WYJ 20 +0,2 p.p. wobec WYJ 4; na `silnik-2d` -2,2 p.p.). UST 18 - UST 4: +11,8 p.p.
(na `silnik-2d` +4,5). Mechanizm, nie liczba: hamowanie to fizyka zatrzymania (decel x arriveK jak w `stepMotion`),
reguła lobu używa tylko istniejących stałych (`chipDep`, `chipSoft`, `lobMul`, `setDist`); zastrzeżenia w R1 i R2.

## Testy: zmienione asercje (`git diff silnik-2d..wip-gk-wyjscie-2 -- tests/`)

1. `keeper.m4.test.mjs` 264: UST w sam na sam `o18 > o4 + 1` -> `o18 > o4 + 4`. Zaostrzenie, przywrócony pierwotny
   próg (Q2). Intencja zachowana.
2. 347-348: `oo({UST:18}).d > oo({UST:4}).d + 0.3` -> `u18.d >= u4.d` oraz `u18.v < 0.5 * u4.v`. Pierwotna intencja:
   krótsze opóźnienie odczytu (UST) to bramkarz, który nadąża za piłką. Głębokość osłabiona do „nie bliżej” (różnica
   teraz ok. 0,15 m, bo każdy bramkarz musi stanąć: fizycznie uzasadnione), nadążanie sprawdzane przez bieg przy
   strzale. Intencja zachowana: mutacja „lag bez UST” pada na tym teście i na teście UST 264. Słabość: tylko stosunek
   prędkości (R1).
3. 698: `ooExit({UST:18}).dep > ooExit({UST:4}).dep + 0.2` -> `>=`. Osłabienie do braku spadku; to samo uzasadnienie co
   w 2, kierunek UST pilnują 2 i 1. Do przyjęcia.
4. 507-524: `Math.abs(w18 - w4) < 5 && Math.abs(w10 - w4) < 5` -> osobny test, 3000 scen, `w18 >= w4 - 1`,
   `w10 >= w4 - 1`, `w18 >= w10 - 1`. Zaostrzenie, intencja decyzji architekta (WYJ nie obniża obron) przywrócona;
   tolerancja 1 p.p. na granicy szumu (R1).
5. Nowe testy: Q5 (`vA` nieskończone), B2, C, C2, D2, H, L, L2, E (734-841). Każdy zabija swoją mutację z Q4; E ma
   tolerancję 0,15 m (Q6). Dodana stała `GL_VMAX` (32). Bez usuniętych testów.

## Mutacje (kopia z `git archive`, `node --test tests/keeper.m4.test.mjs`, 44 testy)

| mutacja | miejsce | wynik |
|---|---|---|
| bez czasu hamowania w `ooExitDepth` | 285 | PRZEŻYŁA (R1) |
| `v0 = 0` (bez prędkości bramkarza w hamowaniu) | 283 | PRZEŻYŁA (R1, wpływ znikomy) |
| reguła lobu bez WYJ w `lobMul` | 980 | PRZEŻYŁA (R1, R2) |
| reguła lobu bez `lobMul` | 980 | PRZEŻYŁA (R1, R2) |
| hamowanie i `lobMul` razem | 285, 980 | zabita (test WYJ) |
| reguła lobu bez czynnika `setDist` | 980 | zabita (test WYJ) |
| `ooErr` pominięty | 261 | zabita (H) |
| stała prędkość napastnika w scenie (`vA = 6`) | 807 | zabita (C2, D2) |
| odczyt bez błędu (`1 + ooRead` usunięte) | 807 | zabita (C2) |
| stała prędkość w `ooExitDepth` (`v = 6`) | 265 | zabita (C2, D2, test wyjścia, Q5) |
| `vA = Infinity` jak najwolniejszy (bez 264) | 264 | zabita (Q5) |
| zamiana gałęzi połowienia siły lobu | 989 | zabita (L) |
| siła lobu zawsze `vMax` | 990 | zabita (L) |
| `lag` bez UST | 95 | zabita (QA UST, UST) |

## Sprawdzone i poprawne

- Gra bez zmian: `node tools/wzorzec-lokalny.mjs` (worktree gałęzi): obecny, krok1, krok2 zgodne, „Wynik: obecna gra
  bez zmian (bit w bit wobec wzorca)”.
- Scenariusze: `ruch-m1`, `pojedynki-m2`, `gra-m3` wygenerowane w kopiach gałęzi i `silnik-2d`: identyczne ze sobą i z
  zapisanymi; `bramkarz-m4-scenariusze.json` z kopii gałęzi identyczny z zapisanym na gałęzi; `node tools/sw-list.cjs`
  w kopii daje `sw.js` identyczny z zapisanym.
- Testy: 7 plików, 143/143 (3 min 16 s).
- NaN i przypadki skrajne (2850 scen): atrybuty bramkarza 0, 1, 20, `undefined`, NaN, tekst, -50, 1e9; napastnik
  SZY, PRZ, WYT 0, 1, 20, `undefined`, NaN, 1e6, -10; napastnik przy linii bramkowej (bramkarz na linii), w polu
  bramkowym, z 40 m, z boku: 0 wyjątków, 0 wartości nieskończonych w głębokości, odstępie, prędkości bramkarza, sile
  lobu, decyzji wyjścia. `ooExitDepth`: bramkarz na linii i 1 cm przed nią, prędkość bramkarza -1e6 i NaN/Infinity,
  `vA` 0, 1e-9, 4, 8, 50, 1e6, Infinity, -Infinity, NaN, `undefined`, atrybuty 0/1/20: zawsze liczba albo `-Infinity`.
  `-Infinity` i NaN jak najwolniejszy napastnik (`ooVMin`), spójnie z testem Q5.
- Płynność (2000 scen na punkt): WYJ 1-20 największy skok 0,62 p.p., UST 1-20 1,88 p.p., JNJ 1-20 2,43 p.p. (próg 5).
- Zasady kodu: komentarze po polsku, bez długiej pauzy w nowym tekście, bez przeformatowania, `config.js` dalej CRLF
  (712/712 linii), zmiany tylko w `keeper.js`, bloku `ACT.keeper` (komentarz), testach, narzędziu M4, `sw.js`, docs.

## Polecenia i wyniki

```
node tools/wzorzec-lokalny.mjs                        -> obecny, krok1, krok2 zgodne; obecna gra bez zmian
node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs \
  tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs   -> tests 143, pass 143, fail 0
node tools/bramkarz-m4-kalibracja.mjs 3000            -> przeciętny 70,9 [68-72], 1na1 52,3 [40-45]; świetny 1na1
                                                         81,0 [48-54]; słaby 1na1 32,5 [33-38]; loby 46-73 %;
                                                         rozstęp świetny - słaby 14,2 [8-10]; odchyłka łączna 52,7
node tools/ruch-m1.mjs, pojedynki-m2.mjs, gra-m3.mjs (kopie gałęzi i silnik-2d)  -> cmp: identyczne
node tools/bramkarz-m4.mjs, node tools/sw-list.cjs (kopia gałęzi)               -> cmp z zapisanymi: identyczne
```

## Warunki na M5 (z tego przeglądu, oprócz Q3 i Q6)

1. Test bezwzględny „bramkarz przy strzale stoi” dla domyślnego profilu (zabija mutację bez hamowania) (R1).
2. Decyzja napastnika z obserwowalnego stanu, bez `kp.lobMul` i `kp.setDist`; potem ponownie wpływ JNJ (teraz +21 p.p.,
   cel 8-12) i WYJ (teraz ok. 0, decyzja Dec 3: +1-2 p.p.) (R2, R3).
3. Kalibracja 1na1 profili (świetny 81 % kontra 48-54 %) dopiero po punkcie 2, bez dostrajania liczb pod cele (R4).
