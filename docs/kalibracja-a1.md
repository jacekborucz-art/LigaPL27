# Kalibracja cienia ataku pozycyjnego (krok A.1)

Stan Dec 1, 2026, worktree `LigaPL27-wt-a1`, gałąź `wip-a1`. Agent: Matematyk, kalibracja.
Liczby z pomiaru oznaczone [POM], szacunki [SZAC].

## Streszczenie (prosto)

Cień liczy ten sam atak pozycyjny co dzisiejsza gra, ale podanie po podaniu, i przed kalibracją kończył się strzałem
tylko w 16 % ataków, a dzisiejsza gra w 43 %. Po zmianie kilku liczb (szanse podań i prowadzenia, siła umiejętności
w pojedynku, krzywa xG z odległości, ostrożność przy stracie) cień oddaje strzał w 44 % ataków, przy podobnej jakości
strzałów (xG 0,127 wobec 0,116 dziś) i podobnej zależności od siły drużyn. Spalone też są blisko dzisiejszych.
Rożnych cień daje nadal za mało (4 % zamiast 19 %), a strzelają prawie tylko napastnicy i ofensywni pomocnicy, bo
obecna logika cienia nie pozwala skrzydłowym zejść do środka ani dobrze dośrodkować. Tych dwóch rzeczy nie da się
naprawić samymi liczbami: potrzebna jest mała zmiana logiki (opis niżej), zanim krok A.2 zastąpi dzisiejszy rzut.

## Metoda

- Narzędzie `tools/akcje-a1-kalibracja.mjs` (nowe, tylko czyta silnik). Mecze AI-AI z `generateWorld(7)`: kluby
  ze wszystkich czterech poziomów (po kolei 1, 2, 3, 4), w 85 % para z tej samej ligi, w 15 % z ligą niżej (puchar);
  losowe formacje (połowa domyślna z `createTactics`) i losowe instrukcje drużynowe; sędzia, frekwencja losowe.
  `setActions({ on: true, shadowPoz: true })`, `ctx.actions: true`, 8 wątków (`worker_threads`).
- Para „dziś wobec cienia” na tej samej sytuacji: dwie sondy `registerPhase` (przed i po fazie `action`), które nic
  nie losują i nic nie zapisują w meczu. Gdy cień dopisał ciąg, sonda bierze z tej samej minuty:
  - dzisiejszy skutek ze zdarzeń fazy akcji: strzał rodzaju POZ (z xG zdarzenia i pozycją strzelca), błąd obrony
    (`defError`), rożny, spalony, w innym razie strata (z protestem o karnego);
  - dzisiejszą szansę przełamania analitycznie: `sig(K.brkBase.POZ + K.kBreak x delta + A.P.brk + matchupBrk(A, D, 'POZ') + M.mx.brk.POZ)`.
- Czułość: regresja logistyczna „strzał tak/nie” na `delta` (nachylenie w logitach na 1 pkt) oraz nachylenie
  log(xG na ciąg) na `delta` (10 przedziałów). Dziś z definicji `K.kBreak` = 0,15 w logicie przełamania.
- Szukanie: losowe przeszukiwanie wokół najlepszego punktu (600 meczów na próbę, te same mecze w każdej próbie),
  stałe nadpisywane tylko w pamięci (`--act`), funkcja straty z udziału strzałów, xG na strzał, obu nachyleń
  i spalonych. Zakresy ograniczone do wiarygodnych (np. strzał w ostatniej akcji najwyżej z 36 m). Potem
  zaokrąglenie i ograniczenie do najmniejszego zestawu zmian, sprawdzenie na 1000, wynik końcowy na 3000 meczach.
- Bez sufitów i bez sterowania wynikiem (zasada 9): zmienione są tylko stałe mechaniki w `ACT`.

## Wyniki: dziś wobec cienia, przed i po (3000 meczów, 50 038 ciągów POZ) [POM]

`delta`: p10 -1,96, mediana -0,36, p90 1,26, odchylenie 1,34. Ciągi POZ z cieniem: 16,7 na mecz (akcje POZ
z rzutem karnym na początku nie mają cienia).

| Miara | Dziś | Cień przed | Cień po |
|---|---|---|---|
| Strzał na ciąg | 43,0 % (analitycznie 43,0 %) | 16,2 % | 44,1 % |
| Błąd obrony ze strzałem (dziś, poza przełamaniem) | 0,1 % | - | - |
| Rożny | 19,2 % | 2,0 % | 3,6 % |
| Spalony | 4,1 % | 6,8 % | 3,8 % |
| Strata | 33,7 % | 74,9 % | 48,3 % |
| Protest o karnego | 0,2 % | 0,1 % | 0,2 % |
| xG na strzał | 0,116 | 0,162 | 0,127 |
| xG na ciąg | 0,050 | 0,026 | 0,056 |
| Nachylenie logitu strzału na 1 pkt `delta` | 0,179 (z definicji 0,15) | 0,111 | 0,136 |
| Nachylenie log(xG na ciąg) na 1 pkt `delta` | 0,087 | 0,134 | 0,120 |
| xG strzału <0,085 / 0,085-0,235 / >=0,235 | 62,6 / 27,5 / 9,9 % | 45,9 / 27,2 / 26,9 % | 56,2 / 24,4 / 19,4 % |
| Odległość strzału p10 / p50 / p90 | - | 9,0 / 18,7 / 32,0 m | 6,0 / 16,6 / 31,4 m |
| Wygaśnięcie ciągu bez strzału | - | 4,0 % | 4,8 % |
| Czas meczu, Lech-Legia 200 meczów | 7,4 ms | nie mierzono | 8,5 ms z cieniem |

Strzał na ciąg w kwintylach `delta` (dziś / cień po): 35,1 / 36,9 %, 40,5 / 42,0 %, 42,6 / 44,6 %, 45,2 / 46,8 %,
51,3 / 50,1 %. Poziomy lig (dziś / cień po): 1-1 43,9 / 44,4 %, 2-2 43,3 / 43,7 %, 3-3 41,0 / 43,2 %, 4-4 42,6 / 44,1 %.

Strzelcy (udział strzałów, w nawiasie udział xG):

| Pozycja | Dziś | Cień przed | Cień po |
|---|---|---|---|
| NAP | 40,2 % (39,9 %) | 57,5 % (59,6 %) | 53,8 % (57,3 %) |
| BP | 20,6 % (21,1 %) | 5,2 % (0,6 %) | 10,4 % (0,9 %) |
| OP | 10,3 % (10,2 %) | 29,7 % (38,3 %) | 27,6 % (40,5 %) |
| ŚP | 8,1 % (8,2 %) | 5,0 % (1,2 %) | 5,0 % (1,1 %) |
| BO | 5,8 % | 0 % | 0 % |
| ŚO | 5,3 % | 0 % | 0 % |
| DP | 5,0 % | 1,4 % | 1,1 % |
| SN | 3,5 % | 1,2 % | 2,0 % |
| WB | 1,3 % | 0 % | 0,1 % |

Rodzaje strzałów cienia po: z gry 63,3 %, po prostopadłym 36,6 %, głową 0,1 % (przed: 78,9 / 20,7 / 0,4 %).

Długość ciągu (akcje, z akcją startową): przed 2: 36,5 %, 3: 23,0 %, 4: 14,5 %, 5: 13,6 %, 6: 12,4 % (mediana 3);
po 2: 16,9 %, 3: 15,3 %, 4: 12,3 %, 5: 16,1 %, 6: 39,3 % (mediana 5). Podania w ciągu bez podania startowego:
przed mediana 2 (średnio 1,88), po mediana 3 (średnio 2,54); z podaniem startowym (akcja B) mediana 4.

Mieszanka akcji po: krótkie 29,4 %, prostopadłe 29,4 %, długie 14,8 %, strzał 12,7 %, prowadzenie 9,9 %,
drybling 3,8 %, dośrodkowanie 0,1 %. Skuteczność po: krótkie 87 %, długie 80 %, prostopadłe 79 %, prowadzenie 92 %,
drybling 70 %, dośrodkowanie 16 % (przed: 77 / 48 / 43 / 87 / 49 / 17 %).

Kontrola na parze Lech-Legia (`node tools/akcje-kalibracja.mjs 200`, po zmianie) [POM]: strzały na ciąg 0,498,
xG na strzał 0,162, udział xG: OP 57,9 %, NAP 37,6 %. Wyżej niż średnia z wielu par: przy domyślnej formacji z OP
cień kieruje grę przez środek i strzela bliżej (zależność od formacji, patrz luki).

## Zmienione stałe `ACT` (`src/engine/actions/config.js`)

| Stała | Było | Jest | Po co |
|---|---|---|---|
| `c` | 0.11 | 0.24 | czułość na różnicę umiejętności; przy wysokich szansach akcji (0,8-0,9) potrzebne większe `c`, żeby ciąg miał czułość na siłę jak dzisiejsze przełamanie |
| `b.short` | 2.2 | 3.0 | krótkie podanie w środkowej tercji udawało się w 77 %, za mało |
| `b.long` | 1.2 | 2.8 | długie i prostopadłe w 43-48 %, za mało |
| `b.carry` | 2.0 | 2.6 | prowadzenie |
| `b.dribble` | 0.3 | 1.0 | drybling 49 % -> 70 % |
| `riskK` | 1 | 15 | ryzyko straty było bez znaczenia (zagrożenie rywala 0,005-0,07), zawodnik nie wolał strzału od dalszego podawania |
| `shotMaxLast` | 35 | 36 | strzał w ostatniej dozwolonej akcji (mniej wygaśnięć) |
| `xg0` | 1.1 | 0.85 | krzywa xG z odległości: 6 m 0,35, 11 m 0,16, 16 m 0,08, 20 m 0,04 |
| `xgDist` | 0.12 | 0.15 | jak wyżej |
| `xgThrough` | 1.25 | 1.0 | strzał po prostopadłym i tak pada z bliska; premia dawała za dużo wielkich sytuacji |
| `offsideShare` | 0.3 | 0.2 | spalone 6,8 % -> 3,8 % (dziś 4,1 %) |

Poza tym zaktualizowane liczby w komentarzach tych stałych i jedna linia komentarza o kalibracji. Inne pliki gry
bez zmian. Plik `sw.js` wymaga `npm run sw` (skrót `config.js`), patrz weryfikacja.

## Weryfikacja (uruchomione Dec 1, 2026, po zmianie)

- `node tools/wzorzec-lokalny.mjs`: obecny, krok1, krok2 zgodne ze wzorcem, „Wynik: obecna gra bez zmian (bit w bit
  wobec wzorca)”.
- `node --test tests/actions.off.test.mjs tests/actions.shadow.test.mjs tests/core.test.mjs`: 22 testy, 21 przechodzi,
  1 nie: „Tryb offline: skróty plików w sw.js zgadzają się z zawartością” z listą `['./src/engine/actions/config.js']`.
  To skutek zmiany pliku: architekt musi uruchomić `npm run sw` (zmienia `sw.js`, czego agent nie mógł zrobić).
- `node tools/akcje-kalibracja.mjs 200`: skrót meczu identyczny w 200 z 200 meczów, metryki ZGODNE, czas meczu
  7,4 ms bez cienia, 8,5 ms z cieniem.

## Luki i potrzebne zmiany logiki (dla programisty)

1. **Rożne (19,2 % dziś, 3,6 % w cieniu).** W `chain.js` rożny powstaje tylko po nieudanym dośrodkowaniu albo akcji
   z celem `o.tx >= CORNER_FROM`, a `CORNER_FROM` to stała w `chain.js` = pas 6 (87,5 m). Nawet `cornerShare` = 1
   daje najwyżej ok. 9,5 % [POM, 400 meczów, próba z wyższymi `b`, bez innych zmian]. Pomiar po zmianach: 28,4 % ciągów kończy się nieudaną
   akcją przy piłce w tercji ataku (ax >= 70 m), tylko 5,7 % w pasie 6 [POM]. Propozycja: przenieść próg do `ACT`
   (np. `cornerFrom: 70`) i sprawdzać piłkę albo cel w tercji ataku; wtedy `cornerShare` ok. 0,6-0,65 dałoby ok.
   17-18 % rożnych i stratę ok. 30-31 % [SZAC], blisko dziś. Bez tego A.2 zabierze ok. 2,9 rożnego na mecz
   ((19,2 % - 3,6 %) x 18,6 akcji POZ) i gole ze stałych fragmentów.
2. **Dośrodkowania prawie nie istnieją (0,1 % akcji, 0,1 % strzałów głową).** Zysk dośrodkowania to xG główki
   x p (dojście x pojedynek w powietrzu, ok. 0,15), a zysk podania to zagrożenie sektora (pitch.js: pas 5 0,14,
   pas 6 do 0,29), które jest większe niż xG strzału z tego miejsca. Do tego warunek: piłka w korytarzu skrzydłowym
   i ax >= 70 m, a skrzydłowi stoją najwyżej na linii spalonego minus 1 m (ok. 72 m), prowadzą piłkę tylko prosto.
   Potrzebne: zysk dośrodkowania liczony jak przy podaniu (zagrożenie punktu docelowego) albo z wartością drugiej
   piłki; cele z rozdz. 3.2 (bliższy, dalszy słupek, wycofanie); prowadzenie wzdłuż skrzydła do pasa 5-6.
3. **Strzelcy: skrzydłowi, środkowi pomocnicy i obrońcy prawie nie strzelają.** Prowadzenie i drybling idą tylko
   prosto (`by` bez zmian), więc skrzydłowy nie schodzi do środka i strzela z ostrego kąta (BP: 10,4 % strzałów, 0,9 %
   xG). ŚO, BO nie biorą udziału w ataku pozycyjnym (główki ŚO dziś także w POZ przez wagę `SHOOT_W` i nagłówek 3x;
   w cieniu nie ma ich wcale). Strzały z dystansu ŚP są rzadkie, bo strzał z 20-28 m ma xG 0,02-0,05, a podanie
   do pasa 5 daje zysk 0,14 x p. Potrzebne: opcja prowadzenia lub dryblingu po skosie do środka (dwa kierunki),
   wejście obrońców przy stałym ataku (dośrodkowania), a docelowo tabela zagrożenia w skali xG (krok B).
   `riskK` = 15 to częściowe obejście tego problemu w liczbach.
4. **Za dużo strzałów z bliska (p10 6 m; xG >= 0,235 w 19,4 % strzałów, dziś 9,9 %).** Strzał po prostopadłym pada
   w punkcie 6 m za linią obrony bez reakcji bramkarza i obrońców (presja liczona z pozycji bloku). Potrzebne: presja
   lub wyjście bramkarza w punkcie strzału po prostopadłym (np. WYJ bramkarza, cofający się obrońca), albo
   `runAhead` zależny od wysokości linii. Średnie xG na strzał jest przez to o 9 % wyżej niż dziś.
5. **Czułość na siłę: składniki taktyczne nie trafiają do cienia.** Dzisiejsze przełamanie zawiera `A.P.brk`,
   kontry taktyczne `matchupBrk`, murawę `M.mx.brk.POZ` i obronę `D.P.D`, stan meczu i okrzyk w `delta`. Cień widzi
   tylko atrybuty efektywne. Nachylenie logitu strzału 0,136 wobec 0,179 dziś (0,15 samo `kBreak`), ale xG na ciąg
   rośnie z siłą mocniej niż dziś (0,120 wobec 0,087), więc łączna czułość goli jest podobna lub większa [POM].
   Przed A.2 trzeba rozstrzygnąć, jak te kanały wchodzą do ciągu (rozdz. 3.4: np. dodatek do logitu każdej akcji
   albo do wyboru opcji), inaczej instrukcje i kontry taktyczne przestaną działać na atak pozycyjny.
6. **Długość ciągu dotyka limitu.** 39,3 % ciągów ma 6 akcji (`chainLen` = [2, 6]). Do sprawdzenia w A.2:
   `chainLen` [2, 8] i ponowna kalibracja (test `actions.shadow` czyta granice z `ACT`, więc się dostosuje) [SZAC].
7. **Błąd obrony (`defError`) i protest o karnego** dziś są w gałęzi nieudanego przełamania (0,1 % i 0,2 % ciągów).
   W A.2 trzeba je zostawić poza ciągiem albo przenieść do strat ciągu, żeby nie zniknęły.

## Rekomendacja dla A.2

- Liczby z tego pliku są dobrym punktem startu dla udziału strzałów, xG na strzał i spalonych, ale **nie włączać A.2,
  zanim nie powstaną zmiany 1 (rożne) i 5 (kanały taktyczne)**. Bez nich: mniej rożnych o ok. 2,9 na mecz, a xG z POZ
  o ok. 0,1 na mecz wyżej [SZAC: 18,6 x (0,056 - 0,050)], co przekracza tolerancję goli z rozdz. 4.1 (+-0,08).
- Zmiany 2-4 (dośrodkowania, ruch po skosie, presja po prostopadłym) poprawią realizm strzelców i rozkład xG;
  po nich trzeba powtórzyć tę kalibrację (`node tools/akcje-a1-kalibracja.mjs 3000`), bo zmienią udział strzałów.
- W A.2 kalibrować już na pełnych statystykach meczu (rozdz. 4.1: gole, remisy, ogon 6+, rożne) i na różnych
  formacjach osobno (Lech-Legia z domyślną formacją dała 49,8 % strzałów i xG 0,162 na strzał, więcej niż średnia).

## Runda 2 (po zmianach logiki z commitu c691d72)

Stan Dec 1, 2026. Najpierw przebieg prób (zapisywany na bieżąco), na końcu wynik na 3000 meczach.

### Punkt startu [POM, 1000 meczów, ACT z commitu c691d72]

Strzał na ciąg 28,6 % (dziś 43,3 %), xG na strzał 0,096 (dziś 0,117), rożny 28,0 % (dziś 19,3 %), spalony 3,4 %
(dziś 4,3 %), strata 39,6 %, nachylenie logitu strzału 0,196 (dziś 0,172), nachylenie log(xG na ciąg) 0,224
(dziś 0,081), strzały po prostopadłym 51,6 %, główką 3,9 %, wycofanie 0,5 %, strzelcy NAP 62,6 %, OP 27,5 %,
BP 4,5 %, ŚP 2,4 %, ŚO 0 %. xG strzału <0,085 / 0,085-0,235 / >=0,235: 49,2 / 43,5 / 7,3 % (dziś 62,6 / 27,5 / 9,9 %).

### Obserwacje z prób (600 meczów na próbę) [POM]

- `c` 0,24 -> 0,14 przy `chanK` 0,5: nachylenie log(xG na ciąg) spada tylko do 0,18; przy `chanK` 0 do 0,15;
  przy `c` 0,08 do 0,12. xG na strzał rośnie z siłą drużyny (presja i zasłonięcie zależą od jakości obrońców),
  czego dziś nie ma (xG z tabeli). Dopasowanie łącznej czułości xG wymusza małe `c`, a wtedy nachylenie logitu
  strzału spada do ok. 0,10 (dziś 0,16-0,18).
- `cornerShare` 0,45 daje rożne ok. 19-22 % (dziś 19-20 %).
- Wyszukiwanie losowe (90 prób, 600 meczów): najlepszy punkt strzał 38,6 %, xG 0,085, nachylenia 0,096 i 0,094,
  rożny 19,2 %, spalony 2,9 %, prostopadłe 39 % strzałów, wielkie sytuacje (xG >= 0,235) tylko 2 %, NAP 64 %.
  Udział strzałów i xG nadal poniżej celu, dalsze strojenie w toku.
- Ręczne próby od tego punktu (600 meczów) [POM]: `xg0` 1,1 i `xgDist` 0,144 (krzywa bliska realnej: 6 m 0,46,
  11 m 0,22, 16 m 0,11, 20 m 0,06, 25 m 0,03) oraz `carryMaxMid` 5 (prowadzenie w środku do 5 m przed linią
  końcową) podnoszą xG na strzał do 0,110-0,113 i wielkie sytuacje do ok. 10 %. `shotMaxLast` 38, `riskK` 8:
  strzał 41,4 %, xG 0,110, nachylenie log(xG na ciąg) 0,091 (dziś 0,085), rożny 18,9 %, ale nachylenie logitu
  strzału tylko 0,086 i NAP 64 % strzałów, BP 2,6 %.
- Większe `tau0` (0,025) daje rozkład xG bliski dzisiejszemu (58 / 30 / 12 %) i więcej strzelców spoza NAP (BP 7 %,
  ŚP 4 %), ale mniej strzałów (32 %) i 11 % ciągów wygasa bez strzału. `thruN` 3 i `dThrough` 0,9: prostopadłe
  34-37 % strzałów (dalej za dużo).
- Wyszukiwanie 3 (70 prób) i porównanie `tau0` [POM, 600 meczów]: przy `tau0` 0,011 strzał 41,0 %, xG 0,121,
  xG na ciąg 0,050 (dziś 0,050), nachylenie log(xG na ciąg) 0,094, rożny 20,2 %, spalony 4,0 %, strata 34,4 %,
  prostopadłe 31 % strzałów, NAP 65,6 %. Ten punkt (zaokrąglony) idzie do pomiaru na 3000 meczach.
- Pomiar 3000 meczów z `c` 0,08 [POM]: strzał 42,0 %, xG 0,123, rożny 19,3 %, spalony 3,9 %, strata 34,5 %,
  nachylenie logitu strzału 0,073, log(xG na ciąg) 0,078 (dziś 0,179 i 0,087). Czułość trochę za mała: próba `c` 0,10-0,11.
- `c` 0,10 i 0,12 [POM, 1500 meczów]: log(xG na ciąg) 0,091 i 0,103 (dziś 0,088), logit strzału 0,081 i 0,090.
  Wybrane `c` 0,10 (łączna czułość xG jak dziś).

### Wynik rundy 2: dziś wobec cienia, 3000 meczów, 50 038 ciągów POZ [POM]

„Przed” = stałe z commitu c691d72 (te same mecze, stałe podane narzędziu przez `--act`), „po” = obecny `config.js`.

| Miara | Dziś | Cień przed | Cień po |
|---|---|---|---|
| Strzał na ciąg | 43,0 % | 28,6 % | 41,9 % (-2,6 % względnie) |
| xG na strzał | 0,116 | 0,096 | 0,123 (+6 %) |
| xG na ciąg | 0,050 | 0,028 | 0,052 |
| Nachylenie logitu strzału na 1 pkt `delta` | 0,179 | 0,188 | 0,084 |
| Nachylenie log(xG na ciąg) na 1 pkt `delta` | 0,087 | 0,212 | 0,092 |
| Rożny | 19,2 % | 28,0 % | 19,4 % |
| Spalony | 4,1 % | 3,3 % | 3,8 % |
| Strata | 33,7 % | 39,6 % | 34,6 % |
| Protest o karnego | 0,2 % | 0,5 % | 0,3 % |
| xG strzału <0,085 / 0,085-0,235 / >=0,235 | 62,6 / 27,5 / 9,9 % | 48,8 / 44,0 / 7,2 % | 43,8 / 43,2 / 12,9 % |
| Strzały po prostopadłym / głową / z wycofania | - | 50,7 / 4,1 / 0,5 % | 29,6 / 2,9 / 1,1 % |
| Odległość strzału p10 / p50 / p90 | - | 6,0 / 11,2 / 29,4 m | 7,3 / 15,4 / 28,3 m |
| Strzelcy NAP / OP / ŚP / BP / SN / ŚO | 40,2 / 10,3 / 8,1 / 20,6 / 3,5 / 5,3 % | 62,7 / 27,1 / 2,6 / 4,3 / 0,8 / 0,1 % | 65,8 / 26,4 / 3,3 / 2,7 / 0,5 / 0,0 % |
| Długość ciągu, mediana (limit 8) | - | 5 | 5 (12 % ciągów dochodzi do 8) |
| Podania w ciągu bez startowego, mediana / średnio | - | 2 / 2,67 | 2 / 2,45 |
| Wygaśnięcie ciągu bez strzału | - | 6,3 % | 4,6 % |

Strzał na ciąg w kwintylach `delta` (dziś / cień po): 35,1 / 37,8 %, 40,5 / 40,4 %, 42,6 / 41,9 %, 45,2 / 43,3 %,
51,3 / 45,9 %. Poziomy lig (dziś / cień po): 1-1 43,9 / 42,5 %, 2-2 43,3 / 41,5 %, 3-3 41,0 / 41,1 %, 4-4 42,6 / 41,5 %.

### Zmienione stałe w rundzie 2 (było w c691d72 -> jest)

`c` 0.24 -> 0.10; `b.short` 3.0 -> 4.0; `b.carry` 2.6 -> 3.5; `b.dribble` 1.6 -> 2.5; `b.cross` -0.4 -> -0.6;
`chanK` 0.5 -> 0.55; `dThrough` 0.3 -> 0.9; `thruN` 2 -> 3; `runAhead` 6 -> 5; `shotMax` 30 -> 29;
`shotMaxLast` 36 -> 38; `carryMaxMid` 10 -> 3.5; `tau0` 0.02 -> 0.011; `riskK` 4 -> 13; `vXg` 0.4 -> 0.23;
`xg0` 0.85 -> 1.1; `xgDist` 0.15 -> 0.144; `xgPress` 0.2 -> 0.06; `xgBlock` 0.25 -> 0.24; `thruPress` 0.6 -> 1.2;
`cornerShare` 0.6 -> 0.45; `offsideShare` 0.2 -> 0.17. Bez zmian między innymi: `b.long` 3.4, `b.cutback` 0.8,
`vTab` 0.1, `style` 0.003, `dribNear` 4, `chanD` 0.15, `cornerFrom` 70, `crossFrom` 70, `boxRunFrom` 60,
`goalSideMax` 4, `rolePush`, `chainLen` [2, 8]. Krzywa xG z miejsca (bez presji i zasłonięcia): 6 m 0,46, 11 m 0,22,
16 m 0,11, 20 m 0,06, 25 m 0,03, bliska realnym danym. Komentarze przy stałych zaktualizowane.

### Weryfikacja rundy 2 (uruchomione Dec 1, 2026, po zmianie)

- `npm run sw`: „sw.js: 452 plików w trybie offline, wersja v0.3-1f933a5f83” (zmieniony `sw.js`).
- `node tools/wzorzec-lokalny.mjs`: „Wynik: obecna gra bez zmian (bit w bit wobec wzorca).”
- `node --test tests/actions.off.test.mjs tests/actions.shadow.test.mjs tests/core.test.mjs`: 23 testy, 23 przechodzą.
- `node tools/akcje-kalibracja.mjs 200` (Lech-Legia): skrót meczu identyczny w 200 z 200, metryki ZGODNE; czas meczu
  9 ms bez cienia, 11,2 ms z cieniem (czasy porównywać tylko w parze z tego samego przebiegu);
  cień: strzały na ciąg 0,447, xG na strzał 0,126, rożny 21 %, spalony 3,2 %, strata 30,8 %.

### Luki po rundzie 2 i potrzebne zmiany logiki

1. **Czułość udziału strzałów na siłę jest o połowę mniejsza niż dziś (0,084 wobec 0,179), a łączna czułość xG
   na ciąg taka sama (0,092 wobec 0,087).** W cieniu lepsza drużyna ma lepsze sytuacje (xG na strzał rośnie z siłą:
   presja i zasłonięcie zależą od jakości obrońców), dziś xG na strzał nie zależy od siły. Większe `c` podnosi oba
   nachylenia naraz (przy `c` 0,24: 0,19 i 0,21), więc liczbami nie da się mieć obu jak dziś. Wybrałem zgodność
   łącznej czułości xG (to ona decyduje o golach). Do decyzji architekta: czy taki rozkład (mniej różnicy w liczbie
   strzałów, więcej w jakości) jest pożądany. Jeśli ma być jak dziś, potrzebna zmiana logiki: jakość presji
   (`dQ`) i zasłonięcia liczona bez atrybutów obrońców albo ze słabszą wagą (stała w `ACT`, np. `pressAttrW`),
   wtedy `c` może wrócić do ok. 0,2.
2. **Strzelcy: NAP 65,8 %, OP 26,4 %, BP 2,7 %, ŚP 3,3 %, ŚO 0 %.** Liczbami (`tau0`, `riskK`, `vXg`, `thruN`)
   udało się tylko trochę przesunąć (przy `tau0` 0,025: BP 7 %, ŚP 4 %, ale strzałów 32 %). Przyczyny w logice:
   a) prostopadłe idą do najdalej wysuniętych biegnących (`RUNNERS`, sortowanie po ax), czyli prawie zawsze do NAP;
   b) dośrodkowanie trafia do jednego, najlepszego w powietrzu partnera z ax >= 60 m (zwykle NAP), ŚO nigdy nie jest
   tak wysoko w ataku pozycyjnym; c) skrzydłowy po zejściu do środka częściej podaje, bo wartość posiadania w polu
   karnym (vXg x xG miejsca) przewyższa xG jego strzału z 16-20 m pod kątem. Propozycja: losowanie celu prostopadłego
   i dośrodkowania wagą (np. RUC i GLO z wagą roli) zamiast najlepszego; wbieganie drugiej linii (ŚP, OP) w pole karne
   przy dośrodkowaniu; ŚO tylko przy stałych fragmentach (poza POZ, w porządku).
3. **Rozkład xG: za mało strzałów słabych (<0,085: 43,8 % wobec 62,6 %), za dużo średnich (43,2 % wobec 27,5 %).**
   Mediana odległości 15,4 m; brakuje strzałów z dystansu 20-30 m. Przy realnej krzywej xG dalsze strzały
   wymagałyby większej chęci strzału z daleka, co dziś daje tylko `riskK` (strzał nie ma ryzyka straty). Propozycja
   logiki: strzał z dystansu jako opcja z własnym ryzykiem (zablokowany strzał to też strata lub rożny) i z premią
   stylu (instrukcja „strzały z dystansu”, jeśli jest w taktyce).
4. **Strzały po prostopadłym 29,6 %** (cel: mniej, realnie ok. 10-15 % strzałów [SZAC]). Dalsze podnoszenie `dThrough`
   obniża udział strzałów. Do rozważenia w logice: spalony i odbiór liczone przy prostopadłym przed przyjęciem
   (bieg za linię, krok C), wtedy prostopadłe naturalnie rzadsze.
5. **Główki 2,9 % strzałów, dośrodkowania 2,0 % akcji, skuteczność dośrodkowania 15 %.** Realnie ok. 10-15 % strzałów [SZAC]
   to główki. Wymaga punktu 2b (więcej celów w polu karnym) i większej liczby akcji skrzydłowych w pasie 5-6.

### Rekomendacja dla A.2 po rundzie 2

Udział strzałów (-2,6 %), xG na strzał (+6 %), xG na ciąg (+4 %), łączna czułość xG, rożne, spalone i straty są
w celach, więc liczby z rundy 2 można użyć jako startowe w A.2. Przed włączeniem A.2 dla gracza: zmiany logiki 2-5
(strzelcy i rodzaje strzałów: wpływają na oceny i statystyki zawodników) oraz decyzja architekta w sprawie punktu 1.
Po każdej zmianie logiki powtórzyć `node tools/akcje-a1-kalibracja.mjs 3000`.
