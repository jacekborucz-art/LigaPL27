# Kalibracja ruchu M1 (matematyk), Dec 1, 2026

Agent: matematyk, kalibracja (Opus). Worktree `LigaPL27-wt-m1`, gałąź `wip-m1` (HEAD c7b05b5), bez commitów.
Zmienione tylko liczby i ich komentarze w `ACT.move` (`src/engine/actions/config.js`), nowe narzędzie
`tools/ruch-m1-kalibracja.mjs`; uwzględnione uwagi fizjoterapeuty (`docs/przeglad-fizjo-m1.md`). Logika ruchu bez zmian.
Wszystkie liczby „realne” to [SZAC]: ogólna wiedza o pomiarach piłkarzy (bramki czasowe, systemy śledzenia meczów,
testy RSA), bez cytowania konkretnych badań.

## Podsumowanie dla właściciela (prosto)

Zawodnicy biegali za wolno: przeciętny piłkarz Ekstraklasy miał szczyt 29 km/h, a teraz ma 31 km/h jak zawodowcy,
a najszybsi skrzydłowi dochodzą do ok. 34 km/h.
Różnice są realne: szybki skrzydłowy przebiega 30 m w ok. 4,0 s, przeciętny w 4,25 s, wolny stoper i przeciętny gracz
III ligi w ok. 4,5 s, a bramkarz jest trochę wolniejszy od graczy z pola.
Zawodnik w pełnym biegu skręcał zbyt ostro, teraz zakręca szerszym łukiem i przed ostrym zwrotem najpierw hamuje,
za to w miejscu odwraca się szybciej (ok. 0,7 s zamiast 1 s).
Zmęczenie po serii sprintów jest łagodniejsze (spadek prędkości ok. 3-4 % zamiast 6 %), siły wracają wolniej jak
u ludzi (połowa po ok. 30 s zamiast 14 s), a wytrzymałość (WYT) robi większą różnicę.
Obecna gra się nie zmieniła. Aktualizacja Dec 1, 2026 (programista, commit 5e26491): test powrotu sił dopasowany
(marsz 120 s, opis niżej), a WYT w powrocie sił (effRecWyt) wdrożony razem z WYT w narastaniu zmęczenia.

## Rozkład atrybutów w świecie (generateWorld(7), kadry pierwszych drużyn bez rezerw)

Mediany (w nawiasie p5-p95); tier 1 = Ekstraklasa, 2 = I liga, 3 = II liga, 4 = III liga. Liczba zawodników w nawiasie.

| Grupa | SZY | ZWI | SIL | WYT | Uwagi |
|---|---|---|---|---|---|
| Ekstraklasa, z pola (396) | 12 (7-16) | 11 (7-14) | 11 (6-15) | 11 (8-15) | SN/BP i BO/WB SZY 14, ŚO 10, DP/ŚP/OP 10, NAP 12; maks. SZY 18 |
| I liga, z pola (396) | 10 (6-14) | 9 (6-12) | 9 (5-13) | 10 (7-14) | |
| II liga, z pola (352) | 8 (4-12) | 7 (4-11) | 7 (4-11) | 8 (5-12) | |
| III liga, z pola (1342) | 7 (3-11) | 6 (3-10) | 7 (3-11) | 7 (4-11) | maks. SZY 16 |
| Bramkarze Ekstraklasy (54) | 11 (8-13) | 11 (7-14) | 10 (8-13) | 11 (8-13) | |
| Bramkarze III ligi (183) | 6 (4-9) | 6 (4-9) | 7 (3-9) | 6 (4-9) | |

Wniosek: SZY 10 to nie „przeciętny zawodowiec”, tylko przeciętny gracz I ligi; SZY 19-20 w świecie startowym nie
występuje (może dać je rozwój). Dlatego prędkości ustawiono tak, żeby mediana Ekstraklasy (SZY 12) dawała typowe
liczby zawodowca, a nie SZY 10.

## Zakresy docelowe [SZAC] i skąd

- Szczyt prędkości (systemy śledzenia w meczach): zawodowcy zwykle 8,5-9,5 m/s (31-34 km/h), środkowi obrońcy niżej,
  skrzydłowi i boczni wyżej; ligi amatorskie i półzawodowe ok. 7,8-8,5 m/s.
- Czasy z miejsca (od pierwszego ruchu, bez reakcji; bramki czasowe ze startu z wykroku dają ok. 0,1-0,2 s mniej):
  przeciętny zawodowiec 10 m ok. 1,85-1,95 s, 20 m ok. 3,05-3,15 s, 30 m ok. 4,2-4,35 s; najszybsi 30 m ok. 3,9-4,1 s;
  wolni i niższe ligi 30 m ok. 4,45-4,65 s; bramkarze ok. 0,1-0,3 s wolniej od graczy z pola.
- Przyspieszenie: pierwsze kroki ok. 6-8 m/s2, malejące z prędkością; hamowanie maksymalne zwykle mocniejsze niż
  rozpędzanie.
- Zmiana kierunku: test 5-0-5 (rozbieg 10 m, zwrot 180 st. na linii 5 m za bramką) u piłkarzy ok. 2,2-2,5 s;
  zwrot o 180 st. z pełnego sprintu: wyhamowanie ok. 1-1,3 s, obrót i ruszenie, razem ok. 1,6-2,2 s, wybieg 4-6 m.
- Bieg po łuku: przyspieszenie boczne bez dużej straty prędkości kilka m/s2 (ok. 4-6), więc w pełnym sprincie promień
  rzędu 12-15 m, w truchcie 2-3 m; obrót ciała o 180 st. w miejscu ok. 0,5-0,7 s.
- Trucht 2-4 m/s, bieg 4-5,5 m/s, szybki bieg 5,5-7 m/s, sprint powyżej 7 m/s (typowe progi systemów śledzenia).
- Bieg tyłem i bokiem: wyraźnie wolniej niż przodem; dokładnych liczb nie znam na tyle pewnie, żeby je zmieniać.
- Zmęczenie: w testach RSA (6-10 sprintów 20-40 m z przerwą 20-30 s) spadek czasu Sdec ok. 3-6 %; połowa odbudowy
  fosfokreatyny ok. 30 s, prawie pełna po 2-3 min (zgodnie z fizjoterapeutą).

## Profile przed i po (tools/ruch-m1-kalibracja.mjs)

Kolumny opisane w nagłówku narzędzia; pełna tabela (5 m, 20 m, przyspieszenie, hamowanie, droga zatrzymania, bok,
trucht, T90): `node tools/ruch-m1-kalibracja.mjs`. „->” = przed -> po; jedna liczba = bez zmian.

| profil | SZY/ZWI/SIL/WYT | 10 m s | 30 m s | vmax m/s (km/h) | 5-0-5 s | 180 st. ze sprintu s (wybieg m) | promień w sprincie m | a_lat m/s2 | obrót 180 st. w miejscu s | tyłem m/s | 10 sprintów bez przerwy, spadek % | RSA co 30 s, Sdec % | T1/2 s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Ekstraklasa, przeciętny z pola | 12/11/11/11 | 1.95 -> 1.92 | 4.46 -> 4.25 | 8.03 (28.9) -> 8.64 (31.1) | 2.57 -> 2.60 | 2.20 (3.5) -> 2.00 (4.2) | 6.7 -> 12.3 | 8.6 -> 5.6 | 1.0 -> 0.8 | 4.12 -> 4.43 | 5.9 -> 3.4 | 0.3 -> 0.4 | 14 -> 30 |
| Ekstraklasa, szybki skrzydłowy | 18/15/10/11 | 1.86 -> 1.84 | 4.16 -> 3.98 | 8.75 (31.5) -> 9.35 (33.7) | 2.41 -> 2.44 | 2.00 (3.8) -> 1.80 (4.5) | 6.9 -> 12.8 | 10.0 -> 6.3 | 1.0 -> 0.6 | 4.93 -> 5.26 | 5.5 -> 3.2 | 0.3 | 14 -> 30 |
| Ekstraklasa, wolny ŚO | 7/9/14/10 | 2.04 -> 2.00 | 4.75 -> 4.49 | 7.43 (26.8) -> 8.03 (28.9) | 2.72 -> 2.57 | 2.20 (3.3) -> 2.00 (3.8) | 6.2 -> 11.4 | 7.9 -> 5.2 | 1.2 -> 0.8 | 3.63 -> 3.92 | 6.5 -> 3.9 | 0.4 -> 0.5 | 14 -> 30 |
| Ekstraklasa, bramkarz (BR) | 11/11/10/11 | 2.03 -> 1.98 | 4.80 -> 4.54 | 7.28 (26.2) -> 7.83 (28.2) | 2.51 -> 2.56 | 1.60 (2.6) -> 1.80 (3.3) | 4.0 -> 7.2 | 11.5 -> 7.8 | 0.8 -> 0.6 | 3.73 -> 4.02 | 6.4 -> 3.8 | 0.4 -> 0.5 | 14 -> 30 |
| I liga, przeciętny z pola | 10/9/9/10 | 2.00 -> 1.96 | 4.59 -> 4.35 | 7.79 (28.0) -> 8.40 (30.2) | 2.55 -> 2.59 | 2.20 (3.5) -> 2.00 (4.1) | 6.8 -> 12.4 | 8.0 -> 5.2 | 1.2 -> 0.8 | 3.80 -> 4.10 | 6.1 -> 3.7 | 0.3 -> 0.4 | 14 -> 30 |
| II liga, przeciętny z pola | 8/7/7/8 | 2.05 -> 2.01 | 4.72 -> 4.47 | 7.55 (27.2) -> 8.16 (29.4) | 2.73 -> 2.57 | 2.40 (3.5) -> 2.40 (4.0) | 6.8 -> 12.5 | 7.5 -> 4.9 | 1.2 -> 0.8 | 3.50 -> 3.77 | 6.5 -> 4.1 | 0.4 -> 0.5 | 14 -> 30 |
| III liga, przeciętny z pola | 7/6/7/7 | 2.07 -> 2.03 | 4.79 -> 4.53 | 7.43 (26.7) -> 8.04 (28.9) | 2.72 -> 2.76 | 2.40 (3.5) -> 2.40 (4.0) | 6.9 -> 12.6 | 7.2 -> 4.7 | 1.2 -> 0.8 | 3.35 -> 3.62 | 6.7 -> 4.4 | 0.4 -> 0.5 | 14 -> 30 |
| III liga, bramkarz (BR) | 6/6/7/6 | 2.15 -> 2.09 | 5.16 -> 4.85 | 6.73 (24.2) -> 7.28 (26.2) | 2.66 -> 2.71 | 1.80 (2.5) -> 2.00 (3.2) | 4.1 -> 7.4 | 9.7 -> 6.6 | 1.0 -> 0.6 | 3.03 -> 3.28 | 7.3 -> 4.9 | 0.5 -> 0.6 | 14 -> 30 |
| atrybuty 10 (odniesienie) | 10/10/10/10 | 1.99 -> 1.96 | 4.58 -> 4.35 | 7.79 (28.0) -> 8.40 (30.2) | 2.55 -> 2.59 | 2.20 (3.5) -> 2.00 (4.1) | 6.5 -> 12.0 | 8.3 -> 5.4 | 1.0 -> 0.8 | 3.90 -> 4.20 | 6.1 -> 3.7 | 0.3 -> 0.4 | 14 -> 30 |
| atrybuty 1 (skrajny) | 1/1/1/1 | 2.24 -> 2.18 | 5.25 -> 4.93 | 6.71 (24.2) -> 7.31 (26.3) | 2.85 -> 2.91 | 2.80 (3.4) -> 3.00 (3.8) | 7.1 -> 12.8 | 5.7 -> 3.8 | 1.4 -> 1.0 | 2.60 -> 2.84 | 7.7 -> 5.4 | 0.5 -> 0.7 | 14 -> 30 |
| atrybuty 20 (skrajny) | 20/20/20/20 | 1.80 -> 1.77 | 4.03 -> 3.86 | 8.99 (32.4) -> 9.60 (34.5) | 2.43 -> 2.45 | 2.00 (3.6) -> 2.00 (4.4) | 6.4 -> 11.8 | 11.3 -> 7.2 | 0.8 -> 0.6 | 5.62 -> 6.00 | 4.4 -> 1.8 | 0.2 | 14 -> 30 |
| WYT 18 (reszta 10) | 10/10/10/18 | 1.99 -> 1.96 | 4.57 -> 4.34 | 7.79 (28.0) -> 8.40 (30.2) | 2.55 -> 2.59 | 2.20 (3.5) -> 2.00 (4.1) | 6.5 -> 12.0 | 8.3 -> 5.4 | 1.0 -> 0.8 | 3.90 -> 4.20 | 5.1 -> 2.2 | 0.3 -> 0.2 | 14 -> 30 |
| WYT 5 (reszta 10) | 10/10/10/5 | 1.99 -> 1.96 | 4.58 -> 4.35 | 7.79 (28.0) -> 8.39 (30.2) | 2.55 -> 2.59 | 2.20 (3.5) -> 2.00 (4.1) | 6.5 -> 12.0 | 8.3 -> 5.4 | 1.0 -> 0.8 | 3.90 -> 4.20 | 6.7 -> 4.5 | 0.4 -> 0.5 | 14 -> 30 |

„Obrót” w tabeli liczy pełne kroki 0,2 s (ZWI 10: 4 kroki = 0,8 s; ciągle 0,67 s).

Ocena po zmianach wobec zakresów [SZAC]:

- Czasy 10/20/30 m i szczyty w zakresach dla wszystkich profili lig; kolejność realna (skrzydłowy < przeciętny
  Ekstraklasy < I liga < wolny ŚO, II i III liga < bramkarz III ligi). Szybki skrzydłowy (SZY 18) 3,98 s na 30 m to
  górna granica realności startu z miejsca.
- 5 m (1,32 s przeciętny) za wolno o ok. 0,1 s (model ma stałe przyspieszenie, otwarta kwestia 1).
- 5-0-5 ok. 2,45-2,75 s: górna granica zakresu albo trochę powyżej (otwarta kwestia 3).
- Zwrot 180 st. ze sprintu 1,8-2,4 s, wybieg 3,2-4,5 m: w zakresie. Promień łuku w sprincie ok. 11-13 m, przyspieszenie
  boczne 4,7-6,3 m/s2 (bramkarz 6,6-7,8, bo obraca się 1,4 raza szybciej): w zakresie.
- Spadek po 10 sprintach bez przerwy: atrybuty 10 3,7 %, Ekstraklasa 3,4 %, WYT 18 2,2 %, WYT 5 4,5 % (cel
  fizjoterapeuty 3-4 %, 2 %, 5-6 %). Powrót: połowa po 30 s, do 10 % po 100 s.

## Zmienione stałe (ACT.move)

| Stała | Było | Jest | Dlaczego |
|---|---|---|---|
| `sprint0` | 7.8 | 8.4 | mediana Ekstraklasy SZY 12 ma mieć szczyt ok. 8,6 m/s (31 km/h), było 8,0 m/s |
| `sprintMax` | 9.0 | 9.6 | SZY 18-20 = 9,36-9,6 m/s (34 km/h); przy 9,0 SZY 15-20 dawały to samo |
| `omega0Deg` | 180 | 270 | obrót ciała o 180 st. w miejscu ok. 0,67 s (było 1 s); próba z 300 dawała bramkarzowi i graczowi z pola ten sam obrót w krokach 0,2 s (po 3 kroki), co łamało test bramkarza, a 270 jest równie realne |
| `vRef` | 4 | 1.3 | przyspieszenie boczne v x omega_max(v) dąży do omega0 x vRef: było ok. 9 m/s2 w sprincie (promień ok. 7 m), teraz ok. 5,5 m/s2 (promień ok. 12 m); w sprincie 35 st./s, w truchcie 73 st./s |
| `turnSlow` | 1 | 1.5 | przy wolniejszym skręcie w sprincie zwrot 180 st. robił się szerokim łukiem (2,8 s); 1,5 każe najpierw hamować: ok. 2,0 s, wybieg ok. 4 m; do obrócenia 45 st. x0,625, 90 st. x0,25, od 120 st. x0 |
| `effGain` | 0.03 | 0.018 | spadek po 10 sprintach bez przerwy z 6,1 % do 3,7 % (atrybuty 10) |
| `effWyt` | 0.03 | 0.06 | większa różnica WYT: WYT 18 2,2 %, WYT 5 4,5 % (było 5,1 % i 6,7 %) |
| `effRec` | 0.05 | 0.023 | połowa powrotu w marszu po 30 s (było 14 s), do 10 % po 100 s (fizjoterapeuta) |
| `fatSprint` | 0.15 | 0.12 | pełne zmęczenie chwilowe obniża sprint o 12 %; razem z effGain daje 3-4 % przy zmęczeniu ok. 0,34 |

Bez zmian (sprawdzone, w zakresach albo bez pewnej wiedzy do zmiany): `sprintSzy` 0,12, `sprintMin` 6,0, `acc0` 5,5
i współczynniki przyspieszenia, `brakeK` 1,5, trucht, marsz, `runK`, `gkSprint` 0,92, `gkOmega` 1,4, kary bokiem
i tyłem, pogoda, `effRecJog`, `effRecFade`, `fatJog`, reakcja. Odstępstwa od `docs/silnik-akcje.md` rozdz. 2.8 do
dopisania tam przez architekta: `omega0` 270 st./s zamiast 180 i `vRef` 1,3 zamiast 4 (zdanie „przy pełnym sprincie
ok. 60 st./s” powinno teraz mówić ok. 35 st./s); sprint i przyspieszenie odbiegały już wcześniej (komentarz programisty).

## Weryfikacja (uruchomione Dec 1, 2026)

- `node --test tests/motion.m1.test.mjs tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs`:
  36 testów, 35 zaliczonych, 1 niezaliczony (niżej). Przed `npm run sw` niezaliczony był też test skrótów `sw.js`.
  Stan po poprawkach programisty (commit 5e26491): wszystkie testy zaliczone.
- `node tools/ruch-m1.mjs`: zapisano 8 scenariuszy (`tools/ruch-m1-scenariusze.json`). Koszt 627 000 kroków: mediana
  55-72 ms (89-114 ns na krok), cel 30 ms NIE spełniony. Porównanie w jednej sesji tym samym pomiarem: stare stałe
  52 i 69-71 ms, nowe 51-56 i 69 ms (mieszanka meczowa i 100 % biegu), więc kalibracja kosztu nie zmienia; wynik
  zależy od komputera i jego obciążenia.
- `npm run sw`: 453 pliki, nowa wersja.
- `node tools/wzorzec-lokalny.mjs`: „Wynik: obecna gra bez zmian (bit w bit wobec wzorca).”

### Test, który nowe liczby łamały z uzasadnieniem (poprawiony w commicie 5e26491: marsz 120 s, zakresy spadku i półokresu)

`tests/motion.m1.test.mjs`, test „po 10 sprintach z rzędu prędkość spada, po minucie marszu wraca; wysoka WYT męczy się
wolniej”. Każda asercja sprawdzona osobno przy nowych stałych:

| Asercja | Wynik |
|---|---|
| `peaks[9] < peaks[0] * 0.97` | OK (8,395 -> 8,082 m/s, 3,7 %) |
| szczyty nierosnące | OK |
| `s.fatigue > 0.3` | OK (0,339) |
| `w.state.fatigue < s.fatigue * 0.1` (po „minucie” marszu) | BŁĄD: 0,1163 wobec progu 0,0339 |
| `levelSpeed(p, 'sprint', w.state.fatigue) > p.vSprint * 0.99` | BŁĄD: 0,986 (sprawdzone osobno, w teście do niej nie dochodzi) |
| trucht wraca wolniej niż marsz; WYT 18 lepiej niż WYT 5; sprint traci więcej niż trucht; marsz bez zmian | OK |

Przyczyna: asercje zakładają półokres powrotu ok. 14 s (stary `effRec` 0,05). Fizjoterapeuta i ogólna wiedza mówią
o ok. 30 s i pełnym powrocie po 2-3 min, więc po minucie zostaje realnie ok. 25 % zmęczenia. Dodatkowo „minuta” w teście
trwa naprawdę 46,4 s: marsz do celu x = 100 kończy się minięciem celu (simulateRun przerywa po dotarciu), stąd 34 %
zamiast 25 %. Propozycja dla programisty (do zgody właściciela): marsz 120 s do celu, którego nie da się osiągnąć
w tym czasie (np. cel x = 400, `stop: false`, maxT 120); progi `< s.fatigue * 0.1` i `> 0.99` mogą zostać, bo po 120 s
zostaje ok. 6 % zmęczenia (ok. 0,02, sprint x0,998). Opis scenariusza „sprinty-10” w `tools/ruch-m1.mjs` („po minucie
marszu ostatni sprint jest znów prawie tak szybki”) zostaje prawdziwy (x0,986).

## Zmiana logiki dla programisty: WYT w powrocie sił (wdrożona w commicie 5e26491, wariant „oba”)

Fizjoterapeuta: WYT ma działać głównie na powrót między sprintami, a dziś działa tylko na narastanie zmęczenia.
Wyniki prób (mnożnik powrotu dodany w skrypcie poza kodem gry, te same scenariusze; spadek % po 10 sprintach bez
przerwy / półokres powrotu w s):

| Wariant | WYT 1 | WYT 5 | WYT 10 | WYT 18 | WYT 20 |
|---|---|---|---|---|---|
| obecnie (effWyt 0,06, bez WYT w powrocie) | 5,0 / 30 | 4,5 / 30 | 3,7 / 30 | 2,2 / 30 | 2,0 / 30 |
| WYT tylko w powrocie (effWyt 0,03, effRecWyt 0,04, granice 0,6-1,4) | 4,6 / 47 | 4,2 / 38 | 3,7 / 30 | 2,9 / 23 | 2,7 / 22 |
| oba (effWyt 0,06, effRecWyt 0,04, granice 0,6-1,4), zalecane | 5,2 / 47 | 4,6 / 38 | 3,7 / 30 | 2,1 / 23 | 2,0 / 22 |

Ważne: w ciągu 10 sprintów bez przerwy powrót prawie nie działa (nie ma przerw), więc różnicę WYT w spadku daje
narastanie; powrót różnicuje mecz, w którym między sprintami są przerwy. Dlatego zalecam oba mechanizmy, a nie
przeniesienie WYT z narastania do powrotu. Cel 5-6 % przy WYT 5 i tak nie jest osiągalny liniowym mnożnikiem w granicach
0,5-1,5 bez psucia WYT 18 (otwarta kwestia 5).

Zmiana 1, `src/engine/actions/motion.js`, funkcja `moveParams`: wstawić jedną linię zaraz po linii 98
(`const effK = ...`). 6 linii powyżej miejsca wstawienia (93-98):

```js
  const aMax = clampNum(MV.acc0 + MV.accSzy * (szy - ref) + MV.accZwi * (zwi - ref) + MV.accSil * (sil - ref),
    MV.accMin, MV.accMax, MV.acc0) * cs * wa;
  const omega0 = MV.omega0Deg * DEG * clampNum(1 + MV.omegaZwi * (zwi - ref), MV.omegaMin, MV.omegaMax, 1)
    * (gk ? MV.gkOmega : 1);
  const penK = clampNum(1 - MV.penZwi * (zwi - ref), MV.penMin, MV.penMax, 1);
  const effK = clampNum(1 - MV.effWyt * (wyt - ref), MV.effWytMin, MV.effWytMax, 1);
```

Wstawić:

```js
  const recK = clampNum(1 + MV.effRecWyt * (wyt - ref), MV.effRecWytMin, MV.effRecWytMax, 1);
```

6 linii poniżej miejsca wstawienia (99-104; w linii 103 zmiana 2):

```js
  const reaction = clampNum(MV.react0 - MV.reactK * (dec + pra - 2 * ref) / MV.reactSpan, MV.reactMin, MV.reactMax, MV.react0);
  return {
    vSprint, vJog, vWalk, aMax, decel: aMax * MV.brakeK, omega0, vRef: MV.vRef, reaction,
    sideK: MV.sideK * penK, backK: MV.backK * penK, penFree: MV.penFreeDeg * DEG,
    effGain: MV.effGain * effK, effRec: MV.effRec, fatSprint: MV.fatSprint, fatJog: MV.fatJog, gk: !!gk,
  };
```

Zmiana 2, ta sama funkcja, linia 103 (przed wstawieniem): `effRec: MV.effRec,` zamienić na `effRec: MV.effRec * recK,`.
6 linii powyżej to linie 97-102 (od `const penK` do `sideK: ...`, jak wyżej, z nową linią `recK`), 6 linii poniżej:

```js
  };
}

/** Nowy stan zawodnika (stoi w miejscu, ciało w kierunku face). */
export function createState(x = 0, y = 0, face = 0) {
  return { x: finite(x, 0), y: finite(y, 0), vx: 0, vy: 0, face: wrapAngle(face), fatigue: 0, head: NaN, hvx: NaN, hvy: NaN };
}
```

Zmiana 3, `src/engine/actions/config.js`, `ACT.move` (końce linii CRLF): nowe linie zaraz po linii
`fatSprint: 0.12, fatJog: 0.05,`. 6 linii powyżej:

```js
  // effRec 0,05 -> 0,023 (połowa powrotu po 14 s była ok. 2 razy za szybka, realnie ok. 30 s, pełny powrót 2-3 min),
  // effGain 0,03 -> 0,018 i fatSprint 0,15 -> 0,12 (spadek szczytu po 10 sprintach 30 m bez przerwy ok. 3,7 % przy
  // atrybutach 10 zamiast 6,1 %; cel 3-4 %), effWyt 0,03 -> 0,06 (WYT 18 ok. 2,2 %, WYT 5 ok. 4,5 %; cel 2 % i 5-6 %;
  // 5-6 % przy WYT 5 nieosiągalne liniowym mnożnikiem przyrostu w granicach 0,5-1,5; WYT w powrocie to osobna zmiana
  // logiki, opisana w docs/kalibracja-m1.md). [SZAC]
  effGain: 0.018, effWyt: 0.06, effWytMin: 0.5, effWytMax: 1.5, effRec: 0.023, effRecJog: 0.3, effRecFade: 2,
  fatSprint: 0.12, fatJog: 0.05,
```

(ostatnia z nich to linia, po której wstawiamy). Wstawić:

```js
  // WYT przyspiesza powrót sił: mnożnik effRec 1 + 0,04 na punkt WYT, granice 0,6-1,4 (WYT 18 połowa po ok. 23 s,
  // WYT 5 po ok. 38 s, WYT 1 po ok. 47 s). [SZAC]
  effRecWyt: 0.04, effRecWytMin: 0.6, effRecWytMax: 1.4,
```

6 linii poniżej:

```js
  // Zmęczenie chwilowe poniżej 1e-6 liczy się jako 0, powyżej 1 - 1e-6 jako 1 (zabezpieczenie rachunku, nie kalibracja).
  fatEps: 1e-6,
  // Zapamiętany kąt kierunku biegu (stan head): poprawka kierunku z szeregu asin, gdy sinus kąta poprawki poniżej 1e-3
  // (błąd poniżej 1e-16 rad); większa poprawka liczona atan2 (zabezpieczenie rachunku, nie kalibracja).
  headEps: 1e-3,
  // Opóźnienie reakcji na nowy cel (rozdz. 2.8): 0,5 - 0,2 x (DEC + PRA - 20) / 20, granice 0,25-0,55 s. Liczone
```

Wtedy w komentarzu kalibracji zmęczenia zdanie „WYT w powrocie to osobna zmiana logiki, opisana w docs/kalibracja-m1.md”
zamienić na „WYT działa też w powrocie (effRecWyt niżej)”.

Wszystkie przypadki: WYT brak lub błędny = 10, więc recK = 1 (wywołania bez atrybutów bez zmian); granice 0,6-1,4
trzymają effRec w 0,0138-0,0322 (zawsze dodatnie); `effortStep` i `effortCore` bez zmian (czytają `params.effRec`);
szybka ścieżka stojącego w `stepMotion` woła `effortCore` z tym samym `params`, więc test szybkich ścieżek porówna to
samo; `timeToReach` nie czyta effRec. Obecny test WYT („WYT 18 męczy się wolniej”) zostaje prawdziwy; warto dopisać
test „po 30 s marszu WYT 18 ma mniej zmęczenia niż WYT 5 przy tym samym zmęczeniu startowym”. Gra bez zmian
(motion.js nie jest używany w meczu).

## Otwarte kwestie

1. Kształt rozpędzania [SZAC]: model ma stałe przyspieszenie do v_max, a prawdziwy start słabnie z prędkością
   (a = a0 x (1 - v / v_max), a0 ok. 7-8 m/s2). Skutek: 5 m o ok. 0,1 s za wolno, a prędkość na 6-15 m za wysoka;
   10-30 m w zakresie. Zmiana logiki (i wzoru timeToReach na wykładniczy) tylko jeśli pierwsze metry okażą się ważne
   w pojedynkach (krok M2), nie teraz.
2. RSA z przerwami: 10 x 30 m co 30 s daje Sdec 0,2-0,7 %, realnie 3-6 %. Pojedynczy sprint 30 m męczy w modelu za mało
   (ok. 0,05 zmęczenia po sprincie), a ciąg bez przerwy realnie męczyłby bardziej niż 3-4 % (to raczej bieg wahadłowy
   300 m). Cel fizjoterapeuty dla ciągu przyjąłem, ale to do rozstrzygnięcia z fizjoterapeutą w kroku B: albo większy
   przyrost i wyższy cel dla ciągu, albo dwa składniki zmęczenia (szybki i wolny).
3. Test 5-0-5 ok. 2,45-2,75 s, górna granica zakresu: hamowanie na celu z zapasem `arriveK` 0,9 i kroki 0,2 s dodają
   czasu. Nie zmieniam `brakeK`, bo droga zatrzymania z pełnego sprintu 3,5-4,8 m jest już raczej krótka.
4. Bieg tyłem (ok. 4,4 m/s u przeciętnego z Ekstraklasy) i bokiem (ok. 5,8 m/s): bez pewnych danych, zostawione;
   do oceny przez znawcę futbolu w kroku M2 (krok odstawny obrońcy).
5. WYT 5 daje 4,5 % zamiast 5-6 %: potrzebny nieliniowy mnożnik przyrostu albo szersze granice (zmiana logiki lub
   decyzja projektowa), do kroku B z kalibracją dystansów.
6. Bramkarz na 30 m wolniej o ok. 0,3 s niż przeciętny z pola tej samej ligi (gkSprint 0,92 i niższe SZY): górna granica
   realności, bramkarz rzadko sprintuje; bez zmian.
7. Koszt 30 ms na mecz niespełniony na tym komputerze (55-72 ms), niezależnie od stałych; sprawa programisty
   i architekta.
8. Teksty do odświeżenia przez programistę (nie są liczbami ACT.move, nie ruszałem): w `tools/ruch-m1.mjs` opis
   scenariusza „sprint-30m” mówi „ok. 4,2 s wobec 4,7 s” (teraz ok. 4,0 i 4,45 s); w teście „zwrot o 180 st.” komentarz
   „trwa około 1 s (omega0 180 st./s)” (teraz 0,8 s w krokach 0,2 s).
9. Próg „sprintu” do kroku B: przeciętny z pola w Ekstraklasie ma teraz 8,64 m/s, w III lidze 8,04 m/s; typowy próg
   systemów śledzenia 7 m/s (25,2 km/h) pasuje do obu.

## Uwaga o szybkich ścieżkach (programista, Dec 1, 2026, po przeglądzie QA)

Tory szybkiej ścieżki (zapamiętany kierunek biegu, krok stojącego) i pełnego kroku są identyczne w 8 scenariuszach
`tools/ruch-m1.mjs`; na bardzo długich przebiegach różnią się zaokrągleniami (rzędu 1e-15 na krok, z czasem rosną),
a oba tryby są powtarzalne (ten sam stan daje ten sam tor).
