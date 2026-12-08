# Kalibracja bramkarza, krok M4 (matematyk), Dec 3, 2026

Agent: matematyk, kalibracja (Opus). Worktree `LigaPL27-wt-m4`, gałąź `wip-m4` (HEAD 6a4bbbb), bez commitów.
Zmienione tylko liczby i ich komentarze w `ACT.keeper` (`src/engine/actions/config.js`, CRLF zachowane); `ACT.goal`
i `ACT.goal.shot` sprawdzone, bez zmian; M1, M2, M3 bez zmian. Logika bez zmian; potrzebne zmiany opisane niżej.
Cele z tabeli znawcy (`docs/przeglad-znawca-m4.md`) są [SZAC]; wyniki to [POM] (`node tools/bramkarz-m4-kalibracja.mjs
2000`: seria A ziarna 1-2000, B 100001-102000, wartość = średnia A i B, rozrzut serii do 3,9 p.p.).

## Podsumowanie dla właściciela (prosto)

Bramkarze różnili się za bardzo: świetny bronił prawie 90 % celnych strzałów, a słaby 60 %; teraz świetny broni
ok. 80 %, przeciętny ok. 72 %, słaby ok. 66 %, a bramkarz III ligi ok. 65 %, czyli dużo bliżej prawdziwej piłki.
Atrybuty bramkarza dalej działają we właściwą stronę (lepszy refleks, ustawianie i chwytanie dają więcej obron), ale
mniej skrajnie, a każdy atrybut z osobna ma jeszcze wyraźny wpływ.
Sam na sam było dla przeciętnego bramkarza prawie beznadziejne (25 % obron), teraz to ok. 38 %, a dla świetnego
ok. 60 % zamiast 79 %.
Złapania, odbicia przed siebie i błędy bramkarzy są teraz w zakresach znawcy dla prawie wszystkich profili, a zasłona
przed bramką i mocne strzały w róg działają realnie.
Gra się nie zmieniła i wszystkie 121 testów przechodzą; kilka spraw (sam na sam przy wysokim WYJ, mały wpływ JNJ,
obrony strzałów w róg z bliska) wymaga drobnych zmian logiki, opisanych dla programisty.

## Wyniki przed i po wobec celów [POM]

Komórka: „przed -> po [cel]”. Obrony w % celnych strzałów w mieszance meczowej, sam na sam w % celnych, złapania
i odbicia przed siebie w % dotkniętych piłek, błędy na 100 łatwych strzałów.

| Profil | Obrony | 6-11 m | 11-18 m | 18-30 m | Sam na sam | Złapania | Przed siebie | Błędy / 100 |
|---|---|---|---|---|---|---|---|---|
| Przeciętny (10) | 72,3 -> 71,8 [68-72] | 50,5 -> 50,0 [52-60] | 75,2 -> 74,5 [70-76] | 90,4 -> 90,2 [88-92] | 24,8 -> 38,3 [40-45] | 67,8 -> 61,1 [60-66] | 6,3 -> 9,7 [8-12] | 0,32 -> 0,27 [0,2-0,4] |
| Świetny (16) | 89,9 -> 80,2 [75-79] | 79,8 -> 65,8 [60-68] | 91,4 -> 80,8 [77-82] | 98,2 -> 94,0 [92-95] | 79,2 -> 59,5 [48-54] | 84,1 -> 74,4 [68-74] | 1,6 -> 3,8 [4-6] | 0,04 -> 0,03 [0,05-0,1] |
| Słaby (6) | 60,5 -> 65,8 [63-67] | 37,5 -> 41,7 [45-52] | 63,1 -> 69,1 [64-70] | 80,2 -> 85,5 [85-89] | 13,1 -> 32,9 [33-38] | 55,7 -> 52,1 [52-58] | 12,2 -> 15,9 [15-20] | 1,17 -> 1,00 [0,6-1,0] |
| III liga (5,5) | 58,8 -> 64,7 [60-66] | 35,9 -> 40,7 [42-50] | 61,1 -> 68,1 [62-68] | 78,8 -> 84,3 [83-88] | 12,3 -> 31,9 [30-36] | 54,0 -> 50,7 [50-56] | 12,9 -> 16,9 [16-22] | 1,29 -> 1,12 [1,0-1,5] |

- Odchyłka łączna narzędzia: przed 166,8, po 16,1. Rozstęp świetny - słaby: 29,4 -> 14,4 p.p. (cel znawcy ok. 8-10;
  same przedziały obron w tabeli, 75-79 i 63-67, dopuszczają 8-16 p.p.).
- Cele dodatkowe (`node tools/bramkarz-m4.mjs`, przeciętny, 2000 prób): mocny strzał 28 m/s w róg dolny z 16 m 12,3 %
  [10-20], zasłona 9 m przed bramką 50,1 % [50-60] (bez zasłony 72,5 %, zasłona 16 m 60,6 %), róg dolny z 11 m
  7,9 % [10-25] (poza), róg górny z 11 m 4,5 % [8-20] (poza), błąd CHW/OPA 4 1,7 % [ok. 1] (poza).
- Wpływ pojedynczych atrybutów w mieszance (18 kontra 6 albo 4): REF 76,0 / 70,7, CHW 73,0 / 70,8, UST 73,1 / 72,5;
  ZWI 18 73,9, SKO 18 73,3 (przeciętny 72,5).

## Zmienione stałe (ACT.keeper)

| Stała | Było | Jest | Po co | Odchyłka po cofnięciu tej jednej (2000 prób, z karami testów) |
|---|---|---|---|---|
| `reactRef` | 0.01 | 0.003 | refleks za mocno różnicował profile | +30,1 |
| `diveZwi` | 0.05 | 0.01 | zasięg rzutu za mocno zależał od ZWI | +23,7 |
| `diveSko` | 0.01 | 0.002 | jak wyżej (SKO) | +3,0 |
| `dive0` | 1.9 | 1.85 | poziom obron przy słabszym wpływie atrybutów | +3,2 |
| `tauZwi` | 0.005 | 0.001 | szybkość rzutu za mocno zależała od ZWI | +6,4 |
| `c0` | 1.2 | 0.8 | złapania 67,8 % u przeciętnego (cel 60-66) | +16,5 |
| `cChw` | 0.12 | 0.08 | złapania świetnego 84 % (cel 68-74) | +8,6 |
| `f0` | 0 | 0.3 | odbicia przed siebie 6,3 % u przeciętnego (cel 8-12) | +6,3 |
| `pcChw` | 0.15 | 0.13 | kontrola odbicia, razem z cChw | +2,2 |
| `posErrUst` | 0.05 | 0.03 | błąd ustawienia słabiej zależny od UST; marginesy testu UST 8,2 i 7,6 p.p. | +5,9 |
| `errB` | -5.8 | -6 | błędy słabego 1,17 na 100 (cel 0,6-1,0) | +2,1 |
| `ooShootAt` | 11 | 12.5 | scena sam na sam: strzał z 12,5 m (zastępczo do decyzji strzału w M5); z 11 m sam na sam był wypukły w atrybutach (przeciętny 23 %, świetny 52 %) | +33,7 |
| `ooAim` | 0.7 | 0.63 | scena sam na sam: strzał trochę bliżej środka (0,63 połowy szerokości) | +14,6 |
| `ooFrac0` | 0.3 | 0.36 | przy strzale z 12,5 m bramkarz ma stać dalej od linii niż przy strzale z 25 m (test M4: przy 0,3 średnio 2,83 m, próg 3,03 m) | -1,7 (koszt warunku testu) |

Sprawdzone i bez zmian: `react0`, `tauRef` i `sRef` (zysk poniżej szumu, cofnięte), `rBody`, `s0`, `fChw`, `lag0`,
`lagUst`, `posErr0`, `qUst`, `set0`, `setJnj`, `ooMax0`, `ooWyj`, `ooJnj` (bez wpływu: bramkarz nie dochodzi do tych
granic), `jnjReact`, `spreadJnj`, `spread0`, `closeD` (niżej), `errChw`, `errOpa`, `ACT.goal`, `ACT.goal.shot`.
Bez sztucznych sufitów: tylko współczynniki istniejących wzorów.

Metoda: przeszukiwanie po jednej stałej w pamięci (ok. 1 s na ocenę 4 profili). Pierwsze przeszukiwanie bez
ograniczeń zerowało wpływ atrybutów (`reactRef` 0,002, `tauZwi` 0, `posErrUst` 0,01, `lagUst` 0,005), co łamie
zamierzone testy i sens atrybutów, więc w drugim do celu doliczone kary za warunki testów z zapasem (REF 18 kontra 8
na dwóch strzałach co najmniej 6,5 p.p., UST ostry kąt i sam na sam co najmniej 5,5, CHW w obronach co najmniej 2,5)
i dolne granice wpływu atrybutów. Marginesy końcowe: REF 8,3 i 9,3 p.p. (próg 5), UST 8,2 i 7,6 (próg 4), CHW 2,5
(próg 1,5).

## Weryfikacja (uruchomione Dec 3, 2026)

- `node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs
  tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs`: 121 testów, 121 zaliczonych
  (monotoniczność, płynność REF, CHW, UST, ZWI, SKO, WYJ, JNJ). W trakcie: `ooFrac0` 0,26 łamało test głębokości
  wyjścia w sam na sam (3,90 m przy progu 4,03), a przy `ooShootAt` 12,5 i `ooFrac0` 0,3 średnia głębokość w scenie
  wynosiła 2,83 m przy progu 3,03; poprawione liczbami (`ooFrac0` 0,36), testów nie zmieniałem.
- `npm run sw`: 461 plików.
- `node tools/wzorzec-lokalny.mjs`: „Wynik: obecna gra bez zmian (bit w bit wobec wzorca).”
- `node tools/ruch-m1.mjs`, `node tools/pojedynki-m2.mjs`, `node tools/gra-m3.mjs`: `git diff --stat` scenariuszy
  M1, M2 i M3 pusty.
- `node tools/bramkarz-m4.mjs`: tabele i 8 scenariuszy zapisane (`tools/bramkarz-m4-scenariusze.json`).

## Potrzebne zmiany logiki (do zgody, nie wdrożone)

1. **JNJ prawie nie działa w sam na sam.** Premie JNJ (`jnjReact`, `spreadJnj`) działają tylko przy strzelcu bliżej
   niż `closeD` 9 m od bramkarza, pełne od 5 m (`src/engine/actions/keeper.js`, linie 372-374:
   `const close = clamp01((KP.closeD - L0) / KP.closeSpan);`, gdzie `L0` to odległość bramkarz-strzelec). Przy strzale
   z 12,5 m premia działa tylko częściowo: JNJ 18 kontra 4 to 40,5 wobec 39,1 % (test „JNJ 18 lepszy” przechodzi
   z zapasem 1,4 p.p.). Podniesienie `closeD` do 10,5-13 m daje JNJ +10-25 p.p., ale wypukle (świetny sam na sam
   61-69 %, cel 48-54). Propozycja: w scenie sam na sam (`isOneOnOne`) `close` = 1 bez zależności od odległości,
   z mniejszymi `jnjReact` (ok. 0,004) i `spreadJnj` (ok. 0,015) [SZAC], do kalibracji tym narzędziem po zmianie.
   Dokładny kontekst do wklejenia poda programista po zgodzie (zmiana jednej linii 372).
2. **WYJ obniża obrony w sam na sam** (`node tools/bramkarz-m4.mjs`: przeciętny 38,1 %, WYJ 18 36,5 %, WYJ i JNJ 4
   40,5 %; płynność bez skoków, więc test przechodzi). Wyższe WYJ wysuwa bramkarza dalej i szybciej (`ooWyj`,
   `ooFracWyj`, `setWyj`), a strzał z 12,5 m mija go łatwiej. Realnie dobre wychodzenie skraca kąt i pomaga. Do
   decyzji: przy wysokim WYJ wyjście z hamowaniem i ustawieniem przed strzałem (skrócenie kąta) zamiast dalszego
   wysunięcia, albo strzelec w scenie reaguje na bramkarza (decyzja strzału w M5).
3. **Strzał w róg z bliska broniony za rzadko** (róg dolny z 11 m 7,9 %, z 6 m 1,9 %, cel 10-25 %; róg górny z 11 m
   4,5 %, cel 8-20 %). Krzywa jest monotoniczna (test przechodzi). Podniesienie zasięgu (`rBody`, `dive0`) podnosi
   wszystkie obrony i rozstęp. Do decyzji: osobny zasięg nóg i bloku przy niskich strzałach z bliska albo odczyt
   kierunku strzału przed kopnięciem (JNJ, krok M5).
4. **Rozstęp profili 14,4 p.p. (cel ok. 8-10).** Dalsze zmniejszanie wpływu atrybutów łamie testy REF (18 kontra 8
   ponad 5 p.p.) i UST (ponad 4 p.p.) albo zeruje atrybuty. Świetny (16) ma 80,2 % (cel 75-79), słaby 65,8 % (w celu).
   Do decyzji znawcy: cel 8-10 p.p. kłóci się z celami testów pojedynczych atrybutów, gdy profil zmienia wszystkie
   atrybuty naraz.
5. **Błąd CHW/OPA 4: 1,7 % (cel ok. 1 %)**, słaby (6) 1,0 % w celu. Szansa błędu rośnie wykładniczo przy niskim CHW
   i OPA; mniejsze `errChw` osłabiłoby też test „błąd częściej przy niskim CHW” (pLo ponad 4 razy pMid). Do decyzji:
   nasycenie kary błędu poniżej CHW 6.
6. **Sam na sam przeciętnego 38,3 % (cel 40-45), świetnego 59,5 % (48-54)**: wypukłość w atrybutach (każdy atrybut
   osobno +2-9 p.p., razem +30) pozostaje częściowo; związane z punktami 1 i 2.

## Po zmianach logiki (programista, Dec 3, 2026)

Decyzja architekta: punkty 1, 2 i 5 z listy wyżej; punkt 3 (róg z bliska) w M5, punkt 4 (rozstęp) do sprawdzenia
w kroku B. Skalibrowane liczby matematyka bez zmian poza nowymi i bezpośrednio dotkniętymi (wymienione niżej).

- **JNJ w sam na sam** (`keeper.js` `resolveShot`): czytanie strzelca działa od początku sytuacji sam na sam
  (`ctx.oneOnOne`, scena przekazuje), bez progu `closeD`; przy zwykłym strzale jak dotąd płynnie z bliskości strzelca.
  Blok symetryczny wokół JNJ 10 (słaby JNJ węższy, nie mniej niż -rBody / 2; wcześniej `max(0, ...)` dawało załamanie
  przy 10). Dotknięte stałe: `jnjReact` 0,008 -> 0,003, `spreadJnj` 0,03 -> 0,01.
- **WYJ w sam na sam**: WYJ nie wysuwa dalej (`ooWyj`, `setWyj`, `ooFracWyj` -> 0), tylko zmniejsza błąd oceny
  głębokości wyjścia, losowany raz na scenę (nowe `ooErr0` 0,12, `ooErrWyj` 0,05, granice 0,1-2, najwyżej +-0,4).
  Żeby głębokość miała optimum, scena (zastępczo do decyzji strzału w M5) dostała ryzyko obu stron: napastnik strzela,
  gdy bramkarz jest bliżej niż 9 m od piłki, najpóźniej z 10 m od linii (nowe `ooShootGap` 9, `ooShootAt` 12,5 -> 10,
  obie granice +-1 m), a nad wysuniętym bramkarzem lobuje z szansą sig((głębokość - 4 m) / 0,8 m) (nowe `chipDep`,
  `chipSoft`, `chipAim` 0,4, `chipZ` 2,2 m, `chipV` 12 m/s). Optimum głębokości wypada przy ok. `ooFrac0` 0,36
  (wartość matematyka, bez zmian).
- **Błąd bramkarza**: niedobór CHW i OPA poniżej 10 nasycony, `errSat` x (1 - exp(-niedobór / `errSat`)), nowe
  `errSat` 7; powyżej 10 liniowo jak dotąd (krzywa gładka przy 10, bez progu).
- Testy dopisane w `tests/keeper.m4.test.mjs`: JNJ 18 kontra 4 w sam na sam ponad 8 p.p., WYJ 18 broni sam na sam
  częściej niż WYJ 10 i 4.

Wyniki [POM] (`node tools/bramkarz-m4-kalibracja.mjs 2000`, dwie serie po 2000, odchyłka łączna 16,1 -> 35,8):

| Profil | Obrony | 6-11 m | 11-18 m | 18-30 m | Sam na sam | Złapania | Przed siebie | Błędy / 100 |
|---|---|---|---|---|---|---|---|---|
| Przeciętny (10) | 71,6 [68-72] | 50,2 [52-60] | 73,9 [70-76] | 90,2 [88-92] | 38,5 [40-45] | 59,0 [60-66] | 9,2 [8-12] | 0,33 [0,2-0,4] |
| Świetny (16) | 79,0 [75-79] | 61,3 [60-68] | 81,0 [77-82] | 94,1 [92-95] | 64,3 [48-54] | 72,8 [68-74] | 3,7 [4-6] | 0,03 [0,05-0,1] |
| Słaby (6) | 65,1 [63-67] | 41,5 [45-52] | 67,9 [64-70] | 85,0 [85-89] | 25,7 [33-38] | 50,9 [52-58] | 15,1 [15-20] | 0,79 [0,6-1,0] |
| III liga (5,5) | 64,0 [60-66] | 40,6 [42-50] | 66,5 [62-68] | 84,1 [83-88] | 24,5 [30-36] | 49,7 [50-56] | 16,3 [16-22] | 0,84 [1,0-1,5] |

- Sam na sam (`node tools/bramkarz-m4.mjs`, 2000 prób): przeciętny 38,0 %, WYJ 18 43,6 %, JNJ 18 44,9 %, WYJ i JNJ 18
  48,0 %, WYJ i JNJ 4 31,8 %.
- Błąd na łatwym strzale (sucho / deszcz): CHW/OPA 4 0,9 / 1,8 %, przeciętny 0,3 / 0,5 %, CHW/OPA 18 0,0 / 0,0 %.
- Wzrost odchyłki łącznej to prawie w całości sam na sam: teraz JNJ, WYJ i UST razem pomagają, więc rozstęp profili
  w sam na sam jest duży (świetny 64,3, słaby 25,7 %). Do ponownej kalibracji liczbami (matematyk): mniejsze nachylenia
  `jnjReact`, `spreadJnj`, `ooErrWyj`, `posErrUst` w sam na sam przy zachowaniu testów kierunku.

## Po poprawkach z przeglądu QA (programista, Dec 3, 2026)

Poprawki W1-W4 i niskie z `docs/przeglad-qa-m4.md` (luźna piłka i linia bramkowa, tor przy zbyt wysokim celu, rozrzut
jako obrót kierunku, odbicie od obramowania z kąta toru, testy mutacji) bez zmiany skalibrowanych liczb.
`node tools/bramkarz-m4-kalibracja.mjs 2000`: odchyłka łączna 35,8 -> 35,9 (w granicach szumu), przeciętny obrony 71,0 %,
sam na sam 39,7 %, rozstęp świetny - słaby 14,0 p.p. Wyniki nie uciekły, korekty stałych niepotrzebne.
