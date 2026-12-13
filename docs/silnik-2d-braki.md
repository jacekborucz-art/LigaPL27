# Mecz 2D: czego brakuje i ile pracy zostało (Dec 13, 2026)

Autor: ekspert piłkarski i analityk silnika meczu 2D (agent Opus). Tylko dokument, bez zmian w kodzie i w grze.
Miarą jest prawdziwa piłka (Ekstraklasa), nie inna gra. FM2005 był tylko inspiracją pomysłów (`docs/fm2005-*.md`),
żadnych liczb ani kodu z niego tu nie ma.

Oznaczenia: [SZAC] = szacunek (liczba z wiedzy o lidze albo ocena kosztu, bez świeżego pomiaru danych ligowych),
[POM] = zmierzone w tym dokumencie. Wszystkie wartości docelowe dla ligi są [SZAC], bo w repo nie ma pobranych danych
meczowych Ekstraklasy; to rzędy wielkości z sezonów ostatnich lat, wystarczające do oceny „jest blisko” albo „daleko”.

## 1. Stan dzisiaj

Mecz 2D (`src/engine/match2d/`: `match.js`, `flow.js`, `setpieces.js`, liczby w `ACT.match2d` w
`src/engine/actions/config.js`) rozgrywa cały mecz 22 zawodników w krokach 0,2 s: ruch z przyspieszeniem i zmęczeniem
szybkości, pozycjonowanie bloku z linią obrony, pressing i kontrpressing, podania, prostopadłe, długie, dośrodkowania,
strzały z blokiem i bramkarzem, spalony, auty, od bramki, rożne, rzuty wolne z murem i karne. Od Dec 13 na gałęzi
`wip-zespol-2d` (głowa 9ef56f5, jeszcze nie scalona do `silnik-2d`) przepływ decyzji zawodnika jest włączony domyślnie
(`ACT.match2d.flow: true`): zawodnik widzi tylko swoje pole widzenia, z opóźnieniem reakcji, i wybiera jedną akcję
przez porównanie użyteczności. Pomiar [POM] (Legia 4-2-3-1 - Lech 4-3-3, ziarna 1-20, `node tools/mecz2d-diag.mjs 1-20`
plus licznik statystyk z tych samych meczów): gole 2,85, strzały 28,8 (celne 34,9 %), podania 824 (celność 79,9 %),
rożne 9,7, auty 37,9, od bramki 18,7, spalone 3,0, dośrodkowania 37,5, piłka w grze 56,4 min, 11,1 km na zawodnika.

Testy (`tests/mecz2d.test.mjs`, 16 testów): mecz kończy się bez błędu, powtarzalność ziarna, gole 0-8, ping-pong poniżej
25 %, płynny ruch, brak nakładania i skoków piłki, mur i karny zgodne z przepisami, dwie taktyki dają inny przebieg.
Cała kalibracja była robiona na jednej parze ustawień (4-2-3-1 przeciw 4-3-3) i jednej parze drużyn o podobnej sile.
Poza silnikiem 2D zostaje: prawdziwy mecz w grze nadal liczy stary silnik (`src/engine/match/`), mecz 2D widać tylko
w narzędziach, testach i podglądzie; w meczu 2D nie ma kartek, kontuzji, zmian, przewagi własnego boiska, pogody
ani stanu murawy.

## 2. Tabela miar wobec prawdziwej piłki (Ekstraklasa)

Obie drużyny razem, na mecz. Wynik: Legia 4-2-3-1 - Lech 4-3-3, ziarna 1-20, przepływ włączony [POM]. Status: spełnione,
na granicy (w pobliżu progu albo cel niepewny), niespełnione. Rozrzut 20 meczów jest duży (gole +-0,3, rożne +-1,
celne strzały +-3 pkt proc.), więc „na granicy” na 20 ziarnach wymaga potwierdzenia na 120+.

| Miara | Cel (liga) | Wynik 1-20 | Status | Powód piłkarski |
|---|---|---|---|---|
| Gole | 2,6-3,0 [SZAC] | 2,85 | spełnione | Ekstraklasa od lat ok. 2,7-2,9 gola na mecz |
| Remisy / 0:0 | ok. 25-28 % / 6-9 % [SZAC] | 25 % / 5 % | spełnione (tylko ta para ustawień, niżej rozdz. 3) | liga wyrównana, dużo remisów |
| Strzały | 23-27 [SZAC] | 28,8 | niespełnione (za dużo) | za łatwo o pozycję strzelecką, część strzałów to strzały „z musu” |
| Celne strzały | 33-37 % [SZAC] | 34,9 % | spełnione | co trzeci strzał w światło bramki |
| Gole na strzał | 0,10-0,12 [SZAC] | 0,099 | na granicy | skutek nadmiaru słabych strzałów |
| Strzały zablokowane | 22-28 % strzałów [SZAC] | 18 % (5,2) | niespełnione | w lidze co czwarty strzał trafia w ciało obrońcy |
| Strzały głową | 12-18 % strzałów [SZAC] | 7,6 % (2,2) | niespełnione | dośrodkowań dużo, a główek mało: piłka w polu karnym nie trafia na głowę |
| Obrony bramkarza | ok. 68-73 % celnych [SZAC] | 73 % | na granicy (górny skraj) | |
| Podania | 800-900 (decyzja właściciela) | 824 | spełnione | |
| Celność podań | 76-80 % (znawca), 78-84 % (spec) | 79,9 % | spełnione | |
| Podania zwrotne w 6 s | rzadko, test do 25 % | 3,0 % | spełnione | |
| Przyjęcie w biegu (odbiorca > 3 m/s) | brak danych ligowych; [SZAC] 35-50 % | 29,2 % | na granicy (cel niepewny) | w lidze podania idą w tempo, w nogę biegnącego |
| Prostopadłe | 3-6 [SZAC] (spec 8-12 jest za wysoko wobec liczb typu Opta) | 1,55 | niespełnione | brak gry za linię obrony z głębi |
| Długie podania (30-60 m) | definicje różne; [SZAC] 70-120 | 95 | na granicy (cel niepewny) | |
| Dośrodkowania | 30-40 [SZAC] | 37,5 | spełnione | |
| Celność dośrodkowań | 22-28 % [SZAC] | nie mierzone | brak miary | |
| Spalone | 3-5 [SZAC] | 2,95 | na granicy | brak świadomej pułapki ofsajdowej |
| Zmiany posiadania | ok. 180-230 [SZAC] | 170 | na granicy | posiadania trochę za długie |
| Rożne | 9-10,5 [SZAC] | 9,7 | spełnione | |
| Auty | 38-44 [SZAC] | 37,9 | na granicy | |
| Od bramki | 15-19 [SZAC] | 18,7 | spełnione | |
| Faule | 24-28 [SZAC] | 17,9 | niespełnione | faul tylko przy odbiorze; brak przytrzymań, fauli w powietrzu, taktycznych |
| Żółte / czerwone kartki | 4-5 / 0,15-0,25 [SZAC] | 0 / 0 | niespełnione (brak) | w meczu 2D nie ma kartek |
| Karne | 0,25-0,40 [SZAC] | 0,35 | spełnione | |
| Gole ze stałych fragmentów (z karnymi) | 25-33 % goli [SZAC] | 40 % (1,15) | niespełnione (za dużo) | stałe fragmenty za skuteczne wobec gry otwartej |
| Piłka w grze | 52-58 min [SZAC] | 56,4 min z 94 | spełnione | |
| Dystans zawodnika z pola | 10-12 km [SZAC] | 11,1 km | spełnione | |
| Zatrzymania / stanie w grze | test: < 10 na min / < 18 % | 6,5 / 7,1 % | spełnione | ruch płynny |
| Prędkość maks. | do 9,5 m/s [SZAC] | 9,24 m/s | spełnione | |
| Tłok (partner < 4 m) | dawny cel < 7 % | 6,6 % | spełnione | |
| Nakładanie (partner < 2 m poza walką) | < 2 % (test < 3 %) | 1,2 % | spełnione | |
| Linia obrony równa (+-3-5 m od średniej) | >= 80 % klatek [SZAC] | 75,6 % | niespełnione (blisko) | linia za często „poszarpana” |
| Środek drużyny za piłką (korelacja) | > 0,8 [SZAC] | 0,72 | niespełnione (blisko) | blok przesuwa się za piłką za słabo |
| Długość bloku obrona / atak | 25-35 / 35-50 m [SZAC] | 26,6 / 33,4 m | obrona spełnione, atak na granicy | w ataku blok za krótki |
| Pressing po stracie (rywal w 6 m po 1,5 s) | brak danych ligowych; [SZAC] 50-70 % | 68,4 % | spełnione | |
| Więcej niż 2 doskakujących | < 10 % [SZAC] | 0,9 % | spełnione | |
| Skoki piłki | 0 | 0 | spełnione | |
| Samobóje | ok. 0,05-0,1 [SZAC] | 0,05 | spełnione | |
| Przewaga własnego boiska (gosp. / remis / goście) | ok. 43 / 27 / 30 % [SZAC] | brak mechanizmu | niespełnione (brak) | w lidze gospodarz wygrywa wyraźnie częściej |
| Siła drużyny przekłada się na wynik | faworyt (o klasę lepszy) wygrywa ok. 50-55 % [SZAC] | Legia - Radomiak 30 % wygranych (40 meczów) | niespełnione | niżej rozdz. 3, luka 2 |
| Wynik zależny od ustawienia w granicach ligi | gole 2,2-3,4 przy każdej parze ustawień [SZAC] | 1,4-3,6 | niespełnione | niżej rozdz. 3, luka 1 |

## 3. Czego brakuje (od najważniejszego dla piłki)

Koszt w dniach pracy agenta z jednym przeglądem (mały do 2 dni, średni 3-6, duży 7+), wszystko [SZAC]. Ryzyko = co może
się zepsuć wśród miar już spełnionych.

### 1. Ustawienia inne niż 4-2-3-1 przeciw 4-3-3 (najważniejsze)

- Powód: gracz wybiera ustawienie; jeśli 3-5-2 nie strzela, a 4-4-2 traci gole seriami, gra uczy złej piłki.
- W lidze: każde typowe ustawienie (4-4-2, 3-5-2, 4-2-3-1, 4-3-3) daje mecze w zbliżonym zakresie goli; różnice są
  w stylu (więcej dośrodkowań z wahadeł, więcej gry środkiem), nie w tym, czy drużyna w ogóle strzela.
- U nas [POM], ziarna 1-20, Legia - Lech:
  - 3-5-2 przeciw 4-2-3-1: gole 1,85 (Legia 0,35 na mecz), 0:0 w 6 z 20 meczów, dośrodkowania 20, prostopadłe 0,35;
    wahadła nie dają szerokości w ataku, dwóch napastników nie dostaje piłki.
  - 4-4-2 przeciw 4-2-3-1: gole 3,6 (rywal 2,3 na mecz), strzały 35; dwójka środkowych pomocników przegrywa środek
    z trójką, ofensywny pomocnik rywala stoi wolny między liniami.
  - 4-2-3-1 przeciw 4-2-3-1 (te same drużyny): gole 1,4, strzały 18,5, rożne 6,4, 0:0 w 3 z 20.
  - 4-3-3 gospodarzy przeciw 4-2-3-1: gole 3,4, strzały 31,9.
- Koszt: duży, 5-8 dni [SZAC] (ustawienie wahadeł i dwójki napastników, krycie między liniami, kalibracja na macierzy
  ustawień zamiast jednej pary).
- Ryzyko dla spełnionych miar: wysokie; każda zmiana bloku rusza gole, strzały, rożne i tłok przy 4-2-3-1 - 4-3-3.
  Dlatego najpierw narzędzie, które mierzy wszystkie pary naraz.

### 2. Siła drużyny i przewaga własnego boiska

- Powód: sezon ligowy ma sens tylko wtedy, gdy lepsza drużyna częściej wygrywa, a u siebie gra się łatwiej.
- W lidze: gospodarz wygrywa ok. 43 %, remis ok. 27 %, goście ok. 30 % [SZAC]; faworyt o klasę lepszy wygrywa około
  połowy meczów, przegrywa co piąty [SZAC].
- U nas [POM]: Legia (średnia ocena 11 najlepszych 12,9) z Radomiakiem (11,6), oba 4-2-3-1, 40 meczów (20 u siebie,
  20 na wyjeździe): Legia wygrywa 30 %, remisuje 35 %, przegrywa 35 %; na wyjeździe w Radomiu 0:0 w 9 z 20 meczów.
  Przy dużej różnicy (Legia z Sandecją, 8,9) Legia wygrywa 16 z 20 i nie przegrywa, więc duża różnica działa, mała nie.
  Część winy ma luka 1 (lustrzane 4-2-3-1 daje mało goli, a przy mało golach wygrywa los). Przewagi własnego boiska
  nie ma w kodzie wcale.
- Koszt: średni, 3-5 dni [SZAC] (wpływ cech na pojedynek, przyjęcie i decyzję sprawdzony na 200+ meczach; przewaga
  gospodarza jako mały wpływ kibiców na pewność decyzji i na sędziego, nie stała premia do wyniku).
- Ryzyko: średnie; ruszy gole i rozkład wyników, nie powinno ruszyć ruchu i kształtu.

### 3. Sędzia: faule, kartki, korzyść

- Powód: faule i kartki zmieniają mecz (gra w dziesiątkę, ostrożny obrońca z żółtą kartką, rzuty wolne pod polem
  karnym); bez nich nie ma też części stałych fragmentów.
- W lidze: 24-28 fauli, 4-5 żółtych, ok. 0,2 czerwonej na mecz [SZAC]; faule rosną w drugiej połowie; sędzia daje
  korzyść.
- U nas [POM]: 17,9 fauli (tylko przy odbiorze piłki), 0 kartek, brak korzyści, brak fauli taktycznych (przerwanie
  kontry), w powietrzu i przy przytrzymaniu.
- Koszt: średni, 4-6 dni [SZAC] (nowe źródła fauli, kartka z rodzaju faulu i miejsca, gra w dziesiątkę, korzyść).
- Ryzyko: średnie; więcej fauli to więcej rzutów wolnych i goli ze stałych fragmentów, które już są za wysokie
  (luka 4); trzeba robić razem.

### 4. Jakość strzałów, bloki i gole ze stałych fragmentów

- Powód: gol musi wynikać z dobrej sytuacji; za dużo strzałów i za mało bloków to obraz meczu „strzał co chwila”.
- W lidze: 23-27 strzałów, co czwarty zablokowany, 12-18 % strzałów głową, gole ze stałych fragmentów 25-33 % [SZAC].
- U nas [POM]: 28,8 strzałów, zablokowane 18 %, głową 7,6 %, ze stałych fragmentów 40 % goli. Dośrodkowań jest dość
  (37,5), ale rzadko kończą się główką: piłka trafia częściej w nogi albo wychodzi na rzut od bramki.
- Koszt: średni, 3-5 dni [SZAC] (wyższy próg wartości strzału z gry, obrońca wchodzący w linię strzału, pojedynek
  główkowy w polu karnym, obrona stałych fragmentów).
- Ryzyko: średnie; gole i celne strzały są dziś w normie, więc każda zmiana musi zostawić gole 2,6-3,0.

### 5. Zmęczenie, zmiany i 90 minut jako całość

- Powód: druga połowa wygląda inaczej niż pierwsza: zmęczenie, zmiany, więcej goli pod koniec.
- W lidze: ok. 55 % goli w drugiej połowie, ok. 20-25 % goli po 75. minucie [SZAC]; 4-5 zmian na drużynę.
- U nas: zmęczenie obniża tylko szybkość i chęć sprintu; brak zmian, brak spadku jakości decyzji i techniki z
  wysiłkiem; rozkład goli w czasie nie jest mierzony.
- Koszt: średni, 4-6 dni [SZAC] (zmęczenie wpływa na błąd podania, przyjęcia i decyzję; zmiany według prostych zasad
  trenera; pomiar goli wg kwadransów).
- Ryzyko: niskie do średniego; dotyczy głównie drugiej połowy.

### 6. Wybór podania i przyjęcie w ruchu

- Powód: piłka w tempo do biegnącego to podstawa płynnej gry; prostopadłe i zmiana strony tworzą sytuacje.
- W lidze: prostopadłych kilka na mecz [SZAC], większość podań w ataku do zawodnika w ruchu, gra na trzeciego.
- U nas [POM]: prostopadłe 1,55, przyjęcie w biegu 29 %, brak gry na trzeciego i z pierwszej piłki.
- Koszt: średni, 3-5 dni [SZAC].
- Ryzyko: średnie; celność podań i zwroty są w normie i łatwo je zepsuć.

### 7. Struktura pressingu i bloku

- Powód: drużyna broni razem: linia równa, blok przesuwa się za piłką, pressing ma wyzwalacz i asekurację.
- U nas [POM]: linia równa 75,6 % (cel 80 %), korelacja środka drużyny z piłką 0,72 (cel 0,8), blok w ataku 33,4 m
  (cel 35-50 m). Pressing po stracie w normie (68 %).
- Koszt: mały do średniego, 2-4 dni [SZAC].
- Ryzyko: średnie; tłok i strzały zależą od bloku.

### 8. Spalony: pułapka i błąd sędziego liniowego

- Powód: wysoka linia i pułapka ofsajdowa to świadoma taktyka; sędzia liniowy myli się w obie strony.
- U nas: spalone 3,0 (w normie, na granicy), ale linia nie wychodzi świadomie przed podaniem; sędzia tylko nie widzi
  8 % spalonych (`refSee`), nigdy nie odgwiżdże spalonego, którego nie było. Brak VAR przy golu ze spalonego.
- Koszt: mały, 2-3 dni [SZAC].
- Ryzyko: niskie.

### 9. Stałe fragmenty: rożne, wolne, auty, od bramki

- Powód: różnorodność wykonania (krótki rożny, długi aut, wolny pośredni, rozegranie od bramki krótko albo długo
  zależnie od pressingu rywala).
- U nas: rożne z podziałem 60/25/15 % (pole bramkowe, krawędź, krótko), mur i karny dobrze; aut tylko krótki
  (do 25 m), od bramki bez decyzji krótko/długo z oceny pressingu, brak wolnych pośrednich.
- Koszt: średni, 3-4 dni [SZAC].
- Ryzyko: średnie dla goli ze stałych fragmentów (luka 4).

### 10. Bramkarz: rozegranie i obrona

- Powód: bramkarz zaczyna akcję i broni dośrodkowań, nie tylko strzałów.
- U nas: obrony 73 % celnych strzałów (w normie, górny skraj); rozegranie ręką do 35 m i długie wybicia bez oceny
  pressingu; brak piąstkowania i wyjść do dośrodkowania jako decyzji.
- Koszt: średni, 3-4 dni [SZAC].
- Ryzyko: niskie do średniego (strzały głową i rożne).

### 11. Kontuzje

- W lidze: ok. 0,3-0,5 zejścia z urazem na mecz [SZAC]. U nas: brak.
- Koszt: mały, 1-2 dni [SZAC] (z pojedynku i zmęczenia, razem ze zmianami z luki 5). Ryzyko: niskie.

### 12. Pogoda i murawa

- W lidze: mecze w lutym i marcu na ciężkich boiskach, deszcz, wiatr; mniej podań po ziemi, więcej błędów przyjęcia.
- U nas: brak.
- Koszt: mały do średniego, 2-3 dni [SZAC] (jedno miejsce, które zmienia tarcie piłki, błąd przyjęcia i lot).
- Ryzyko: niskie, jeśli domyślnie „dobra pogoda” daje mecz bez zmian.

## 4. Realistyczny plan do końca

Dni pracy [SZAC], każda faza z testem wyjścia na co najmniej 120 ziarnach (gole, strzały i wynik) i bez pogorszenia
miar spełnionych z rozdz. 2 poza ich zakres.

| Faza | Zakres | Dni [SZAC] | Test wyjścia |
|---|---|---|---|
| 0 | Scalenie `wip-zespol-2d`, narzędzie „liga”: macierz ustawień (4-4-2, 3-5-2, 4-2-3-1, 4-3-3, 5-3-2) i par drużyn, 40+ ziaren na parę, jedna tabela jak w rozdz. 2 | 1-2 | jedna komenda daje tabelę; wyniki powtarzalne |
| 1 | Luka 1: ustawienia | 5-8 | każda para ustawień: gole 2,2-3,4, strzały 20-30, 0:0 do 12 % |
| 2 | Luka 2: siła i własne boisko | 3-5 | sezon 18 drużyn (306 meczów): gospodarze 40-47 %, remisy 23-30 %; faworyt o klasę wygrywa 45-60 % |
| 3 | Luki 3 i 4 razem: sędzia, faule, kartki, strzały, bloki, stałe fragmenty | 7-10 | faule 23-29, żółte 3,5-5, czerwone 0,1-0,3, strzały 23-27, zablokowane 22-28 %, głową 12-18 %, stałe fragmenty 25-33 % goli |
| 4 | Luki 6 i 7: podania i blok | 5-8 | prostopadłe 3-6, przyjęcie w biegu 35 % i więcej, linia równa 80 %, korelacja 0,8, blok w ataku 35+ m |
| 5 | Luki 5 i 11: zmęczenie, zmiany, kontuzje | 4-6 | gole w 2. połowie 52-58 %, po 75. min 20-25 %, 3-5 zmian na drużynę |
| 6 | Luki 8, 9, 10: spalony, stałe fragmenty, bramkarz | 7-10 | spalone 3-5 z błędem w obie strony, od bramki krótko częściej przy niskim pressingu rywala |
| 7 | Luka 12: pogoda i murawa | 2-3 | dobra pogoda bit w bit jak wcześniej; deszcz: celność podań niżej o 1-3 pkt proc. |
| 8 | Kalibracja końcowa na 1000+ meczach i ocena wizualna właściciela w podglądzie | 3-5 | wszystkie miary z rozdz. 2 spełnione albo jawnie przyjęte przez właściciela |

Razem: 37-57 dni pracy [SZAC], środek ok. 47. Do tego zapas na cofanie zmian, które psują spełnione miary (dotąd
zdarzało się to często, np. Dec 13 po włączeniu przepływu padły 2 testy): realnie bliżej górnej granicy. Włączenie meczu 2D do prawdziwej gry
(zamiana starego silnika, oceny, relacja, zapis) to osobny projekt z `docs/silnik-akcje.md` krok G, poza tym planem.

## 5. Czego nie da się zmierzyć i dlaczego

- Porównanie z FM2005 jako grą: nie mierzymy wyników meczów FM2005 (nie mamy jego statystyk z wielu meczów, a analiza
  pliku gry jest zamknięta na tym, co już opisano w `docs/fm2005-*.md`). Uczciwa poprzeczka to prawdziwa liga.
- Prawdziwe dane ligowe w repo: brak pobranych statystyk Ekstraklasy, więc cele w rozdz. 2 to rzędy wielkości [SZAC].
  Pobranie publicznych zestawień sezonu (gole, strzały, faule, kartki, rożne, spalone) zmieniłoby [SZAC] na pomiar.
- Przyjęcie w biegu, pressing po stracie w 6 m, równość linii: liga nie publikuje takich miar w otwartych danych;
  progi to ocena piłkarska, nie liczba z ligi.
- Odczucie „wygląda jak mecz”: tylko oglądanie przez właściciela (kryterium 5 w `docs/plan-mecz-wiernosc.md`).
- Siła drużyny na 20-40 meczach: rozrzut jest za duży (+-15 pkt proc. dla odsetka wygranych); wnioski z rozdz. 3
  luka 2 trzeba potwierdzić na 200+ meczach.

## 6. Kiedy będzie lepszy od FM2005

Uczciwie: obecną metodą tego nie zmierzymy, bo mierzymy się z ligą, a nie z FM2005. Żeby porównanie było rzetelne,
potrzebne są trzy rzeczy:
1. Próbka meczów FM2005 zebrana jak przez gracza (statystyki z ekranu meczu, np. 50-100 meczów ligowych, bez
   zaglądania do pliku gry), policzona tą samą tabelą co w rozdz. 2. Decyzja właściciela, czy taką próbkę zbieramy.
2. Ta sama miara dla obu: odległość od celów ligowych w tabeli (ile miar w zakresie, o ile poza nim).
3. Ślepa ocena wizualna: właściciel ogląda klipy obu silników bez podpisu i ocenia według listy z
   `docs/plan-mecz-wiernosc.md` (kształt, ruch bez piłki, piłka, rytm).

Data jest warunkowa: blisko ligi we wszystkich miarach rozdz. 2 najwcześniej w lutym 2027, realnie w marcu-kwietniu
2027 [SZAC], przy założeniu ok. 5 dni pracy w tygodniu, przerwy świątecznej i braku nowych dużych wymagań. Stwierdzenie
„lepszy od FM2005” będzie można postawić dopiero wtedy, gdy powstanie próbka z pkt 1; bez niej możemy uczciwie mówić
tylko „zgodny z ligą w N z M miar”.
