# Kalibracja pojedynku 1 na 1, krok M2 (matematyk), Dec 1, 2026

Agent: matematyk, kalibracja (Opus). Worktree `LigaPL27-wt-m2`, gałąź `wip-m2` (HEAD 9f2aa88), bez commitów.
Zmienione tylko liczby i ich komentarze w `ACT.duel` (`src/engine/actions/config.js`, CRLF zachowane); `ACT.ball` bez
zmian. Nowe narzędzie `tools/pojedynki-m2-kalibracja.mjs`. Logika pojedynku bez zmian; potrzebne zmiany logiki opisane
niżej. Cele z tabeli znawcy futbolu (`docs/przeglad-znawca-m2.md`) są [SZAC]; liczby z serii pojedynków to [POM]
(pomiar: 2 serie po 2000 pojedynków na parę, ziarna 1-2000 i 100001-102000).

## Podsumowanie dla właściciela (prosto)

Pojedynki jeden na jeden są teraz bliżej prawdziwej piłki: równi zawodnicy mijają się w ok. 48 % rozstrzygniętych
pojedynków, świetny drybler mija słabego obrońcę w ok. 72 %, a mocny obrońca zatrzymuje słabego dryblera tak, że ten
mija go tylko w ok. 27 %.
Obrońcy częściej skutecznie odbierają piłkę (ok. 56 % prób u równych zamiast 49 %), a wślizgi, wcześniej prawie
nieobecne (2-5 %), zdarzają się w ok. 7-25 % prób, zależnie od sytuacji.
Agresywny obrońca fauluje rzadziej niż przed kalibracją (ok. 19,5 zamiast 21,5 fauli na 100 prób), spokojny ok. 7,7;
w pełni trafić w oba cele naraz pozwoli dopiero mała zmiana wzoru, opisana niżej.
Wynik zależy dalej od losowania i atrybutów, bez sztucznych sufitów, a dwie różne serie ziaren różnią się najwyżej
o ok. 2 punkty procentowe.
Gra się nie zmieniła; wszystkie testy przechodzą, a kilka rzeczy (zmęczony obrońca, pary z szybkością 11 i więcej,
wślizgi agresywnego) wymaga drobnych zmian logiki, opisanych dla programisty.

## Wyniki przed i po wobec celów

Wartość = średnia serii A i B; w nawiasie |A - B| (rozrzut). „(poza)” = poza przedziałem celu. Miary jak w
`tools/pojedynki-m2.mjs` i testach: minięcie w % pojedynków rozstrzygniętych (minięcie, odbiór, faul, aut); odbiór =
udane odbiory (czyste albo piłka wybita) w % prób bez faulu; faul i wślizg w % prób odbioru; dystans w % decyzji
„dystans albo doskok”; szybkością = minięcia szybkością w % wszystkich pojedynków.

| Para | Miara | Cel [SZAC] | Przed [POM] | Po [POM] (rozrzut A/B) |
|---|---|---|---|---|
| Równi 10 | Minięcie % rozstrz. | 44-52 | 52,4 (poza) | 48,1 (1,1) |
| Równi 10 | Odbiór % prób | 55-65 | 49,6 (poza) | 56,4 (1,3) |
| Równi 10 | Faul % prób | 11-15 | 10,4 (poza) | 11,4 (0,4) |
| Równi 10 | Dystans % decyzji | 65-80 | 73,8 | 75,0 (1,2) |
| Równi 10 | Wślizg % prób | 8-15 | 3,7 (poza) | 10,5 (0,1) |
| Równi 12 | Minięcie % rozstrz. | 44-52 | 49,3 | 44,6 (1,4) |
| Równi 12 | Odbiór % prób | 55-65 | 47,1 (poza) | 53,6 (0,2) (poza) |
| Równi 12 | Faul % prób | 11-15 | 13,3 | 13,4 (1,5) |
| Równi 12 | Dystans % decyzji | 65-80 | 81,0 (poza) | 83,6 (0,3) (poza) |
| Równi 12 | Wślizg % prób | 8-15 | 2,6 (poza) | 6,6 (0,7) (poza) |
| ODB 18 na DRY 8 | Minięcie % rozstrz. | 25-35 | 22,3 (poza) | 27,4 (0,1) |
| ODB 18 na DRY 8 | Odbiór % prób | 65-72 | 61,7 (poza) | 65,8 (0,4) |
| ODB 18 na DRY 8 | Faul % prób | 10-14 | 10,1 | 11,2 (0,4) |
| ODB 18 na DRY 8 | Dystans % decyzji | 65-80 | 75,3 | 74,8 (0,2) |
| ODB 18 na DRY 8 | Wślizg % prób | 10-18 | 3,8 (poza) | 10,0 (0,1) (na granicy) |
| DRY 18 na ODB 8 | Minięcie % rozstrz. | 68-74 | 82,9 (poza) | 72,2 (2,2) |
| DRY 18 na ODB 8 | Odbiór % prób | 40-50 | 34,0 (poza) | 45,6 (1,9) |
| DRY 18 na ODB 8 | Faul % prób | 12-16 | 11,2 (poza) | 12,5 (0,9) |
| DRY 18 na ODB 8 | Dystans % decyzji | 70-85 | 76,1 | 76,5 (0,6) |
| DRY 18 na ODB 8 | Wślizg % prób | 12-20 | 4,8 (poza) | 11,5 (0,4) (poza) |
| Szybki SZY 18 na wolnego SZY 7 | Minięcie % rozstrz. | 62-70 | 61,6 (poza) | 62,0 (0,2) |
| Szybki SZY 18 na wolnego SZY 7 | Odbiór % prób | 35-45 | 46,3 (poza) | 46,2 (0,5) (poza) |
| Szybki SZY 18 na wolnego SZY 7 | Faul % prób | 10-15 | 11,0 | 11,3 (0,2) |
| Szybki SZY 18 na wolnego SZY 7 | Dystans % decyzji | 70-85 | 88,0 (poza) | 84,2 (0,0) |
| Szybki SZY 18 na wolnego SZY 7 | Wślizg % prób | 15-25 | 22,6 | 25,5 (1,9) (poza) |
| Szybki SZY 18 na wolnego SZY 7 | Szybkością % poj. | 8-15 | 9,1 | 9,6 (0,8) |
| Zmęczony (zm. 0,8, kond. 60) | Minięcie % rozstrz. | 58-65 | 67,0 (poza) | 63,2 (1,0) |
| Zmęczony (zm. 0,8, kond. 60) | Odbiór % prób | 40-50 | 26,7 (poza) | 36,9 (0,6) (poza) |
| Zmęczony (zm. 0,8, kond. 60) | Faul % prób | 14-18 | 18,2 (poza) | 17,4 (2,0) |
| Zmęczony (zm. 0,8, kond. 60) | Dystans % decyzji | 70-85 | 90,9 (poza) | 91,0 (0,0) (poza) |
| Zmęczony (zm. 0,8, kond. 60) | Wślizg % prób | 15-25 | 13,6 (poza) | 21,7 (0,5) |
| Agresywny AGR 18 | Minięcie % rozstrz. | 40-48 | 47,5 | 43,9 (0,6) |
| Agresywny AGR 18 | Odbiór % prób | 55-65 | 50,6 (poza) | 58,2 (1,4) |
| Agresywny AGR 18 | Faul % prób | 15-18 | 22,6 (poza) | 19,5 (0,4) (poza) |
| Agresywny AGR 18 | Dystans % decyzji | 60-75 | 73,0 | 74,0 (1,3) |
| Agresywny AGR 18 | Wślizg % prób | 10-18 | 1,8 (poza) | 6,9 (0,5) (poza) |
| Spokojny AGR 4 | Minięcie % rozstrz. | 50-56 | 54,4 | 50,6 (0,9) |
| Spokojny AGR 4 | Odbiór % prób | 55-65 | 48,5 (poza) | 55,3 (1,1) |
| Spokojny AGR 4 | Faul % prób | 6-8 | 6,1 | 7,7 (0,5) |
| Spokojny AGR 4 | Dystans % decyzji | 70-85 | 74,3 | 75,5 (1,2) |
| Spokojny AGR 4 | Wślizg % prób | 5-12 | 5,7 | 12,6 (0,4) (poza) |

Suma odchyłek od celów (p.p. poza przedziałami, 41 miar): przed 111,2, po 23,0. Miar w celu: przed 15 z 41, po 29 z 41
(i jedna na granicy). Największy rozrzut serii A i B: 2,2 p.p. (przy 1000 na serię: 2,9 p.p.). Liczby z tabeli odtwarza
`node tools/pojedynki-m2-kalibracja.mjs 2000`.

## Zmienione stałe (ACT.duel)

| Stała | Było | Jest | Po co | Ile daje (odchyłka po cofnięciu tej jednej) [POM] |
|---|---|---|---|---|
| `c` | 0.15 | 0.11 | atrybuty działały za mocno: DRY 18/ODB 8 83 % minięć, ODB 18/DRY 8 22 % | +11,8 p.p. |
| `bStand` | 0.6 | 1.1 | udane odbiory blokiem za rzadkie (49 % u równych, cel 55-65) | +110,8 p.p. |
| `bSlide` | 0.2 | 0.35 | udane wślizgi, razem z bStand | +11,5 p.p. |
| `dSpeed` | 0.08 | 0.23 | szybko prowadzona piłka była łatwiejsza do odbioru (dalej od nogi); szybki skrzydłowy 55 % udanych odbiorów, teraz 46 %; przy 0,3 znikała przewaga odbioru piłki daleko od nogi (test) | +48,6 p.p. |
| `fAgr` | 0.12 | 0.09 | AGR 18 21,5 fauli na 100 prób (cel 15-18) | +5,3 p.p. |
| `fSlide` | 0.8 | 0.5 | przy częstszych wślizgach faule równych w celu 11-15; wślizg dalej fauluje częściej niż blok (test: ponad 1,3 raza) | +6,2 p.p. |
| `aKnockK` | 1.5 | 0.6 | przy trudniejszym odbiorze szybkiego prowadzącego wypuszczenie z ostrą oceną wypierało przyspieszenie z piłką; minięcia szybkością 9,6 % (cel 8-15) | +9,5 p.p. |
| `uJockPace` | 0.4 | 0.1 | szybki na wolnego: dystans 88 % decyzji (cel 70-85); 0,05 łamało test „wolniejszy obrońca częściej trzyma dystans” (różnica 0,048 przy progu 0,05) | +5,3 p.p. |
| `uSlide` | -0.2 | 0.03 | wślizg 2-5 % prób w większości par (cel 8-15) | +60,7 p.p. |

Sprawdzone i zostawione bez zmian (cofnięcie dawało poniżej 1 p.p. albo psuło test): `f0` -2,5 (próba -2,52: +0,2
p.p.), `bDrib` -0,3, `dNear` 1,2 (próba 1,0 łamała test „piłka daleko od nogi”), `aPace` -0,2, `slideGap` 1,5
i `slideR` 2,6 (niżej, otwarta sprawa 2), `fFat`, `efFat`, `efCond` (zmęczony, otwarta sprawa 3), `foulCost`, `uJock`.
Bez sztucznych sufitów: żadna szansa nie jest ucinana, wszystkie zmiany to współczynniki istniejących wzorów.

Metoda: przeszukiwanie po jednej stałej naraz (w pamięci, bez zmiany pliku) z sumą odchyłek od celów, para zmęczona
z wagą 0,5 (zalecenie architekta: nie stroić na siłę) i z karami za warunki testów (AGR 18 ponad 2,15 razy AGR 4,
wślizg do 26 %, przewaga odbioru piłki daleko od nogi co najmniej 0,08). Potem sprawdzenie każdej stałej z osobna
(ostatnia kolumna tabeli) i cofnięcie tych, które nic nie dawały.

## Weryfikacja (uruchomione Dec 1, 2026)

- `node --test tests/duel.m2.test.mjs tests/motion.m1.test.mjs tests/core.test.mjs tests/actions.off.test.mjs
  tests/actions.shadow.test.mjs`: 59 testów, 59 zaliczonych. W trakcie strojenia trzy próby łamały testy, które
  sprawdzają zamierzone własności, więc poprawiłem liczby, a nie testy: dSpeed 0,3 z dNear 1,0 (przewaga odbioru
  piłki daleko od nogi 0,009 przy progu 0,05), fAgr 0,08 (AGR 18 / AGR 4 = 1,996 przy progu 2), uJockPace 0,05
  (różnica dystansu 0,048 przy progu 0,05). Margines teraz: piłka daleko 0,084, AGR 2,28 razy, dystans 0,054 (wąski).
- `npm run sw`: 455 plików, nowa wersja.
- `node tools/wzorzec-lokalny.mjs`: „Wynik: obecna gra bez zmian (bit w bit wobec wzorca).”
- `node tools/ruch-m1.mjs` i `git diff --stat tools/ruch-m1-scenariusze.json`: pusto (tory M1 bez zmian). Koszt M1
  na tym komputerze 59-86 ms na mecz (cel 30 ms nie spełniony, jak przed kalibracją; ACT.move bez zmian).
- `node tools/pojedynki-m2.mjs`: 15 par po 1000 (seria A i B), 9 scenariuszy do podglądu zapisane
  (`tools/pojedynki-m2-scenariusze.json`, każdy pokazuje opisane zdarzenie), średnio 0,086 ms na pojedynek.

## Otwarte sprawy

1. **Faul a agresja: jeden liniowy współczynnik nie trafia w oba cele.** Cel AGR 18 15-18 i AGR 4 6-8 przy równych
   11-15 wymaga mocniejszego działania AGR poniżej 10 niż powyżej. Przy jednym `fAgr` i warunku testu „AGR 18 ponad
   2 razy AGR 4” wychodzi 19,5 i 7,7. Zmiana logiki (do zgody): dwa nachylenia. Próba w pamięci (osobne `fAgr` dla
   każdej pary, co przy jednej wartości AGR w parze jest równoważne) [POM]: 0,06 w górę i 0,11 w dół dają AGR 18 16,6
   i AGR 4 7,1 (stosunek 2,3); 0,065 i 0,12 dają 17,2 i 6,7.

   Zmiana w `src/engine/actions/duel.js`, funkcja `foulChance`, linia 109. 6 linii powyżej (103-108):

   ```js
   /**
    * Szansa faulu przy próbie odbioru, osobno od szansy odbioru (czytelny wzór zamiast kaskady losowań FM2005):
    * p = sig(f0 + fAgr x (AGR_ef - 10) + fBehind x behind + fSlide [wślizg] + fFat x zmęczenie chwilowe obrońcy).
    */
   export function foulChance(def, g) {
     const fat = clamp01(def.st ? def.st.fatigue : def.fatigue);
   ```

   Linię 109 `return sig(DU.f0 + DU.fAgr * (duelAttr(def, 'AGR') - MV.attrDef) + DU.fBehind * clamp01(g.behind)`
   zamienić na dwie:

   ```js
     const agr = duelAttr(def, 'AGR') - MV.attrDef;
     return sig(DU.f0 + (agr > 0 ? DU.fAgr : DU.fAgrLow) * agr + DU.fBehind * clamp01(g.behind)
   ```

   6 linii poniżej (110-115, bez zmian):

   ```js
       + (g.slide ? DU.fSlide : 0) + DU.fFat * fat);
   }

   /**
    * Szansa udanego zwodu (drybling, rozdz. 3.3: DRY 0,45 ZWI 0,2 SZY 0,2 TEC 0,15 kontra ODB 0,4 UST 0,2 SZY 0,2 SIL 0,2).
    * g: { set (obrońca ustawiony, wolno się porusza: trudniej go zmylić), rush (obrońca wbiega szybko: łatwiej) }.
   ```

   W `ACT.duel` (CRLF): `fAgr: 0.06` i nowa stała `fAgrLow: 0.11` w linii `f0: ...`, komentarz „0,06 na punkt AGR ponad
   10, 0,11 na punkt poniżej 10”. Przypadki: AGR = 10 daje 0 w obu gałęziach (ciągłość); AGR_ef po zmęczeniu może spaść
   poniżej 10 także u AGR 10-12 (wtedy działa `fAgrLow`, zamierzone); brak AGR = 10. Test „AGR 18 ponad 2 razy AGR 4”
   i test wzoru „agresja” zostają prawdziwe. Komentarz nad `foulChance` uzupełnić o dwa nachylenia.
2. **Skok zachowania między SZY 10 a SZY 11 obu zawodników (logika, do zbadania przez programistę).** Przy
   równych atrybutach i tylko SZY różnym [POM, 1500 pojedynków, slideGap 2,5]: SZY 8, 9, 10 dają 19, 13, 12 % wślizgów,
   a SZY 11, 13, 15 dają 3, 3,5, 2 %; dystans skacze z ok. 75 % do ok. 81 %. Przy slideGap 1,5 skok jest mniejszy,
   ale dystans dalej skacze (74 -> 80 %). Przy SZY 10 wiele wślizgów pojawia się po samym prowadzeniu, bez zwodu;
   przy SZY 11 napastnik ok. 3 razy częściej wybiera przyspieszenie z piłką (564 wobec 1570 decyzji na 1500
   pojedynków). Wygląda to na próg w geometrii startu albo w ocenie wyścigu (`margin` w `attDecide`, start truchtem
   4 m/s, `speedRef` i `rushV` 4 m/s, trucht SZY 10 3,5 m/s), a nie na skutek stałych wślizgu. Dlatego nie
   stroiłem slideGap (przy 2,5 równi 10 mieli 13 % wślizgów, równi 12 tylko 2 %). Skutek: para „Równi 12” (mediana
   Ekstraklasy) ma za dużo dystansu (83,6 %) i za mało wślizgów (6,6 %) i odbiorów (53,6 %). Do zbadania sondą
   `probe` i przed kalibracją kroku B.
3. **Zmęczony obrońca (zmęczenie 0,8 i kondycja 60): kary sumują się.** Atrybut efektywny traci 2 punkty (efFat 2,5
   x 0,8) i 2,5 punktu (efCond 0,1 x 25), razem 4,5 punktu z 10, a szybkość M1 spada o 17,5 % (condSpeed) i ok. 10 %
   (zmęczenie chwilowe, fatSprint 0,12 x 0,8), razem ok. -25 %. Osobno [POM]: sama kondycja 60 daje 63 % minięć,
   samo zmęczenie chwilowe 54 %, oba razem 63 %; odbiór 36,9 % (cel 40-50), dystans 91 % (cel 70-85). Zgodnie
   z zaleceniem architekta nie stroiłem tego na siłę. Do decyzji (fizjoterapeuta, krok B): wspólny wzór kary
   zmęczenia (np. kara atrybutu z max zamiast sumy obu źródeł albo mniejsze efCond) zamiast dwóch niezależnych.
   Próba w pamięci [POM]: efCond 0,07 daje odbiór 38,7 %, minięcie 61,1 %, faul 18,1 %, dystans 90,8 %, czyli efCond
   sam tego nie naprawia; dystans ok. 91 % wynika z niskiej szansy odbioru w użyteczności doskoku.
4. **Agresja nie wpływa na decyzje obrońcy (logika).** Agresywny obrońca wślizguje się rzadziej (6,9 %) niż spokojny
   (12,6 %), odwrotnie niż w celach (10-18 % i 5-12 %), bo koszt faulu `pF x foulCost` obniża użyteczność wejścia tym
   bardziej, im wyższa agresja. Propozycja (do zgody): w `defDecide` (`src/engine/actions/duel.js`) dodać do
   użyteczności doskoku (linie 504-505, `usD[1]`) i wślizgu (linia 518, `usD[3]`) składnik
   `+ DU.uAgr * (duelAttr(D, 'AGR') - MV.attrDef) / MV.attrDef` z nową stałą `uAgr` ok. 0,15 [SZAC] do kalibracji
   tym narzędziem. Przy AGR 10 składnik = 0, więc pary bez różnicy AGR się nie zmienią. Dokładny kontekst do wklejenia
   poda programista po zgodzie; liczby sprawdzę ponownie po zmianie.
5. **Szybki skrzydłowy na wolnego ŚO**: odbiór 46,2 % (cel 35-45) i wślizg 25,5 % (cel 15-25) tuż nad celem; mocniejsze
   dSpeed obniża odbiór, ale znosi przewagę odbioru piłki daleko od nogi (test). Pełne trafienie wymaga rozdzielenia
   „piłka daleko” od „prowadzący szybko” (dziś odskok rośnie z prędkością, a oba wpływają na odbiór w przeciwne
   strony), do kroku B.
6. **Wślizg w parach DRY 18/ODB 8 (11,5 %) i ODB 18/DRY 8 (10,0 %)** na dolnej granicy albo tuż pod nią. Wyższe
   uSlide przesuwa szybkiego i zmęczonego ponad 25 % i zbliża do progu testu 30 %.
7. **Liczba „odbiór % prób” znawcy**: przyjąłem udane odbiory wśród prób bez faulu (jak `odb.udany` w
   `tools/pojedynki-m2.mjs`). Licząc wśród wszystkich prób (z faulami), wartości są niższe o ok. 6-12 p.p. Do
   potwierdzenia przez znawcę, którą definicję miał na myśli.

## Po zmianach logiki (programista, Dec 2, 2026)

Zmiany logiki w `src/engine/actions/duel.js` i nowe stałe w `ACT.duel` (pozostałe skalibrowane liczby bez zmian):

1. **Skok między SZY 10 a SZY 11 (otwarta sprawa 2): przyczyna i naprawa.** Początek pojedynku był taki sam dla
   wszystkich ziaren (stały start, prawie pewny wybór prowadzenia, decyzje co 0,4 s na siatce kroku 0,2 s). Cel
   „trzymaj dystans” zmieniał się skokiem na progu hold + jockNear (dalej: podejście o 1 m, bliżej: stój), więc przy
   SZY 10,85 obrońca stawał krok później niż przy 10,9 i cała dalsza geometria przesuwała się naraz we wszystkich
   pojedynkach (np. przyspieszenie z piłką ok. 3 razy częściej). Naprawa: cel trzymania dystansu ciągły
   (podejście kończy się dokładnie na progu); to on usunął ten skok. Rozrzut rytmu decyzji `decideJit` 0,5 dodany
   razem z nim nie jest potrzebny do płynności (przegląd QA M2: przy `decideJit` 0 testy płynności przechodzą), ale
   zmniejsza rozrzut między seriami ziaren (4,4 do 1,8 p.p. przy 1000 pojedynków), więc zostaje. Sprostowanie
   Dec 2, 2026 po przeglądzie QA. Pomiar [POM, 1000 pojedynków na wartość, równi z różnym SZY obu]: wślizg % prób
   dla SZY 8-14: 8,7 / 7,7 / 7,8 / 7,1 / 7,9 / 8,4 / 10,1; dystans %: 80,0 / 78,2 / 78,4 / 78,7 / 79,7 / 79,5 / 77,4
   (przed: SZY 10 i 11 wślizg 12 i 3 %, dystans 75 i 81 %). Nowy test płynności w `tests/duel.m2.test.mjs`.
2. **Dwa nachylenia agresji w faulu:** `fAgr` 0,06 (ponad 10), `fAgrLow` 0,11 (poniżej 10), wartości startowe
   z otwartej sprawy 1, bez zmian po pomiarze.
3. **Agresja w decyzji:** `uAgr` 0,3 x (AGR - 10) / 10 w użyteczności doskoku i wślizgu (próby 0,15 / 0,3 / 0,5 / 0,8;
   od 0,5 agresywny jest za często mijany).
4. Rozrzut rytmu decyzji ujawnił, że wypuszczenie piłki wygrywało za łatwo (minięcia szybkością ok. 39 % u szybkiego
   skrzydłowego; wcześniejsze 9,6 % było skutkiem wspólnego początku). Zmiany logiki: wyścig oceniany też w punkcie toru
   piłki najbliższym obrońcy (blok po drodze); obrońca trzymający dystans reaguje na wypuszczoną piłkę po
   `knockReactK` 0,5 czasu reakcji. Test „wolniejszy obrońca częściej trzyma dystans” (różnica spadła do 1,9 p.p.):
   `uEngRecover` 0,2 (szybszy obrońca chętniej doskakuje, zdąży wrócić). Zmęczony obrońca wślizgiwał się w 33 % prób
   (test do 30 %): `uSlideFat` 0,3 x zmęczenie chwilowe w użyteczności wślizgu.
5. Rozdzielenia „piłka daleko od nogi” od „prowadzący szybko” (otwarta sprawa 5) nie robiłem: we wzorze to już dwa
   osobne składniki (`dNear` od odskoku i `dSpeed` od prędkości), a ich związek wynika z fizyki prowadzenia (odskok
   rośnie z prędkością). Rozdzielenie wymagałoby zmiany modelu odskoku, do kroku B.

Tabela (`node tools/pojedynki-m2-kalibracja.mjs 2000`, 2 serie po 2000 pojedynków na parę) [POM]:

| Para | Minięcie % rozstrz. | Odbiór % prób | Faul % prób | Dystans % decyzji | Wślizg % prób | Szybkością % poj. | Bez rozstrz. % | Odchyłka p.p. |
|---|---|---|---|---|---|---|---|---|
| Równi 10 | 47.5 (0.2) ok | 57.0 (2.1) ok | 10.8 (0.7) CEL 11-15 | 78.1 (0.1) ok | 8.0 (0.3) ok | 0.7 (0.3) | 5.8 | 0.2 |
| Równi 12 | 47.2 (2.1) ok | 57.5 (1.0) ok | 11.7 (1.3) ok | 78.7 (0.6) ok | 5.0 (0.7) CEL 8-15 | 0.9 (0.2) | 6.0 | 3.0 |
| ODB 18 na DRY 8 | 26.1 (0.5) ok | 67.2 (1.4) ok | 10.5 (0.1) ok | 78.2 (0.6) ok | 8.3 (0.5) CEL 10-18 | 1.1 (0.0) | 3.0 | 1.7 |
| DRY 18 na ODB 8 | 67.4 (1.8) CEL 68-74 | 46.2 (2.7) ok | 11.0 (1.3) CEL 12-16 | 81.6 (0.8) ok | 6.0 (0.3) CEL 12-20 | 0.4 (0.1) | 5.6 | 7.6 |
| Szybki SZY 18 na wolnego SZY 7 | 64.7 (1.8) ok | 47.9 (1.0) CEL 35-45 | 12.7 (0.0) ok | 84.4 (1.1) ok | 21.0 (1.9) ok | 15.4 (1.0) CEL 8-15 | 9.5 | 3.3 |
| Zmęczony (zm. 0,8, kond. 60) | 60.2 (1.4) ok | 42.2 (0.6) ok | 16.0 (1.4) ok | 84.4 (0.1) ok | 17.0 (1.6) ok | 8.2 (1.5) | 25.9 | 0.0 |
| Agresywny AGR 18 | 50.6 (0.5) CEL 40-48 | 59.2 (0.6) ok | 15.5 (1.7) ok | 68.1 (0.1) ok | 7.9 (0.4) CEL 10-18 | 2.2 (0.4) | 7.6 | 4.7 |
| Spokojny AGR 4 | 49.8 (0.5) CEL 50-56 | 56.6 (1.3) ok | 6.4 (1.5) ok | 80.1 (0.6) ok | 9.9 (0.4) ok | 0.6 (0.2) | 5.7 | 0.2 |

Suma odchyłek od celów: 20.6 p.p.; największy rozrzut między seriami (bez szyb.): 2.7 p.p. (przed zmianami logiki: 23,0 p.p.). Poza celem zostają: faul równych 10 (10,8; cel 11-15), wślizgi w parach
równych 12, ODB 18/DRY 8, DRY 18/ODB 8 i AGR 18 (5-8 %), DRY 18 na ODB 8 minięcie 67,4 i faul 11,0, szybki skrzydłowy
odbiór 47,9 i szybkością 15,4 (tuż nad 15), agresywny 50,6 % minięć (cel 40-48), spokojny 49,8 (cel 50-56). Do kolejnej
rundy matematyka.

Weryfikacja: 5 zestawów testów 60/60; `npm run sw`; `node tools/wzorzec-lokalny.mjs` „obecna gra bez zmian”;
`node tools/ruch-m1.mjs` i `git diff --stat tools/ruch-m1-scenariusze.json` puste; `node tools/pojedynki-m2.mjs`
(9 scenariuszy, ok. 0,26 ms na pojedynek).

## Po przeglądzie QA (programista, Dec 2, 2026)

Poprawki z `docs/przeglad-qa-m2.md` (pozostałe skalibrowane liczby bez zmian):

- **W1, wypuszczenie bez progu-wyłącznika.** Szansa rozważenia wypuszczenia rośnie liniowo od 0 przy przewadze
  sprintu 0,2 m/s do 1 przy `knockPace` 1,8 m/s (`knockRamp` 1,6, losowanie w decyzji). Kara w użyteczności (pierwsza
  próba) przy softmaxie z małym tau dalej dawała stromy próg; rampa 1,2 m/s dawała 5,2-5,6 p.p. na punkt SZY.
- **Rozrzut startu `startJit`** (+-2 m wzdłuż, +-1,5 m w poprzek, tylko przy pozycjach domyślnych, z generatora
  pojedynku). Bez niego początek był wspólny dla wszystkich ziaren i drobna zmiana atrybutu przesuwała progi siatki
  kroku naraz we wszystkich pojedynkach: skok przy kondycji obrońcy 55 i 55,25 (wypuszczenie 55 i 45 %) oraz
  stromy odcinek przy SZY napastnika 13 i 14 (S1). Rozrzut straty czasu obrońcy (sprawdzony) zbędny, usunięty.
- **Testy:** płynność po SZY obrońcy 6-9 (napastnik 18), kondycji 55-70 i SZY napastnika 8-18 (różnica sąsiednich
  wartości poniżej 5 p.p.); szybkość na parze SZY 18 na SZY 7 w dwóch zakresach ziaren; tor luźnej piłki równy
  `ballPosAt` od stanu w chwili kopnięcia (`stats.loose`); agresja i ostrożność w decyzji (testy padają po wyzerowaniu
  `uAgr` albo `uBehindCare`); rodzaj `from_behind`; dobieg przy zapisie klatek bez wpływu na wynik i statystyki (dotknięcia
  w dobiegu nie są liczone); wynik równy typowi ostatniego zdarzenia.
- **Drobne:** osobne typy zdarzeń `aut`, `pole`, `czas` (także w podglądzie, `Object.hasOwn`); teksty bloku luźnej
  piłki; po wybiciu przez obrońcę minięcie nie jest „szybkością” ani „zwodem”; `ball.js` przycina prędkość do
  `maxSpeed` także w funkcjach pomocniczych; wagi `DW`, zapas +-1 s i strona wybicia 0,5 jako stałe w `ACT.duel`.
- **Zmiana testu:** „piłka daleko od nogi daje więcej udanych odbiorów” bez zmian progów, ale przy obecnych liczbach
  (dSpeed 0,23) różnica przy SZY 16 to 2-7 p.p. zależnie od ziaren; test zostaje przy SZY 16 i przechodzi.

Tabela (`node tools/pojedynki-m2-kalibracja.mjs 2000`) [POM]:

| Para | Minięcie % rozstrz. | Odbiór % prób | Faul % prób | Dystans % decyzji | Wślizg % prób | Szybkością % poj. | Bez rozstrz. % | Odchyłka p.p. |
|---|---|---|---|---|---|---|---|---|
| Równi 10 | 46.8 (0.8) ok | 57.0 (0.3) ok | 11.3 (1.3) ok | 77.8 (1.0) ok | 7.2 (0.5) CEL 8-15 | 0.8 (0.2) | 5.6 | 0.8 |
| Równi 12 | 48.5 (1.0) ok | 56.4 (1.2) ok | 11.4 (0.1) ok | 76.5 (1.2) ok | 5.7 (0.1) CEL 8-15 | 0.6 (0.2) | 7.0 | 2.3 |
| ODB 18 na DRY 8 | 27.8 (0.4) ok | 66.9 (0.3) ok | 10.8 (0.6) ok | 77.3 (0.4) ok | 8.3 (0.5) CEL 10-18 | 1.3 (0.6) | 3.2 | 1.7 |
| DRY 18 na ODB 8 | 69.1 (0.5) ok | 45.5 (2.1) ok | 11.0 (1.6) CEL 12-16 | 80.6 (0.2) ok | 9.3 (0.1) CEL 12-20 | 0.6 (0.4) | 6.5 | 3.6 |
| Szybki SZY 18 na wolnego SZY 7 | 64.6 (1.1) ok | 51.1 (2.2) CEL 35-45 | 12.8 (1.0) ok | 83.9 (0.8) ok | 21.7 (1.5) ok | 9.1 (0.3) ok | 12.0 | 6.1 |
| Zmęczony (zm. 0,8, kond. 60) | 61.7 (0.8) ok | 41.3 (0.9) ok | 16.2 (1.7) ok | 84.0 (1.6) ok | 18.1 (0.1) ok | 12.1 (0.6) | 29.4 | 0.0 |
| Agresywny AGR 18 | 51.8 (0.1) CEL 40-48 | 56.4 (1.6) ok | 16.3 (0.2) ok | 67.3 (0.7) ok | 7.2 (0.2) CEL 10-18 | 3.0 (0.3) | 7.0 | 6.6 |
| Spokojny AGR 4 | 48.5 (0.2) CEL 50-56 | 55.8 (0.7) ok | 6.0 (0.1) CEL 6-8 | 80.0 (0.7) ok | 9.1 (1.1) ok | 0.8 (0.1) | 5.7 | 1.5 |

Suma odchyłek od celów: 22.6 p.p.; największy rozrzut między seriami (bez szyb.): 2.2 p.p. (przed poprawkami QA: 20,6 p.p.). Do kolejnej rundy matematyka: wślizgi w części par 6-9 %, agresywny 51,8 %
minięć, szybki skrzydłowy odbiór 51,1 %.
