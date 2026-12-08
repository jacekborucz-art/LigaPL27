# Diagnoza meczu 2D (etap B planu `docs/plan-mecz-wiernosc.md`), Dec 8, 2026

Autor: kontrola jakości (diagnoza). Tylko pomiar i wskazanie przyczyn w kodzie, bez zmian w kodzie.
Materiał: `tools/mecz2d-mecz.json` (gałąź `silnik-2d`, mecz Legia Warszawa 4:1 Lech Poznań, ziarno 1, 4231 - 433),
scenariusz `pelny-mecz` (zawodnicy co 1 s, piłka co 0,4 s) i 40 klipów; kod `src/engine/match2d/match.js`,
`teams2d.js`, `viewer.js`, liczby `ACT.match2d` w `src/engine/actions/config.js`; spec `docs/zespol-ai-2d.md`
(gałąź `wip-mecz-2`, rozdz. 0-5, 8, 10).

## Podsumowanie dla właściciela

Zawodnicy biegają w granicach fizyki (żadnych teleportów, prędkości w limicie), a bramkarz stoi tam, gdzie powinien,
więc problem nie leży w ruchu ani w piłce, tylko w decyzjach zespołu. Najgorsze: przez 37,7 z 87 minut gry (43 %)
dwóch zawodników podaje sobie piłkę tam i z powrotem, najczęściej dwaj środkowi obrońcy Legii (526 podań między nimi,
jedna seria 99 podań z rzędu, jedno posiadanie trwa prawie 10 minut). W tym czasie reszta drużyny stoi w miejscu,
rywal nie naciska, nikt nie wychodzi na pozycję, więc obraz to „dwie kropki i piłka, 20 posągów”. Do tego zawodnicy
ruszają i stają co 3 s (18 zatrzymań na minutę na zawodnika), co wygląda jak szarpany ruch robota, a nie bieg
piłkarza. W obronie dwóch partnerów często stoi jeden na drugim (napastnik Legii na ofensywnym pomocniku przez prawie
połowę czasu obrony, pomocnicy Lecha kryją tego samego rywala). Podania idą do stojących (71 %), prawie nie ma podań
w biegu ani prostopadłych (2 na mecz), a piłka jest w grze 93 % czasu, bo prawie nie wychodzi na aut. Naprawa musi
zacząć się od wyboru podania i ruchu bez piłki zespołu z piłką (pkt A1-A3), dopiero potem ma sens strojenie reszty.

## Jak mierzono

- Skrypt Node w katalogu tymczasowym (poza repo) czyta `tools/mecz2d-mecz.json` i dodatkowo uruchamia ten sam mecz
  (`playMatch`, ziarno 1, Legia - Lech, 4231 - 433, jak `tools/mecz2d.mjs`) z zapisem co 0,2 s, bez zapisu do repo.
  Zgodność sprawdzona: wynik 4:1 i pozycje w klatkach 1 s identyczne z plikiem (np. Mazurek t = 100 s: 37,23 / 32,78).
- Faza gry (ATAK / OBRONA) z posiadania liczonego ze zdarzeń kontroli piłki (podanie, odbiór, przechwyt, drybling,
  strzał, dośrodkowanie, złapanie przez bramkarza, wybicie daleko, przyznanie stałego fragmentu). Piłka martwa od
  zdarzenia przerwy (aut, od bramki, rożny, wolny, gol, złapanie) do pierwszego zagrania wznowienia.
- Linie: obrona = BO, ŚO; pomoc = DP, ŚP, OP, BP; atak = NAP, SN (odstęp liczony między średnimi `ax` linii).
- Teleport: próg 1,5 m na 1 s z zadania to zwykły marsz (53,8 % przesunięć w pliku jest większych), więc za teleport
  uznano przesunięcie większe niż prędkość sprintu zawodnika x czas + 1,5 m (1 s) albo + 0,5 m (0,2 s).

## Tabela pomiarów

| Obszar | Miara | Wynik | Oczekiwanie (spec / realny mecz) | Ocena |
|---|---|---|---|---|
| Kształt | Głębokość drużyny (od najgłębszego do najdalszego z pola), mediana | Legia ATAK 36,2 m, OBRONA 32,4 m; Lech ATAK 40,9 m, OBRONA 35,1 m | ATAK 38-50, OBRONA do 38 (2.2, 2.5) | prawie w normie |
| Kształt | Szerokość drużyny, mediana | Legia ATAK 54,2, OBRONA 43,5; Lech ATAK 55,9, OBRONA 47,5 | ATAK 54-62, OBRONA 38-46 (2.3) | w normie |
| Kształt | Odstęp obrona-pomoc / pomoc-atak (średnie linii) | Legia ATAK 23,7 / 14,0, OBRONA 20,5 / 9,2; Lech ATAK 12,6 / 25,4, OBRONA 16,6 / 14,7 | 14-22 / 14-24 (OBRONA 14-18) (2.5) | Legia OBRONA pomoc-atak za mało (napastnik na pomocniku) |
| Kształt | Czwórka obrońców w jednej linii co do 0,3 m (rozrzut `ax` < 0,3 m) | Legia ATAK 22,1 % czasu, Lech ATAK 12 % | realnie prawie nigdy (linia „żyje”) | sztywna linia |
| Tłok | Klatki z parą partnerów bliżej niż 4 m | Legia OBRONA 60,7 % (40,2 paro-s/min), Lech OBRONA 33,6 % (20,9); w ATAK 3,6 % i 4,2 % | min. 4 m (1.1 p. 3), rzadko | wada |
| Tłok | Najczęstsze pary < 4 m w obronie (1. połowa, próbki co 1 s) | Pietrzak OP - Cichocki NAP (Legia) 664 s; Lech DP-ŚP 223 s i 189 s | - | wada |
| Tłok | Pary obrońców < 4 m przy jednym rywalu (podwójne krycie tego samego) | 40 % takich par | krycie strefowe: jeden kryje jednego | wada |
| Tłok | Zawodnicy z pola w 10 m od piłki | średnio 2,3, p90 4; 6 i więcej 0,8 % czasu | brak „roju” wokół piłki | w normie |
| Ruch | Prędkość maks. (zapis i z przesunięć 0,2 s) wobec limitu sprintu zawodnika | wszyscy w limicie (7,9-9,2 m/s, limit 7,9-9,24) | do `vSprint` (ACT.move) | w normie |
| Ruch | Teleporty zawodników | 0 w grze (jedyne skoki: ustawienie do 2. połowy, t = 2820 s, celowe) | 0 | w normie |
| Ruch | Stoi (v < 0,2 m/s) przy piłce w grze | z pola 24,4 % czasu (BP 39,5 %, ŚO 28,2 %, BO 25 %); 12 i więcej z 22 stoi naraz 12,6 % czasu gry | realnie zawodnik z pola prawie nigdy nie stoi w grze | wada |
| Ruch | Zatrzymania (z > 1 m/s do < 0,2 m/s) | 18,2 na zawodnika na minutę (co ok. 3 s) | ciągły ruch, rzadkie pełne zatrzymania | wada |
| Ruch | Rozkład prędkości z pola (w grze) | stoi 24,4 %, marsz 16,9 %, trucht 29,3 %, bieg 18,3 %, sprint (>= 6 m/s) 11,1 % | sprint ok. 3-5 % czasu, stania prawie brak | wada |
| Ruch | Dystans na zawodnika z pola | 11,4-16,1 km, ŚP Lecha (Dudziak) 23,5 km (sprint 567 s) | 10-12 km (1.1 p. 2) | za dużo |
| Ruch | Podążanie (para < 6 m, ten sam kierunek, > 2 m/s, >= 5 s) | 10 epizodów, 57 s na mecz | rzadko | w normie |
| Ruch | Poza strefą (> 15 m od miejsca w formacji względem środka drużyny) | NAP Legii 85,8 % czasu (40 epizodów >= 10 s), NAP Lecha 58,8 %; pozostali 2-21 % | rzadko | wada tylko u napastników |
| Ruch | Wbiegi do przodu (> 5 m/s, >= 1,5 s, w posiadaniu) | 27-42 na zawodnika ataku | są | w normie, ale nie wykorzystywane (niżej) |
| Piłka | Prędkość w ruchu (0,2 s): mediana / p90 / p99 | 10,5 / 14,8 / 19,7 m/s | podania 8-20 m/s, strzały 21-28 | w normie |
| Piłka | Skoki piłki (> 35 m/s albo > 8 m w 0,2 s) | 16 klatek > 35 m/s, 13 skoków > 8 m: po golu do środka (ok. 51 m, 5 razy), po bloku strzału na blokującego (20-26 m, 2 razy), po obronie na rożny (30-32 m), na rzut od bramki (7-10 m), rożny (15 m) | piłka nie skacze (3.) | wada |
| Piłka | Piłka poza boiskiem w klatkach | 0 klatek (piłka nigdy nie jest pokazana za linią) | krótko widoczna za linią | drobne |
| Piłka | Piłka nieruchoma w powietrzu >= 1 s | 2 epizody, 2,8 s (bramkarz z piłką w rękach, z = 1) | dopuszczalne | w normie |
| Piłka | Odstęp piłka - prowadzący w podglądzie (interpolacja 1 s / 0,4 s) | mediana 0,45 m, p90 0,65 m | piłka przy nodze | w normie |
| Piłka | Gole z dziwnych pozycji | 1 z 5: samobój po bloku strzału z 27 m (8. min, piłka odbita w stronę bramki, zapisana na blokującego) | samobój po bloku rzadko | wada |
| Przebieg | Podania | 1518 (17,4 na minutę gry), celność 90,4 % (751/820 i 634/713) | 800-900, 78-84 % (rozdz. 8) | wada |
| Przebieg | Podania zwrotne A -> B -> A (do 6 s) | 854 z 1518 (56,3 %); para ŚO-ŚO Legii 526 podań; 10 par = 77 % podań | rzadko | wada krytyczna |
| Przebieg | Serie >= 4 podań w jednej parze tam i z powrotem | 62 serie, 37,7 min (43 % czasu gry), najdłuższa 99 podań (23.-28. min) | brak | wada krytyczna |
| Przebieg | Podania wg podającego | ŚO 754 (50 %), ŚP 249, BO 207, DP 132, BP 100, SN 23, BR 20, NAP 18, OP 15 | ciężar w środku pola | wada |
| Przebieg | Odbiorca w chwili podania | stoi (< 0,5 m/s) 71 %, biegnie (> 3 m/s) 8 %, mediana 0 m/s | podania do zawodników w ruchu (3.) | wada |
| Przebieg | Kierunek podań | do tyłu 28 %, do przodu (> 5 m) 27 %, reszta w poprzek | - | dużo w poprzek |
| Przebieg | Prostopadłe / spalone / dośrodkowania / długie | 2 / 0 / 15 / 124 | 8-12 / ok. 4 / 28-36 / 50-80 | wada (mało gry do przodu) |
| Przebieg | Posiadania (zmiany drużyny) | 131, 1,5 na minutę gry | ok. 2-3 na minutę | za mało |
| Przebieg | Długość posiadania | średnio 43 s, mediana 20,4 s, p90 102,6 s, maks. 586,6 s | mediana ok. 10-15 s | wada |
| Przebieg | Podań na posiadanie | średnio 11,6, mediana 5, p90 32, maks. 184; 31 % posiadań >= 10 podań | ok. 3-5 | wada |
| Przebieg | Zmiany posiadania wg zdarzenia | odbiór 58, przechwyt 19, aut 18, od bramki 8, podanie 12, obrona 6, drybling 6, inne 4 | - | sens mają |
| Przebieg | Wznowienia | 53 (aut 18, wolne 19, od bramki 8, rożne 3, gole 5) | ok. 90-100 (auty 35-40, od bramki ok. 16, rożne ok. 9, wolne ok. 25) | za mało |
| Przebieg | Piłka w grze | 1. połowa 43,8 z 47,0 min, 2. połowa 43,6 z 47,0 min (93 %) | ok. 55-60 min na mecz (ok. 60 %) | brak rytmu |
| Bramkarz | Odległość od linii bramkowej | OBRONA: mediana 4 m, 97,6 % (Legia) i 97,7 % (Lech) czasu do 6 m; ATAK: mediana 10 m; maks. 17,1 i 15,2 m | OBRONA 2,5-6 m, ATAK 5-12 m (1.2) | w normie |
| Bramkarz | Stoi w miejscu | 77,7 % czasu gry | bramkarz dużo stoi | w normie |

## Porównanie z oczekiwaniami jakościowymi

| Oczekiwanie | Stan | Jak często naruszone |
|---|---|---|
| Zawodnicy trzymają formację | Szerokość i głębokość w normie; wyjątek: napastnik Legii w obronie stoi na ofensywnym pomocniku | NAP Legii 85,8 % czasu poza miejscem; para OP-NAP < 4 m 664 s w 1. połowie |
| Obrońcy ruszają się razem | Tak, ale za sztywno: czwórka w jednej linii co do 0,3 m 22 % czasu ataku Legii (stoi na granicy `L` = 30) | 22,1 % / 12 % czasu ataku |
| Napastnicy wbiegają w wolne pole | Wbiegi są (27-42 na zawodnika), ale piłka do nich nie idzie | 2 prostopadłe na mecz, 0 spalonych |
| Podania do zawodników w ruchu | Nie: 71 % podań do stojącego | 1078 z 1518 podań |
| Zawodnicy wychodzą do podania (trójkąty, oferowanie się) | Brak tej mechaniki; pozycja w ataku to stała funkcja piłki i linii | cały czas; widać w seriach ping-ponga (stoi 33 % zawodników) |
| Rywal naciska posiadacza | W seriach ping-ponga nikt nie naciska środkowych obrońców | 37,7 min gry |
| Ruch płynny, bez szarpania | Ruch „start-stop” co ok. 3 s | 18,2 zatrzymania na zawodnika na minutę |
| Piłka nie skacze | Skacze po golu, bloku, obronie na rożny, rzucie od bramki | 13 skoków > 8 m w 0,2 s |
| Rytm meczu (przerwy, wznowienia) | Za mało przerw, piłka w grze 93 % | 53 wznowienia zamiast ok. 90-100 |

## Wady według ważności

A = naprawić przed jakimkolwiek oglądaniem, B = ważne, C = później. Miejsca w kodzie: `match.js` = `src/engine/match2d/match.js`,
`config.js` = `src/engine/actions/config.js`.

### A1. Ping-pong w parze (pochłaniający stan „podaj temu, kto stoi wolny”)

- Pomiar: 56,3 % podań wraca do podającego, 37,7 min gry w seriach tej samej pary, seria 99 podań, posiadanie 586,6 s,
  1518 podań (spec 800-900), 50 % podań od ŚO, celność 90,4 %.
- Mechanizm: wstępna ocena kandydatów nagradza wolnego odbiorcę (`open` do najbliższego rywala) i krótką odległość,
  a nie ruch ani postęp akcji (`match.js:515-527`, wzór w `:526`); podanie bezpieczne wygrywa przy `d <= 18` i `pOk >= 0,8`
  (`match.js:550-551`, `config.js:756`); podanie długie jest usuwane, gdy istnieje jakiekolwiek bezpieczne
  (`match.js:574-576`); prowadzenie w S1 zablokowane przy rywalu z `Dt <= 0,8 s` (`match.js:595-597`). Pomocnicy i boczni
  są kryci na 2 m (`markTarget`, `match.js:326-338`), więc jedynym wolnym jest drugi ŚO. Nie ma reguły „nie oddawaj od razu
  temu, od kogo dostałeś” ani zmęczenia opcji. Po podaniu odbiorca trzyma piłkę 1,6-2,0 s jako wolny
  (`match.js:234-235`, `freeR`/`freeExtra` `config.js:730`), więc rytm to jedno podanie co ok. 3,2 s w nieskończoność.
- Rywal tego nie przerywa: pressing startuje tylko, gdy w 20 m od piłki jest co najmniej 3 broniących (`needN`, `needR`,
  `match.js:402-415`, `config.js:748`), a przy ŚO rywala jest zwykle 1-2 (napastnik i skrzydłowy).
- Co widzi właściciel: przez długie minuty dwie kropki w obronie przerzucają piłkę 13 m w poprzek, wszyscy inni stoją,
  mecz „nie toczy się”.

### A2. Zespół z piłką nie wychodzi do podania (brak oferowania się i ruchu odbiorców)

- Pomiar: 71 % podań do stojącego, 8 % do biegnącego; 2 prostopadłe, 0 spalonych, 15 dośrodkowań (spec 28-36);
  w seriach ping-ponga 33 % wszystkich zawodników stoi; 12 i więcej z 22 stoi naraz 12,6 % czasu gry.
- Mechanizm: pozycja w ataku jest stałą funkcją piłki i linii (`shapeTarget`, `match.js:296-320`): ŚO `a = min(L, 52)`
  (`:300`), BO `a = L`, gdy piłka nie po ich stronie albo `bx <= 40` (`:301`), DP `a = L + 16` przy `bx < 40` (`:302`),
  bez reguły 1.6 spec („oferuje się 12-18 m w trójkącie, zawsze dwie opcje”) ani 1.7 (OP 8-14 m od piłki). Linia `L` w
  ataku jest obcięta od dołu do 30 (`lineAtt`, `match.js:267`, `config.js:735`), więc przy piłce u ŚO na `ax` ok. 30 cała
  czwórka stoi równo na 30, a DP na 46, pod kryciem. Biegi za linię startują tylko przy prowadzeniu piłki
  (`startRuns` wołane w `match.js:642`, warunki `:658-669`) i w kontrze (`:252-261`); prostopadłe tylko do zawodnika
  z aktywnym biegiem (`match.js:556`).
- Co widzi właściciel: piłka krąży między stojącymi ludźmi, nikt nie „pokazuje się” do gry, brak akcji do przodu.

### A3. Ruch „start-stop” (szarpany chód robota)

- Pomiar: 18,2 zatrzymania na zawodnika na minutę; przebieg prędkości typowo 0 - 1,2 - 2,4 - 1,1 - 0 co ok. 1,2 s
  albo rozpędzenie do 7-8,8 m/s i hamowanie do 0 co ok. 3 s; 24,4 % czasu w grze zawodnik z pola stoi; sprint 11,1 %
  czasu; dystans 11,4-16,1 km, jeden zawodnik 23,5 km.
- Mechanizm: `setTarget` (`match.js:362-371`) zmienia cel tylko po przesunięciu > 1,5 m albo co 1,2 s (`tgtHyst`,
  `tgtHoldT`, `config.js:744`), zawsze z `stop = true` (`:368`), a prędkość wybiera z odległości do celu
  (> 12 m sprint, 4-12 m 80 % sprintu, < 4 m 55 % sprintu, czyli ok. 4,7 m/s nawet na 1,5 m poprawki). Zawodnik dobiega,
  staje, po 1,2 s dostaje nowy cel i znów rusza. Dodatkowo separacja partnerów co krok przesuwa cel względem bieżącej
  pozycji partnera (`match.js:1221-1229`), co dokłada drgań celu.
- Co widzi właściciel: zawodnicy „skaczą” krótkimi zrywami i zamierają, cała drużyna pulsuje zamiast płynnie
  przesuwać się z piłką.

### B1. Dwóch zawodników w jednym miejscu (napastnik na pomocniku, podwójne krycie)

- Pomiar: Legia w obronie ma parę < 4 m w 60,7 % klatek, Lech 33,6 %; OP-NAP Legii 664 s w 1. połowie;
  40 % par < 4 m to dwóch broniących przy tym samym rywalu; NAP Legii 85,8 % czasu poza swoim miejscem.
- Mechanizm: w obronie NAP dostaje `a = min(L + 38, max(L + 28, 50))` (`match.js:288`), a OP `L + 28` (`defUp.OP`,
  `config.js:739`), oba z `ay` blisko 34, więc przy `L >= 22` stoją w tym samym punkcie (wartość `defUp.NAP: 34` jest
  przez to martwa). Krycie (`markTarget`, `match.js:326-338`) wybiera najbliższego rywala w 7-8 m bez wyłączności, więc dwóch
  broniących kryje tego samego (u Lecha DP i ŚP).
- Co widzi właściciel: dwie kropki zlane w jedną, dziury w strukturze obok, „za mało zawodników” na boisku.

### B2. Skoki piłki przy przerwach i bloku

- Pomiar: 13 skoków > 8 m w 0,2 s: po golu piłka od razu na środku (ok. 51 m, 5 razy), po bloku strzału piłka przenosi
  się na blokującego (20-26 m, 2 razy), po obronie na rożny do chorągiewki (30-32 m), rzut od bramki (7-10 m).
- Mechanizm: `setDead` od razu ustawia piłkę w miejscu wznowienia (`match.js:975-976`, gol: `goalScored` `:1120-1125`,
  rożny `awardCorner` `:1114-1119`); blok strzału ustawia piłkę w punkcie bloku bez lotu (`match.js:760-761`).
- Co widzi właściciel: piłka znika i pojawia się gdzie indziej; przy bloku wygląda, jakby strzał „teleportował” się
  do obrońcy.

### B3. Samobój po bloku strzału

- Pomiar: 1 z 5 goli (8. min) to samobój po bloku strzału z 27 m; blok zdarza się w 8 z 30 strzałów.
- Mechanizm: odbicie po bloku ma kierunek `plan.dir + 180 st. +- 150 st.` (`match.js:762`, `blockDeg: 150` w
  `config.js:769`), czyli może lecieć nawet 30 st. od pierwotnego kierunku na bramkę; ostatnim dotykającym jest
  blokujący (`launch(..., q, ...)` `:763`), więc gol liczy się jako samobój (`match.js:1148-1149`).
- Co widzi właściciel: obrońca „blokuje”, a piłka i tak wpada do bramki jako jego samobój; nienaturalne.

### B4. Brak rytmu meczu (za mało przerw w grze)

- Pomiar: piłka w grze 93 % czasu (87,4 z 94 min), 53 wznowienia (auty 18, od bramki 8, rożne 3), realnie ok. 90-100
  i ok. 60 % czasu efektywnego.
- Mechanizm: skutek A1-A2 (krótkie, bardzo celne podania w poprzek, 90,4 % celności, piłka prawie nie trafia w aut),
  nie osobny błąd; czasy przerw (`deadT`, `config.js:726`) są rozsądne (aut śr. 5,1 s, wolny 7 s, gol 15 s).
- Co widzi właściciel: brak „oddechu” meczu: nie ma autów, rożnych, przerw, nic się nie zmienia.

### B5. Za dużo biegania i sprintu

- Pomiar: dystans 11,4-16,1 km (ŚP Lecha 23,5 km, 567 s sprintu powyżej 6 m/s), sprint 11,1 % czasu zawodników z pola.
- Mechanizm: progi prędkości z odległości w `setTarget` (`match.js:367`) i sprint w każdym `sprintTo` przy pressingu
  i odcinaniu (`match.js:372-377`, `:426-437`); pressing ciągły do 8 s i nowy po 3 s przerwy (`match.js:423`,
  `pressMaxT`). Spec 1.1 p. 2 zakłada 11-12 km.
- Co widzi właściciel: część zawodników biega bez przerwy pełnym sprintem bez widocznego celu.

### C1. Sztywna, równa linia obrony

- Pomiar: czwórka obrońców w jednej linii co do 0,3 m przez 22,1 % czasu ataku Legii i 12 % Lecha.
- Mechanizm: ŚO i BO dostają to samo `a = L` (`match.js:300-301`) obcięte do 30 (`config.js:735`).
- Co widzi właściciel: cztery kropki równo jak od linijki, nieruchome.

### C2. Piłka nigdy nie jest widoczna za linią

- Pomiar: 0 klatek z piłką poza boiskiem.
- Mechanizm: `outCheck` reaguje w pierwszym kroku za linią i `setDead` od razu przenosi piłkę na miejsce wznowienia
  (`match.js:1128-1158`, `:975-976`).
- Co widzi właściciel: aut lub rzut od bramki „bez wyjścia piłki”; drobne.

### C3. Pozostałe statystyki poza zakresem spec (do kalibracji po A i B)

- Prostopadłe 2 (spec 8-12), spalone 0 (ok. 4), dośrodkowania 15 (28-36), rożne 3 (ok. 9), wejścia 127 (35-50).
  Większość wynika z A1-A2; liczyć ponownie po naprawie.

## Co działa (nie ruszać przy naprawie)

- Model ruchu M1: prędkości w limicie, brak teleportów, płynne zakręty; podgląd dobrze łączy piłkę z prowadzącym
  (mediana 0,45 m w interpolacji 1 s / 0,4 s).
- Piłka: prędkości podań i strzałów wiarygodne (mediana 10,5 m/s, p99 19,7 m/s), brak piłki „wiszącej” w powietrzu
  poza bramkarzem z piłką w rękach.
- Bramkarz: w obronie 97,6-97,7 % czasu do 6 m od linii, w ataku ok. 10 m (zgodnie z 1.2).
- Szerokość i głębokość drużyn w zakresach spec; brak roju wokół piłki (średnio 2,3 zawodnika z pola w 10 m).

## Kolejność naprawy (propozycja do decyzji architekta)

1. A1 + A2 razem (wybór podania i ruch odbiorców zespołu z piłką), bo jedno bez drugiego nie zmieni obrazu.
2. A3 (płynny ruch do celu: ciągłe śledzenie celu bez zatrzymań i prędkość nie z samej odległości).
3. B1-B3, potem pomiar B4-B5 i C ponownie tym samym skryptem (opis metody wyżej) przed kalibracją.
