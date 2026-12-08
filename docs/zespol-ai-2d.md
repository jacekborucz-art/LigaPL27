# Zespół AI w meczu 2D: role, ustawienie, pressing, wybór akcji, przejścia, stałe fragmenty

Stan Dec 8, 2026, gałąź `wip-mecz-2` (etap 2 planu `docs/plan-prototyp-mecz.md`). Autor: znawca futbolu i trener.
Dla programisty: moduł `src/engine/match2d/` (tylko nowe pliki), decyzje co 0,4 s, krok ruchu 0,2 s. Nie ma tu kodu,
są reguły i liczby. Każda liczba z `[SZAC]` jest wartością startową do kalibracji (etap 4), nie prawdą.
Oznaczenia: MUST = na pierwszy pokaz, LATER = po pokazie (zbiorczo w rozdz. 10).

## 0. Układ współrzędnych i słownik

- Boisko 105 x 68 m (`PITCH` w `src/engine/actions/pitch.js`). Wszystkie reguły są pisane w układzie drużyny, o której mowa:
  `ax` = odległość od własnej linii bramkowej w stronę bramki rywala (0 do 105), `ay` = szerokość (0 do 68, środek 34).
  Silnik dla drużyny wyżej/niżej tłumaczy to na układ boiska odbiciem (`ax -> 105 - ax`, `ay -> 68 - ay`).
- Slot formacji (`src/data/formations.js`, x/y w skali 0-100) przeliczamy `slotToMeters`: `ax = y * 1,05`, `ay = x * 0,68`.
  To jest „miejsce domowe” zawodnika (`dom`). Wszystkie pozycje docelowe powstają jako `dom` plus przesunięcia z tego dokumentu.
- Kody ról w danych: `BR` bramkarz, `ŚO` środkowy obrońca, `BO` boczny obrońca, `WB` wahadłowy (boczny obrońca grający wysoko),
  `DP` defensywny pomocnik, `ŚP` środkowy pomocnik, `OP` ofensywny pomocnik, `BP` boczny pomocnik / skrzydłowy,
  `SN` skrzydłowy-napastnik (boczny w trójce ataku), `NAP` napastnik. „Skrzydłowi” z zadania = `BP` i `SN` (opisane razem jako rola skrzydłowa,
  różnice w tabeli).
- Stany drużyny (drużyna jest zawsze w jednym): `ATAK` (mamy piłkę), `OBRONA` (rywal ma piłkę, my zorganizowani),
  `PO_STRACIE` (0 do 5 s po stracie), `PO_ODBIORZE` (0 do 5 s po odbiorze, kontra), `WOLNA` (nikt nie ma piłki: strefa sporu,
  odbicie, piłka w locie). Przełączenia opisano w rozdz. 2.4.
- Posiadanie: drużyna ma piłkę, gdy zawodnik jej drużyny był ostatnim, który ją kontrolował (przyjęcie, prowadzenie, odbiór),
  i od tego momentu nie minęło więcej niż 1,0 s bez kontaktu rywala. Podanie w locie do partnera nadal jest `ATAK`.
  Piłka bez właściciela dłużej niż 1,0 s to `WOLNA`.

## 1. Role i cele

Dla każdej roli: cel, pozycja bez piłki względem piłki i linii, kiedy biegnie, kiedy wraca. `ball` = pozycja piłki,
`L` = linia obrony drużyny (rozdz. 2.1), `dom` = miejsce domowe ze slotu. Wszystkie „strefy” liczone w metrach.

### 1.1 Wspólne zasady ruchu bez piłki (dla wszystkich pól)

1. Cel ruchu (`target`) liczymy co 0,4 s ze wzoru roli. Zawodnik zmienia cel tylko, gdy nowy leży dalej niż 1,5 m od starego
   albo minęło 1,2 s od ostatniej zmiany (histereza, bez drżenia). [SZAC] Zapobiega „trzęsieniu” zawodników bez sztucznego sterowania.
2. Prędkość dojścia do celu: dystans ponad 12 m biegnie 100 % swojej szybkości sprintu, 4 do 12 m 80 %, poniżej 4 m 55 % (trucht do pozycji).
   [SZAC] Bez tego cała drużyna wciąż sprintuje i zmęczenie (WYT) rozwala mecz; wartości dają ok. 11 do 12 km na zawodnika.
3. Odległość minimalna między partnerami 4 m (miękka separacja: cel przesuwany o 2 m w bok od partnera bliższego niż 4 m). [SZAC] Zapobiega tłokowi.
4. Zawodnik bez piłki przed linią spalonego (patrz rozdz. 4.9) nie wbiega za ostatniego obrońcę, dopóki piłka nie jest w ruchu (podanie
   wypuszczone) albo kontrolowana przez partnera, który ma przed sobą wolną drogę do podania. Reguła pilnuje spalonych na poziomie ok. 4 na mecz.
5. Zawodnik, który po 2,5 s jazdy po celu nie zbliżył się o więcej niż 3 m, zmienia rolę lokalnie na „wróć do dom” (zabezpieczenie przed zakleszczeniem). [SZAC]

### 1.2 Bramkarz (BR)

| Sytuacja | Pozycja | Uwagi |
|---|---|---|
| Rywal ma piłkę, ona w odległości powyżej 30 m od bramki | `ax` = 4 m w niskiej i średniej linii, 8 m w wysokiej linii (sweeper-keeper); `ay` = 34 + 0,15 * (`ball.ay` - 34) | Lekko po stronie piłki, ale środek bramki ważniejszy. |
| Rywal ma piłkę, ona w polu 30 m od bramki | Punkt na odcinku piłka-środek bramki w odległości `d` od linii bramkowej, `d` = 2,5 m + 0,10 * (dystans piłka-bramka - 11), nie więcej niż 6 m i nie mniej niż 2,5 m; `ay` z proporcji tej prostej | „Zawężanie kąta”. Gdy na linii bramkowej, nie wychodzi poza 0,5 m od słupka. |
| Rywal ma piłkę, 1 na 1, wolna droga do bramki, `ball.ax` w granicach 16,5 m od linii bramkowej | Wyjście M4 (`keeper.js`) według własnej decyzji; ten dokument tylko włącza tryb | Decyzja bramkarza zostaje w M4, tu nie dublować. |
| Rywal ma piłkę w locie (dośrodkowanie) | Decyzja M4 (złap, pięści, zostań) | Zespół tylko ustawia obronę przed polem bramkowym (rozdz. 6.3). |
| Mamy piłkę, rywal naciska 0 do 1 zawodnik w polu 25 m od bramki | `ax` 8 do 12 m, `ay` 34, oferuje się do podania (opcja bezpieczna, rozdz. 4.3) | Z tyłu zawsze dostępny partner. |
| Mamy piłkę, rywal wysoko naciska (2 i więcej w polu 30 m) | `ax` 5, `ay` 34 | Bramkarz zagra długo, rzadko krótko pod presją. |
| Rzut od bramki | Rozdz. 6.2 | |
| Po stracie piłki przez nas w ataku | Idzie `ax` do poziomu `L` - 20 m (maksymalnie 16 m) jako zabezpieczenie za linią, tylko jeśli rywal nie ma wolnej drogi do bramki | Bez ryzyka lobu z 50 m, patrz uwaga. |

Uwaga do ryzyka wyjścia: loby z dalekiego dystansu dostają się w grę przez M4, zasada „bramkarz wyjdzie bardziej, gdy linia wyższa” kosztuje gole z dalekich strzałów
i z wypuszczonych piłek za linię. Takie gole mają zdarzać się rzadko (cel poniżej 0,05 gola na mecz). [SZAC]

Bramkarz nie goni piłki poza polem karnym poza decyzją M4. Po obronie ma 2,0 s na decyzję o wznowieniu (rozdz. 4.10).

### 1.3 Środkowi obrońcy (ŚO)

- Cel: nie pozwolić na strzał z pola karnego w strefie środkowej, kontrolować linię, wygrać górę i pojedynki z napastnikiem.
- Bez piłki, rywal ma piłkę: stoją na linii `L` (rozdz. 2.1), rozstaw między sobą 16 do 20 m (bliżej, gdy rywal ma 2 napastników w środku:
  rozstaw 14 m), `ay` = środek pary na `34 + 0,35 * (ball.ay - 34)` (rozdz. 2.3). [SZAC] Para blisko środka, ale z „przechyłem” w stronę piłki.
- Wyjście do rywala („ostatni, który może wyjść”): ŚO najbliższy piłce (lub napastnika, który ma piłkę tyłem) wychodzi, gdy rywal z piłką
  jest w odległości mniejszej niż 7 m i przed linią `L`, i gdy partner ma asekurację (drugi ŚO w odległości 6 do 10 m za nim, bokiem o 4 m). [SZAC]
- Asekuracja: drugi ŚO cofa się o 6 m za wychodzącego i przesuwa 4 m w stronę wychodzącego (`ay`). Jeśli wychodzi jeden, drugi nie wychodzi nigdy jednocześnie.
- Nie wychodzi przed linię `L` więcej niż 8 m poza pojedynkiem z piłką; po 2,0 s bez rozstrzygnięcia wraca na linię (bieg wsteczny 85 % prędkości).
- Z piłką (ATAK): linia się podnosi (rozdz. 2.2). ŚO są pierwszą opcją rozgrywania od bramkarza. Linia: `ax` = `L` ± 2 m wg piłki, rozstaw 18 do 22 m.
  Nie przekraczają połowy boiska (`ax` 52), poza rzutem rożnym i ostatnimi 8 minutami meczu przy wyniku „do odrobienia” (LATER, wymaga taktyki).
- Rzut rożny własny: jeden ŚO (ten z większym BLO/GŁO, dane: atrybut główkowania) idzie w pole karne, drugi zostaje na linii środkowej z DP (rozdz. 6.3).
- Wracają: zawsze na własną linię przy każdym przejściu w stan `PO_STRACIE` / `OBRONA`, bez czekania na piłkę.

### 1.4 Boczni obrońcy (BO) i wahadłowi (WB)

- Cel: kryć skrzydło rywala, podłączać się w ataku w zależności od roli.
- Bez piłki (OBRONA): strona piłki, w odległości 22 m `ay` od linii bocznej: BO schodzi o 4 m do środka od `dom` i zwęża (`ay` bliżej środka o 3 m) wobec
  skrzydłowego rywala; kryje skrzydłowego rywala w strefie (odległość od niego 3 do 6 m, zależnie od szybkości rywala: szybszy rywal = 6 m).
  Strona przeciwna do piłki (daleko): BO „chowa się” w środek, `ay` = 34 ± 18 (strona), `ax` o 2 m głębiej niż `L`. [SZAC] Daleka strona jest asekuracją dla ŚO i ważna dla odwrócenia gry.
- Z piłką (ATAK): BO przy piłce biegnie do `ax` = `ball.ax` - 8 (za piłką) i `ay` na linii bocznej + 4 m, gdy ma przed sobą skrzydłowego z własnej drużyny w półśrodku
  (zrobienie szerokości); BO daleki od piłki zostaje w linii asekuracji (rozdz. 2.2, „trzech z tyłu”). WB w ataku wchodzi do `ax` 70 do 80, BO nie wyżej niż `ax` 55.
- Podłączenie (wbieg): BO/WB biegnie za skrzydłowego do `ax` 65 do 75 (BO) lub 80 do 90 (WB), gdy: (a) w drużynie jest na drugim skrzydle (przeciwnym) BO/WB na linii asekuracji,
  (b) rywal nie ma wolnego szybkiego napastnika w polu 40 m od naszej bramki, (c) piłka jest w tercji środkowej lub ataku. Maksymalnie 1 z dwóch bocznych podłącza się jednocześnie (druga strona siedzi). [SZAC] Standard asekuracji jednej strony.
- Wracają: przy `PO_STRACIE` biegną na `L` po łuku najkrótszej drogi w 5 s, z prędkością 100 %.
- Zadanie dla WB: gdy ma piłkę w `ax` ≥ 75 i `ay` skrajnie, dośrodkowuje (rozdz. 4.6).

### 1.5 Pomocnik defensywny (DP)

- Cel: tarcza przed obroną, odbiór, pierwsze podanie po odbiorze.
- Bez piłki (OBRONA): na linii `L` + 14 m, `ay` = środek na `34 + 0,5 * (ball.ay - 34)`. Zawsze w korytarzu między piłką a własną bramką, blisko napastnika
  rywala schodzącego do piłki (jeśli rywal między liniami w promieniu 8 m, DP kryje go od tyłu, 2 m).
- Wyjście do pressingu: tylko, gdy rywal z piłką w odległości mniejszej niż 6 m i po stronie piłki; w pozostałych sytuacjach trzyma się strefy.
- Z piłką: jest „sześćdziesiątką” (kotwicą): `ax` = `ball.ax` - 12, jeśli piłka na `ax` ≥ 40, w pozostałych sytuacjach 14 do 20 m przed ŚO.
  Zawsze oferuje podanie bezpieczne w cofanie lub w bok. Nie wbiega w pole karne rywala.
- Wraca: pierwszy z drużyny, w 1,5 s od straty jest na linii pomiędzy piłką a bramką.

### 1.6 Pomocnik środkowy (ŚP)

- Cel: łącznik, rozgrywa, obejmuje szeroki zakres, zawsze „dwa kroki” za piłką w obronie i obok piłki w ataku.
- Bez piłki (OBRONA): `ax` = `L` + 20 m, odstęp od partnera z pary ŚP 14 m, `ay` środek pary = 34 + 0,45 * (`ball.ay` - 34). Zwęża korytarze (przejścia) między liniami.
- Z piłką: oferuje się 12 do 18 m od piłkarza z piłką w trójkącie (zawsze dwie opcje: jedna w bok, jedna do przodu). ŚP „zawodnik ataku” (większe PRA, STR) wbiega w pole karne, gdy piłka jest
  na skrzydle w `ax` ≥ 78 (rozdz. 4.6); jeden ŚP w tym czasie zostaje za piłką, na `ax` = 52.
- Wraca: ŚP bliżej własnej bramki biegnie na linię; drugi do pressingu (rozdz. 3).

### 1.7 Pomocnik ofensywny (OP)

- Cel: kreowanie, strzał z drugiej linii, gra między liniami rywala.
- Bez piłki (OBRONA): zachowuje ustawienie przed ŚP w `ax` = `L` + 28, wraca do `L` + 22 przy zagrożeniu. W linii nie jest pierwszym pressującym, ale odcina podanie do DP rywala,
  gdy rywal ma DP w zasięgu 10 m.
- Z piłką: gra w „kieszeni” (przestrzeń między liniami obrony i pomocy rywala): `ax` ≈ linia obrony rywala - 8 m, `ay` między ŚO a BO rywala (półśrodek). Oferuje się 8 do 14 m od piłki z kątem do przodu.
  Gdy piłka u napastnika tyłem, OP dobiega 6 do 10 m za niego (podanie piętą/oparcie).
- Wbieg: gdy piłka u skrzydłowego z możliwym dośrodkowaniem, OP biegnie do półokręgu pola karnego (`ax` 85 do 90, `ay` 34 ± 6).
- Wraca na swoją linię w 3 s od straty.

### 1.8 Skrzydłowi (BP i SN)

- Cel: szerokość w ataku, dośrodkowanie, wejście w pole karne (SN), bieg za linię, domykanie bocznego obrońcy w obronie (BP).
- Bez piłki (OBRONA): BP stoi na `L` + 18 po stronie piłki, `ay` 8 do 14 m od linii bocznej, zwężony do 8 m, gdy piłka u rywala w środku. BP chroni BO. Daleki BP schodzi do środka (jak BO, rozdz. 1.4).
  SN w obronie stoi na `ax` = `L` + 32 i nie pressuje, chyba że piłka w `ax` ≥ 50 (kontrpressing, rozdz. 3.2).
- Z piłką: BP/SN trzyma szerokość (`ay` = 6 do 10 lub 58 do 62 m) w stronie przeciwnej od piłki zawsze (szerokość zwiększa pole gry), a po piłce po swojej stronie wchodzi w półśrodek (`ay` 20 do 26 lub 42 do 48),
  gdy na linii bocznej jest BO/WB z wbiegiem. Biegnie za linię w ostatnich 10 s przed podaniem prostopadłym (rozdz. 4.4).
- Wraca: BP wraca w 4 s na linię do BO; SN wraca w 5 s do `ax` = `L` + 32 (nie głębiej).
- Różnica BP vs SN: BP gra niżej (`dom.ax` ok. 50 do 55), jest „podawaczem”, SN wyżej (`dom.ax` ok. 72 do 80), jest „wykończeniem” (biega w pole karne na dalszy słupek).

### 1.9 Napastnicy (NAP)

- Cel: ostatni strzał, utrzymanie piłki tyłem, ruch za linię.
- Bez piłki (OBRONA): pierwszy NAP stoi 8 do 10 m od ŚO rywala z piłką (kryjąc DP rywala, jeśli ten rozgrywa), `ax` nie niżej niż `ax` = 50. Dwóch napastników: jeden 8 m od piłki (pressing), drugi kryje DP rywala 2 do 4 m.
  Samotny NAP: blokuje podanie do DP rywala, pressuje tylko przy pressingu wysokim (rozdz. 3).
- Z piłką: stoi na linii spalonego (`ax` = `ax` ostatniego obrońcy rywala - 1 m) w polu 3 do 5 s, w odstępie 12 do 18 m od partnera NAP. Gdy partner z piłką pod presją i tyłem,
  jeden NAP schodzi 8 do 12 m do piłki (gra do nogi), drugi biegnie za linię.
- Ruchy: „bieg za linię” gdy piłka u ŚP/OP z wolną drogą do podania (rozdz. 4.4) i brakiem spalonego w tym momencie (rozdz. 4.9).
- Wraca: po stracie piłki w 3 do 4 s do `ax` = 50 do 55, nie głębiej.

## 2. Ustawienie drużyny

Bazowe wartości dla „średniej” taktyki. Wartości zależne od taktyki (wysoka, średnia, niska linia) w tabeli 2.1. Dane o taktyce w grze (`tacticParams` w `src/engine/`) mogą
wybierać kolumnę; w prototypie MUST: tylko kolumna „średnia” (jedna taktyka), reszta LATER.

### 2.1 Linia obrony `L` (w metrach `ax`, bez piłki u nas)

| Taktyka | `L` bez piłki (`ball` na własnej połowie rywala, `ball.ax_rywala` = odległość piłki od jego bramki) | `L` bez piłki, piłka w naszej połowie | Uzasadnienie |
|---|---|---|---|
| Wysoka | `ball.ax` - 28, w przedziale 38 do 50 | `ball.ax` - 25, w przedziale 30 do 42 | Silny pressing, mało miejsca za plecami; ryzyko podań prostopadłych. [SZAC] |
| Średnia | `ball.ax` - 30, w przedziale 28 do 42 | `ball.ax` - 25, w przedziale 22 do 35 | Standardowy blok środkowy. [SZAC] |
| Niska | `ball.ax` - 25, w przedziale 18 do 28 | `ball.ax` - 20, w przedziale 16 do 24 | Blok blisko pola karnego, obrona wyniku. [SZAC] |

Linia w ruchu zmienia się płynnie: `L` zmienia się o maksymalnie 3 m na 1 s w stronę celu, nie szybciej (obrona nie „skacze”). [SZAC]

Zasada „4 cele”: zawsze co najmniej trzech obrońców (ŚO + BO lub 3 ŚO) na linii `L` ± 3 m, gdy `ball` jest w odległości mniejszej niż 40 m od naszej bramki. Czwarty może wyjść do pressingu.

### 2.2 Podniesienie linii w ataku (ATAK)

- `L` w ataku = `ball.ax` - 32, ograniczone do przedziału 30 do 56 (nie wyżej niż 56). W ostatnich 20 s ataku, gdy piłka w `ax` ≥ 70, linia stoi na `ax` ≥ 48 (odcina kontrę).
- Zasada 3 + 2: w ataku zostaje zawsze co najmniej 3 zawodników za linią piłki jako asekuracja, 2 ŚO i jeden z (DP lub BO po stronie przeciwnej). [SZAC] Standard asekuracji; chroni przed kontrą po stracie.
- Dwóch ŚO mają zawsze `ax` ≤ 52, DP `ax` ≤ `ball.ax` - 8 (jeśli piłka w `ax` ≥ 52).
- Wysokość całego zespołu w ataku: najdalszy zawodnik pola (NAP) na linii spalonego, najgłębszy (ŚO) w `L`. Długość drużyny (od ŚO do NAP): 38 m do 50 m [SZAC] (zwartość, rozdz. 2.5).

### 2.3 Szerokość i przesunięcie boczne

- Przesunięcie boczne bloku (cała drużyna przesuwa się w stronę piłki): `ay_cel = dom.ay + k * (ball.ay - 34)`, gdzie `k` zależy od roli i stanu:

| Rola | `k` OBRONA | `k` ATAK | Uzasadnienie |
|---|---|---|---|
| ŚO | 0,35 | 0,30 | Obrona przesuwa się „jak sznur”, ale środek pozostaje chroniony. [SZAC] |
| BO / WB | 0,55 | 0,40 | Boczni najbardziej wrażliwi na piłkę po swojej stronie. [SZAC] |
| DP | 0,50 | 0,35 | Tarcza przesuwa się za piłką, ale zostaje w środku. [SZAC] |
| ŚP | 0,45 | 0,35 | Zwęża linię wokół piłki. [SZAC] |
| OP | 0,40 | 0,30 | Szuka kieszeni wokół piłki, ale nie traci osi. [SZAC] |
| BP / SN | 0,55 (strona piłki), 0,30 (strona dalsza) | 0,20 strona piłki, 0,0 strona dalsza | Daleki skrzydłowy zostaje szeroko, żeby rozciągnąć grę. [SZAC] |
| NAP | 0,25 | 0,20 | Napastnik nie opuszcza osi. [SZAC] |

- Szerokość drużyny (odległość najbardziej lewego od najbardziej prawego zawodnika pola): OBRONA 38 do 46 m [SZAC] (zwęża do środka), ATAK 54 do 62 m [SZAC] (rozciąga rywala).
- Wynik `ay_cel` obcinany do `[4, 64]`.

### 2.4 Przełączanie stanów

| Zdarzenie | Nowy stan | Co się zmienia |
|---|---|---|
| Odbiór (tackle, przechwyt, wybicie, obrona bramkarza) | `PO_ODBIORZE` 5 s, potem `ATAK` | Rozdz. 5.2 |
| Strata (utrata po pojedynku, niecelne podanie, strzał obroniony i piłka rywala) | `PO_STRACIE` 5 s, potem `OBRONA` (lub nadal pressing, jeśli piłka nadal blisko, rozdz. 3.2) | Rozdz. 5.1 |
| Piłka wolna | `WOLNA` do 1,0 s (patrz rozdz. 0), potem stan przez posiadacza | Zawodnik najbliżej (w czasie dotarcia, M1) idzie po piłkę, reszta trzyma ustawienie bez przesunięcia |
| Przerwa w grze (aut, rożny, wolny, bramka) | Ustawienie stałego fragmentu (rozdz. 6) | |

Czasy: stany `PO_STRACIE` i `PO_ODBIORZE` kończą się po 5,0 s lub wcześniej, gdy: (a) nowe posiadanie rywala/nasze stabilne (ponad 2 s bez kontaktu przeciwnika w polu 3 m)
albo (b) piłka opuściła boisko. [SZAC] Na tyle trwa „pierwsza reakcja” w profesjonalnej piłce (gegenpressing 5 do 6 s).

### 2.5 Zwartość

- Odległości między liniami (od najbardziej wysuniętego w linii do najbardziej cofniętego w linii wyżej): obrona-pomoc 14 do 22 m [SZAC], pomoc-atak 14 do 24 m [SZAC]
  (OBRONA: 14 do 18, ATAK: 18 do 24).
- Długość drużyny OBRONA: nie więcej niż 38 m (od `L` do najdalszego zawodnika pola). Gdy większa, linia 2 (pomoc) i linia 3 (atak) cofają się w 3 s o brakującą różnicę
  (zasada: co 0,4 s cel wyższych linii obniżany o 1,5 m do dojścia do limitu). [SZAC] Zwartość to główna broń przeciw podaniom między linie.
- Długość drużyny ATAK: nie więcej niż 50 m.
- Odległość między zawodnikami na sąsiednich pozycjach w linii: obrona 14 do 20 m, pomoc 12 do 18 m, atak 14 do 20 m. [SZAC]
- Strefa 12 m od piłki bez piłki jest „strefą zwartą”: min. 3 zawodników drużyny broniącej w promieniu 15 m od piłki (patrz pressing, rozdz. 3).

## 3. Pressing

### 3.1 Zmienne

- `D` = odległość (m) zawodnika bez piłki od zawodnika rywala z piłką; `Dt` = czas dotarcia (`timeToReachFrom`, M1) do piłki/posiadacza.
- Linia pressingu `LP` (w układzie naszej drużyny, `ball.ax` = położenie piłki w naszym `ax`): pressing aktywny, gdy piłka jest w polu `ball.ax` ≥ `LP`
  i `ball.ax` ≤ 75 (blisko bramki rywala nikt go nie rozgrywa, nie ma sensu).
  - wysoki pressing: `LP` = 52 (piłka w połowie rywala); średni: `LP` = 40; niski blok: `LP` = 30 i dodatkowo tylko 1 naciskający.
  - Dla prototypu (MUST) tylko wariant średni: `LP` = 40. Poniżej `LP` drużyna stoi w bloku (rozdz. 3.4).
  [SZAC] Wartości 52 / 40 / 30 odpowiadają typowej wysokości pressingu w ligach; dopasowanie w etapie 4.

### 3.2 Kto naciska, ile osób

| Sytuacja | Naciska | Pozostali |
|---|---|---|
| Piłka u rywala w polu `LP` i `Dt` pierwszego zawodnika ≤ 2,0 s | 1 zawodnik: ten z najmniejszym `Dt`, ale nie ŚO ani BR (chyba że rozdz. 1.3) | Zwężają, zamykają linie podania (rozdz. 3.3) |
| 1 naciskający a rywal z piłką podaje się, odbiera lub tyłem do bramki (obrońca z piłką tyłem do pola) | 2 zawodników: najbliższy i drugi najbliższy w odległości `D` ≤ 10 m (jeden od piłki, drugi odcina podanie najbliższe) | |
| Rywal ma piłkę w odległości 12 m od pola karnego (`ball.ax` ≤ 28) | 2 zawodników maksymalnie: najbliższy i DP (jeśli DP w promieniu 12 m) | Linia `L` trzyma, blok zwarty |
| Rywal ma piłkę po stracie (stan `PO_STRACIE`, patrz rozdz. 5.1) | do 3 zawodników w promieniu 12 m od piłki | |
| Rywal w trudnej sytuacji (patrz niżej wyzwalacze) | Pressing intensywny: 2 zawodników + 1 zamykający podanie | |
| Rywal ma piłkę poza polem `LP`, albo `ball.ax` < `LP` (piłka w naszej tercji lub przed `LP`) | 0: blok czeka (rozdz. 3.4); przy dojściu rywala do 6 m od naszego zawodnika, najbliższy go naciska (tylko jeden) | |

Nigdy nie naciska więcej niż 3 zawodników jednocześnie (4 przy rzucie od bramki rywala z krótkim zagraniem, patrz rozdz. 6.2). [SZAC] Więcej rozbija strukturę i otwiera środek.

### 3.3 Wyzwalacze pressingu (kiedy zaczyna się naciskanie)

Pressing zaczyna się (naciskający biegnie do piłki, 100 % prędkości), gdy spełniony jest **co najmniej jeden** z warunków:

1. Rywal przyjmuje piłkę tyłem do naszej bramki w odległości `D` ≤ 12 m od naszego najbliższego zawodnika (zwykle napastnik rywala z piłką tyłem).
2. Piłka w drodze podania i będzie przyjęta przez rywala w naszym polu 8 m od naszego zawodnika (skracanie dystansu na czas lotu piłki; `Dt` ≤ czas lotu piłki + 0,5 s).
3. Rywal ma złe przyjęcie (piłka odskoczyła ponad 2,5 m od nogi) w odległości `D` ≤ 12 m.
4. Rywal podaje do tyłu lub do boku w pole (cofa piłkę) po stronie linii bocznej: najbliższy BP/BO biegnie do piłki, pressing „w bok” na linię (zepchnięcie na linię).
5. Rywal na linii bocznej, w odległości od niej ≤ 6 m, z piłką, bez opcji podania do przodu (nikt z rywali w polu 25 m z przodu): pułapka, naciska dwóch (jeden z przodu, jeden od linii).
6. Rywal z piłką i `D` ≤ 6 m od naszego zawodnika, w polu `LP`.

Pressing nie startuje (blok czeka), gdy: (a) bliżej niż 3 zawodników drużyny jest w polu 20 m od piłki (za mało ludzi), (b) nasz zawodnik jest zmęczony poniżej 40 % WYT,
(c) wynik/czas nie ma znaczenia (żadnego sterowania wynikiem, zasada 9).

Czas pressingu ciągłego zawodnika: maksimum 8 s, potem zawodnik wraca do strefy (w 3 s), chyba że odbiera piłkę. [SZAC] Chroni zmęczenie; zwykły pressing to serie 5 do 8 s.

### 3.4 Blok (czekanie)

W bloku zespół ma ustawienie rozdz. 2 (zwarte, linie 14 do 18 m, szerokość 38 do 46 m). Zawodnik przy piłce (najbliższy w czasie dotarcia) „trzyma dystans” 3 do 4 m od posiadacza piłki,
nie wślizguje się (pojedynek tylko z decyzji M2 przy zbliżeniu rywala do 1,5 m, lub gdy rywal podaje). Ma za zadanie zmusić rywala do podania do boku/tyłu.
Wślizg: tylko, gdy rywal ma piłkę w odległości `D` ≤ 1,8 m i spełnia warunek: faul-ryzyko (rozdz. 8, cele fauli) w granicach; z założenia raczej mało wślizgów.

## 4. Wybór akcji z piłką

Zawodnik z piłką decyduje co 0,4 s, ale **nie wolniej** niż co 0,4 s i **nie szybciej** niż po 0,8 s (min. czas z piłką) od momentu przyjęcia (żeby nie było „dotknięć 0,2 s”).
Średni czas z piłką ma wynosić 1,5 do 2,5 s [SZAC] (cel: 800 do 900 podań na mecz przy 50 min czasu efektywnego gry i krótkich dystansach).
Czas z piłką rośnie, gdy zawodnik jest wolny (brak rywala w 5 m) i maleje, gdy jest pod presją.

### 4.1 Definicje sytuacji

- **Presja** `P`: liczba rywali w promieniu 3 m od posiadacza: 0 = wolny, 1 = nacisk, 2+ = podwójne krycie. Dodatkowo „presja czasowa”: rywal z `Dt` ≤ 0,8 s do piłki.
- **Strefy ataku** (układ drużyny z piłką): `S1` = własna tercja (`ax` < 35), `S2` = środkowa tercja (35 do 70), `S3` = tercja ataku (`ax` ≥ 70), `S4` = pole karne rywala (`ax` ≥ 88,5 i `ay` 13,84 do 54,16).
- **Strzał**: `dist` = odległość od środka bramki rywala (105, 34), `kąt` = kąt widzenia bramki z miejsca piłki (od słupka do słupka, w stopniach).
- **Bezpieczny partner**: partner w promieniu 25 m, z `Dt` rywala do punktu odbioru ≥ 1,2 s i bez rywala na torze podania w pasie 1,5 m. Wartość `s` (bezpieczeństwo) = min z `Dt` rywala do toru i `Dt` rywala do odbiorcy.

### 4.2 Kolejność oceny (wspólna dla wszystkich)

Z piłką sprawdzamy po kolei (pierwsza spełniona wygrywa; wśród spełnionych wybór wg wagi z 4.10):

1. **Strzał** (rozdz. 4.7), jeśli spełnia progi.
2. **Dośrodkowanie** (rozdz. 4.6), jeśli stoi na skrzydle w strefie dośrodkowania.
3. **Podanie prostopadłe** (rozdz. 4.4), jeśli spełnia warunki i brak spalonego.
4. **Podanie do przodu krótkie** (do partnera z przyrostem `ax` ≥ 5 m, `s` ≥ 1,2 s).
5. **Prowadzenie** (rozdz. 4.5) jeśli przed zawodnikiem jest wolna droga 8 m i rywal ≥ 4 m.
6. **Podanie w bok / do tyłu bezpieczne** (rozdz. 4.3).
7. **Podanie długie** (rozdz. 4.8), tylko jako wyjście z presji lub zmiana skrzydła.
8. **Wybicie / wyrzucenie na aut** (rozdz. 4.3) jeśli presja `P` ≥ 2 w S1 i brak partnera `s` ≥ 0,8.

Preferencje zależnie od sytuacji (zastępują porządek powyżej, gdy sytuacja spełniona):

| Sytuacja | Preferencja |
|---|---|
| Pod presją `P` ≥ 1 i rywal `Dt` ≤ 0,8 s w S1 | Podanie do najbliższego bezpiecznego partnera (w bok lub do tyłu, `s` ≥ 1,0 s, odległość ≤ 18 m), potem długie wybicie; prowadzenie niedozwolone |
| Pod presją w S2 | Podanie do bezpiecznego partnera (do przodu, jeśli `s` ≥ 1,2 s, w innym wypadku w bok), osłona piłki dopuszczalna 1,2 s (M2) |
| Pod presją w S3 | Podanie wsteczne lub w bok, ewentualnie strzał (progi 4.7 obniżone o 20 %), nigdy podanie prostopadłe z `s` < 1,2 s |
| Wolny `P` = 0 w S3 z piłką na skrzydle | Dośrodkowanie / prowadzenie do linii końcowej |
| Wolny w S2/S1, partnerzy zablokowani | Prowadzenie do przodu aż do presji (maks. 3,5 s), potem podanie |
| Przewaga liczebna w strefie ataku | Podanie do wolnego partnera (przewaga: liczba partnerów w promieniu 15 m minus liczba rywali ≥ +1) |
| Wynik/zegar | Nie wpływa na wybór (zasada 9). Taktyka (np. „gra bezpośrednia”) jest tylko wagą z danych, LATER. |

### 4.3 Podanie krótkie i bezpieczne (bazowe)

- Cel podania: partner w odległości od 6 do 25 m.
- Odległość: krótkie 6 do 18 m, średnie 18 do 30 m.
- Wynik: wybór celu z `softmax` (M3, `pass.js`); wartość celu liczona wzorem: `ocena = 0,5 * min(s, 3) / 3 + 0,35 * min(max(przyrost ax, -10), 20) / 20 + 0,15 * zagrożenie_sektora` i wybór najwyższej z losem softmax (temperatura 0,15) [SZAC]. Temperatura daje sporadyczny wybór drugiej opcji (ludzkie błędy), bez sztucznych sufitów.
- Podanie bezpieczne: `s` ≥ 1,0 s, odległość ≤ 18 m, w bok lub do tyłu; pierwszy wybór pod presją. Do bramkarza (wsteczne): tylko, gdy rywal nie ma `Dt` ≤ 1,5 s do bramkarza; maksymalnie 1 podanie do bramkarza na 20 s (żeby nie robić „ping-ponga”). [SZAC]
- Celność podania: decyduje model `pass.js` (PODANIE, WIZ, TEC, presja, odległość, zmęczenie). Cel statystyczny 78 do 84 % (rozdz. 8). Zespół nie podaje „pewniej” niż pozwala atrybut.

### 4.4 Podanie prostopadłe (za linię)

Dopuszczone, gdy łącznie:
1. Odbiorca (NAP/SN/OP/ŚP wbiegający) ma bieg za linię z czasem do punktu odbioru krótszym o ≥ 0,4 s od czasu dojścia najbliższego obrońcy rywala.
2. Odbiorca nie jest na spalonym w momencie podania (rozdz. 4.9).
3. Posiadacz ma wolną linię podania (brak rywala w pasie 1,5 m), `P` ≤ 1.
4. Odległość podania 15 do 40 m.
5. Szansa sukcesu (z `pass.js`) ≥ 0,35 przy zagrożeniu `xG odbiorcy` ≥ 0,08 [SZAC]. Podania prostopadłe wolno próbować również z mniejszą szansą (0,25), gdy nikt inny w drużynie nie ma lepszej opcji i posiadacz jest w `S3`.
Częstość: ok. 4 do 6 prób na drużynę na mecz [SZAC] (rzadkie, dużo ryzyka, daje spalone ok. 4 na mecz łącznie).

### 4.5 Prowadzenie (drybling)

- Prowadzenie dozwolone, gdy przed posiadaczem 8 m wolnej przestrzeni w kierunku celu, `P` ≤ 1, rywal najbliższy ≥ 3 m (w prowadzeniu) lub pojedynek 1 na 1 w M2 (decyzja `duel.js`).
- Maksimum 3,5 s ciągłego prowadzenia (bez podania), potem obowiązkowa decyzja o podaniu lub strzale. [SZAC] Chroni przed „rajdami bez końca”.
- Rajdy przez kilku obrońców dozwolone tylko jako seria pojedynków M2, bez sztucznego limitu (uwaga właściciela, `docs/decyzje-zawodnika.md` rozdz. 2); przeciętny zawodnik wygrywa 2. pojedynek z rzędu z małym prawdopodobieństwem, dane rozstrzygają.
- Na skrzydle: prowadzenie do linii końcowej do `ax` = 95, potem dośrodkowanie (rozdz. 4.6) lub podanie wstecz (cofnięcie).
- Prowadzenie w S1 poniżej `ax` = 25 tylko przy `P` = 0 i z wolnym polem 12 m (bez ryzyka).

### 4.6 Dośrodkowanie

Wykonuje zawodnik z piłką na skrzydle (`ay` ≤ 14 lub ≥ 54), gdy:
1. `ax` ≥ 75 (strefa dośrodkowania: od linii pola karnego z boku), lub `ax` ≥ 88 (po przejściu do linii końcowej, dośrodkowanie „cofnięte” za linię piłki).
2. W polu karnym rywala jest co najmniej 2 naszych zawodników (z `Dt` do dalszego słupka ≤ 2,5 s) albo 1 z nich ma przewagę czasu 0,5 s nad obrońcą rywala.
3. `P` ≤ 1 lub czas z piłką przekroczył 2,0 s (żeby nie dryblować w nieskończoność).
Typ: z `ax` 75 do 88: dośrodkowanie górą w pole bramkowe / dalszy słupek (lot 1,3 do 2,2 s); z `ax` > 88: płaskie cofnięcie wzdłuż pola bramkowego (lot 0,6 do 1,0 s), do ŚP/OP biegnącego do półokręgu.
Celność: atrybut DOS, TEC, presja, zmęczenie; rozrzut wg uwag właściciela (rzadki duży błąd, `decyzje-zawodnika.md` rozdz. 3).
Częstość: 14 do 18 dośrodkowań na drużynę na mecz [SZAC] (część daje rożny, część strzał, część wybicie), przy 25 do 30 % trafienia w partnera.
Wbiegi w pole: patrz rozdz. 1: 3 zawodników (2 NAP/SN + 1 ŚP/OP) wbiegają, 1 ŚP zostaje za piłką.

### 4.7 Strzał

Strzał wybieramy, gdy wszystkie warunki w wierszu są spełnione, najpierw wiersz o najwyższym priorytecie.

| Wiersz | Dystans do środka bramki | Kąt widzenia bramki | `P` | Dodatkowo |
|---|---|---|---|---|
| A. Strzał z bliska | `dist` ≤ 11 m (w polu karnym, z przodu) | ≥ 15 stopni | dowolna | Strzela zawsze, gdy ma piłkę pod kontrolą i nie ma partnera z `xG` wyższym o ≥ 0,15 |
| B. Strzał z pola karnego | `dist` 11 do 20 m | ≥ 12 stopni | `P` ≤ 1 | Strzela, gdy `xG` ≥ 0,06 i nie ma lepszej opcji (partner z `xG` wyższym o ≥ 0,1) |
| C. Strzał z półdystansu | `dist` 20 do 28 m | ≥ 10 stopni | `P` = 0 lub `Dt` rywala ≥ 0,8 s | Strzela, gdy `xG` ≥ 0,03 i brak podania do przodu `s` ≥ 1,2 s |
| D. Strzał z dystansu | `dist` > 28 m | ≥ 6 stopni | `P` = 0 | Tylko NAP/OP z wysokim STRZAŁ/DYSTANS; gdy podanie niemożliwe i czas z piłką > 2,5 s, losowo ≤ 8 % szans na próbę |
| E. Strzał z główki | piłka w locie do pola karnego rywala | | | Zawodnik, który ma `Dt` do piłki mniejszy niż obrońca, strzela głową (M5/M6); z `dist` ≤ 11 m |

Dla `xG` w prototypie (MUST) stosujemy uproszczoną tabelę `xG(dist, kąt)` (LATER dopracowanie wg `actions/pitch.js` tabeli zagrożenia). Wartości [SZAC]: 6 m centralnie 0,35; 11 m centralnie 0,18; 16 m 0,09; 22 m 0,04; 30 m 0,02; mnożnik kąta: kąt ≥ 40 stopni 1,0, 20 do 40 stopni 0,7, 10 do 20 stopni 0,4.
Cel statystyczny: 12 strzałów na drużynę na mecz, co daje ok. 1,2 do 1,45 gola na drużynę (rozdz. 8).
Wielkość: strzał nie jest „zawsze celny”: celność z atrybutów (STRZAŁ, presja, kąt, stopa) i z `goal.js` (cel w bramkę ok. 35 %).
Ponowny strzał: ten sam zawodnik nie strzela dwa razy w ciągu 3 s (po strzale drużyna przechodzi w `PO_STRACIE` lub `WOLNA`, jeśli dobitka).
Strzał pod presją (`P` ≥ 2): tylko wiersz A, w pozostałych presja blokuje strzał (blok obrońcy w M2/M6).

### 4.8 Podanie długie

Dozwolone, gdy:
1. W `S1` lub początek `S2`, `P` ≥ 1 lub rywal wysoko naciska (≥ 2 rywali w polu 30 m od piłki), i brak bezpiecznego krótkiego podania `s` ≥ 1,0 s.
2. Zmiana skrzydła: partner na przeciwnym skrzydle jest wolny (`P` = 0), odległość 30 do 55 m, piłka w `S2`, i brak rywala w pasie 3 m od toru. Co najwyżej 1 zmiana skrzydła na 25 s.
3. Do napastnika wysokiego (cel główki w S3): wiersz „wybicie”: piłka w `S1` lub bramkarz, cel NAP z GŁO/SIŁA wyższym od obrońcy rywala.
Odległość: 30 do 60 m. Celność około 45 do 55 % [SZAC]. Częstość: 25 do 40 długich na drużynę na mecz [SZAC].

### 4.9 Spalony

- Zawodnik jest na spalonym w momencie podania (`ax` odbiorcy > `ax` ostatniego przedostatniego obrońcy rywala + 0,0 m i `ax` odbiorcy > `ax` piłki, na połowie rywala, w uproszczeniu zasada FIFA).
- Podanie do zawodnika, który w momencie wypuszczenia jest na spalonym, jest dozwolone tylko w ramach błędu (częstość: AI sprawdza spalony z błędem, patrz niżej).
- Błąd oceny: pomocnik (podający) ocenia spalonego z błędem ±1,2 m (rozkład normalny, sigma 0,8 m) × (1 - WIZ/150). Dzięki temu spalony pojawia się ok. 2 razy na drużynę na mecz.
  Dodatkowo pułapka spalonego: linia obrony rywala w ruchu ±2 m między momentem decyzji a podaniem (częsta przyczyna spalonych).
- Sędzia (rozdz. 8): gwizdek dla spalonego w momencie podania; sędzia widzi 92 % przypadków (reszta „gra dalej”). [SZAC]

### 4.10 Wznowienia bramkarza i wyrzut ręką

- Po złapaniu piłki w polu bramkarz ma 2,0 s: (1) jeśli jest szybki partner wolny (`Dt` rywala ≥ 2,0 s) w S2, wyrzut ręką do 35 m lub kopnięcie w ruch w 4 s; (2) w przeciwnym razie krótkie podanie do ŚO lub BO (rozdz. 6.2).
- Wyrzut ręką: odległość do 35 m; kopnięcie z rąk: 45 do 65 m.

### 4.11 Wagi preferencji (prototyp)

Dla zawodnika z piłką, gdy nie zachodzi żaden wiersz „twardy” (strzał A, wymuszone), losujemy z wag z `softmax` na wartościach:

| Opcja | Wartość bazowa |
|---|---|
| Podanie bezpieczne (bok/tył) | 0,45 + 0,2 * (`P` ≥ 1) |
| Podanie do przodu | 0,55 - 0,2 * (`P` ≥ 1) |
| Prowadzenie | 0,25 - 0,2 * (`P` ≥ 1), 0 jeśli w prowadzeniu już 3,5 s |
| Podanie prostopadłe | 0,15, tylko gdy warunki 4.4 |
| Dośrodkowanie | 0,60, tylko w strefie skrzydła |
| Strzał | `xG` * 6 (tak, że xG 0,10 = 0,6) |
| Podanie długie | 0,10 + 0,25 * (`P` ≥ 2) + 0,2 * (wysoki rywal pressing) |

Wagi [SZAC]; dostrajane tylko przez kalibrację statystyk (rozdz. 8), nie przez wynik meczu.

## 5. Przejścia

### 5.1 Po stracie piłki (0 do 5 s): kontrpressing i powrót

Czas liczony od momentu, gdy drużyna rywala przejęła piłkę.

| Czas | Kto | Co |
|---|---|---|
| 0,0 do 1,0 s | Najbliższy piłki (nasz) w promieniu 8 m | Natychmiastowy nacisk (100 % prędkości) na nowego posiadacza; jeśli wcześniej był w pojedynku, kontynuuje |
| 0,0 do 1,0 s | 2 kolejnych w promieniu 8 do 14 m od piłki | Zamykają najbliższe linie podania, ustawiają się 3 do 5 m od najbliższego partnera rywala |
| 0,0 do 1,0 s | NAP/SN | Odcinają podanie do tyłu (do ŚO rywala), jeśli piłka na połowie rywala |
| 0,0 do 2,0 s | DP | Wchodzi w linię między piłką a bramką (jeśli bliżej piłki niż ŚO), asekuruje wejście ŚP |
| 0,0 do 3,0 s | ŚO i BO | Cofają się na `L` (bieg wsteczny 85 % lub obrót i sprint 100 % gdy piłka za linią) |
| 1,0 do 3,0 s | Jeśli rywal wyszedł z pressingu (piłka dalej niż 15 m od najbliższego naszego) | Kontrpressing przerywany; wszyscy wracają do bloku (rozdz. 2.1) |
| 3,0 do 5,0 s | Cała drużyna | Ustawienie w bloku, niepotrzebni zawodnicy w szeregu przywracają linię (rozdz. 2.5) |

Zasady:
- Kontrpressing trwa maksimum 5 s. Jeśli w 5 s nie odzyskaliśmy piłki, przechodzimy do bloku `OBRONA`. [SZAC]
- Faul taktyczny: gdy rywal ma szybką kontrę (nasza linia obrony wyprzedzona: rywal z piłką ma ≤ 2 naszych obrońców między sobą a bramką) a nasz zawodnik jest bliski (`D` ≤ 2 m), z szansą 0,25
  [SZAC] zatrzymuje faulem (żółta kartka wg sędziego, rozdz. 8). Zmusza do tego szybka kontra, ale to wciąż tylko prawdopodobieństwo.
- Przy utracie piłki w `S1` (własna tercja) nie ma kontrpressingu: tylko powrót do bloku (ryzyko).
- Zawodnicy, którzy nie są w kontrpressingu, biegną na swoje miejsce w bloku 100 % prędkości przez 3 s, potem normalnie.

### 5.2 Po odbiorze i kontra (0 do 5 s)

Czas od momentu, gdy odebraliśmy piłkę (tackle, przechwyt, obrona bramkarza, wybicie).

| Czas | Kto | Co |
|---|---|---|
| 0,0 do 0,8 s | Posiadacz piłki | Jeśli pod presją: podanie do najbliższego bezpiecznego partnera. Jeśli wolny: zagranie w przód (zasady poniżej) |
| 0,0 do 1,0 s | NAP/SN | Sprint 100 % w wolne pole za linią obrony rywala (do `ax` = `ball.ax` + 25, w stronę bramki rywala) |
| 0,0 do 1,2 s | OP/BP | Biegną do pozycji podania (8 do 16 m od posiadacza, kierunek do bramki) |
| 0,0 do 3,0 s | ŚP | Idą za piłką (drugi rzut), 85 % prędkości, do `ax` = `ball.ax` - 6 |
| 0,0 do 5,0 s | DP, ŚO | Idą do `ax` = 45 (ŚO nie wyżej niż 52), asekurują |
| 0,0 do 5,0 s | BO/WB | Podłączają się tylko, gdy strona jest wolna i rywal ma ≥ 3 zawodników za piłką (patrz 1.4); w innym przypadku zostają |
| 0,8 do 3,0 s | Posiadacz | Pierwsze zagranie po odbiorze: jeśli napastnik ma wolną drogę (podanie prostopadłe, `s` ≥ 1,0 s, bez spalonego), zagranie prostopadłe lub w przód 12 do 40 m w ciągu 1,2 s; jeśli nie, szybkie podanie do przodu do OP/BP w 1,5 s |

Kontra trwa maksimum 12 s od odbioru. Kończy się: (a) strzałem, (b) przekroczeniem `ax` ≥ 88 i próbą podania, (c) utratą piłki, (d) gdy po 12 s przewaga liczebna w strefie ataku ≤ 0, wtedy stan `ATAK` (rozgrywanie).
W kontrze podanie prostopadłe ma próg szansy 0,30 (niższy niż 0,35), strzał z `dist` ≤ 25 m (próg C niższy). [SZAC] Kontra to ryzyko z premią, rywal nieuporządkowany.
Rywal w tym czasie jest w stanie `PO_STRACIE`: jego kontrpressing działa symetrycznie (rozdz. 5.1).

## 6. Stałe fragmenty (wstępnie)

Ogólnie: po gwizdku piłka jest „martwa”, drużyny ustawiają się w 3 do 6 s (animacja: zawodnicy dochodzą na pozycje z prędkością 70 %), potem wykonawca ma 3,0 s na wykonanie.
Prototyp (MUST): aut, rzut od bramki, rożny w uproszczeniu, wolny w uproszczeniu. Karny: tylko zapis zasady.

### 6.1 Rzut z autu

- Wykonuje: najbliższy BO/WB/BP po stronie piłki (z danych; gdy dwóch, ten z mniejszym `Dt` do linii).
- Kierunek: z `S1` (własna tercja) do tyłu lub w bok do ŚO/DP (80 %), z `S2/S3` do przodu w nogę lub w wolne pole (rzut do NAP: tylko 20 %, długi wyrzut tylko dla zawodników z cechą, LATER).
- Opcje podania: dwóch partnerów w promieniu 10 do 18 m wykonuje „ruch do piłki” (jeden bliżej, jeden dalej), reszta zachowuje blok w stanie `ATAK`.
- Rywal: najbliższy kryje 2 m od wykonawcy, 1 zawodnik kryje bliższą opcję, reszta blok (bez pressingu wyższego niż średni).
- Czas wykonania: 4 do 6 s (po ustawieniu zawodników). Cel: ok. 20 autów na mecz (rozdz. 8).

### 6.2 Rzut od bramki

- Wykonuje: bramkarz.
- Rywal naciska wysoko (≥ 2 rywali w polu karnym przeciwnika albo w odległości do 25 m od piłki): długie zagranie 40 do 60 m do NAP (ma przewagę główkowania) lub do skrzydłowego (50/50).
  Rywal czeka w bloku: krótkie rozegranie do ŚO (ŚO rozstawieni szeroko, 16 do 20 m od bramkarza w polu karnym, BO wyżej).
  [SZAC] Standard: pressing rywala wymusza długą piłkę, niski blok zostawia krótkie rozegranie.
- Rywal przy rozegraniu krótkim: wysoki pressing (4 zawodników) idzie na ŚO/BO i DP; jeśli rozegranie krótkie, zespół rywala skacze 3 s po podaniu.
- Czas wykonania: 4 do 8 s.

### 6.3 Rzut rożny

- Wykonuje: BP/SN/OP z największym DOS po stronie rożnego (dwa rożne: strona prawego i lewego; zawodnik ze słabszą nogą po tej stronie, jeśli dane są, LATER; w prototypie najlepszy dośrodkowujący bez względu na nogę).
- Atak (my): w polu 4 do 5 zawodników (ŚO z GŁO, 2 NAP/SN, ŚP) rozstawionych: bliższy słupek 1 (5 m od linii bramkowej), środek 6 m 2, dalszy słupek 1, krawędź pola karnego 2 (strzał z drugiej fali, 18 do 20 m od bramki).
  Zostają: 1 ŚO + DP + 1 BO (asekuracja przeciwko kontrze, 3 zawodników na `ax` ≈ 52).
- Obrona (rywal): bramkarz na bramce (4 m od linii bramkowej), 2 przy słupkach, 5 w strefie (pole bramkowe), 2 kryją krawędź pola karnego, 2 ostatni przy linii środkowej (asekuracja).
  Kryjenie mieszane (strefa przed bramką, krycie indywidualne napastników w polu): [SZAC] standard w ligach.
- Typ: z szansą 60 % w pole bramkowe (lot 1,4 do 1,9 s), 25 % na krawędź pola karnego (strzał z drugiej fali), 15 % krótko do partnera (zagranie krótkie, zwłaszcza przy wątłym ataku powietrznym).
- Wynik z modelu piłki (M5/M6); w prototypie wynik rożnego = w 75 % wybicie obrońcy, w ok. 12 % strzał głową, w ok. 5 % gol, reszta (8 %) piłka poza boiskiem/niecelna. [SZAC] Wynik ma wynikać z przebiegu (rozdz. 9), liczby są tylko oczekiwaniem do kalibracji.
- Cel: ok. 9 rożnych na mecz (rozdz. 8).

### 6.4 Rzut wolny

- Wykonuje: zawodnik z najwyższym RZUTY WOLNE/STRZAŁ w drużynie w promieniu 25 m od piłki (bez sztucznego wyznaczania, dane rozstrzygają); w prototypie najlepszy `STR` wolnych dostępny.
- Mur: liczba zawodników zależna od odległości do bramki: `dist` > 35 m: 0; 28 do 35 m: 2; 22 do 28 m: 3; 16 do 22 m: 4; poniżej 16 m (przed polem karnym): 5. Mur 9,15 m od piłki na linii piłka-środek bramki; wykonawca rywala widoczny; ustawienie murem według rozdz. 6.4 b.
  Brak wyboru: muru nie ustawia nikt z pola poza bramkarzem (kierunek wskazuje; mur ma zawodników najwyższych w składzie). [SZAC]
- Bramkarz ustawia się na bliższym słupku przy murze (strona bliższa piłki) lub na środku, gdy mur 4 i więcej.
- Rozstrzygnięcie: 
  - `dist` ≤ 28 m i kąt ≥ 12 stopni: strzał bezpośredni (65 %), podanie krótkie (15 %), dośrodkowanie (20 %), jeśli jest wykonawca z atrybutem;
  - `dist` 28 do 40 m i piłka na `ax` ≥ 65: dośrodkowanie w pole (80 %), krótkie rozegranie (20 %);
  - Pozostałe (`ax` < 65): krótkie lub średnie podanie w bezpieczną strefę (jak normalne podanie, rozdz. 4.3) w 3 s.
  [SZAC] Rzuty wolne z dala od bramki są rozgrywane, z bliska strzelane.
- Ustawienie reszty: pole karne: 4 napastników / obrońców jak w rożnym; w murze nie ma więcej niż 5; reszta w linii spalonego rywala.
- Faul w polu karnym (karny): patrz niżej. Czas wykonania: 4 do 8 s.
- Rzut wolny pośredni: LATER.

### 6.5 Rzut karny (poza prototypem: tylko zasada)

- Wykonuje: zawodnik z najwyższą wartością RZUTY KARNE (lub STRZAŁ + opanowanie), bez sztucznego kierowania; zasada: decyzja wykonawcy w granicach 0,5 s przed strzałem.
- Ustawienie: piłka na 11 m, pozostali (obie drużyny) poza polem karnym i poza łukiem 9,15 m, bramkarz na linii; zawodnicy wchodzą w pole po strzale.
- Wynik: z atrybutów wykonawcy i bramkarza (PEW, KAR vs REF), bez sztucznego procentu (oczekiwanie ok. 75 do 78 % gola jako kryterium kalibracji, nie parametr).
- Prototyp: nie wchodzi (faul w polu = wolny w polu karnym; LATER karny pełny).

## 7. Tabela liczb [SZAC] z uzasadnieniem (zbiór)

Wszystkie liczby oznaczone [SZAC] są w tym dokumencie powyżej z uzasadnieniem w pobliżu. Tabela zbiorcza zmiennych do konfiguracji (`config` w module, zmieniane tylko w etapie 4):

| Parametr | Wartość startowa | Zakres kalibracji | Uzasadnienie |
|---|---|---|---|
| Krok decyzji | 0,4 s | stały | Zgodne z planem (krok ruchu 0,2 s, decyzje co 2 kroki) |
| Min. czas z piłką | 0,8 s | 0,6 do 1,0 | Piłkarz nie gra „z pierwszej” w każdej sytuacji; z pierwszej tylko przy wolnym partnerze |
| Średni czas z piłką | 1,5 do 2,5 s | | Daje 800 do 900 podań przy ~50 min efektywnej gry |
| Maks. prowadzenie | 3,5 s | 2,5 do 4,5 | Chroni przed rajdami bez końca |
| Linia obrony (średnia) | `ball.ax` - 30, 28 do 42 | 24 do 46 | Blok środkowy |
| Rozstaw ŚO | 16 do 20 m | | Standard |
| Zwartość (długość) obrona | ≤ 38 m | 34 do 42 | Zwarty blok |
| Zwartość (długość) atak | ≤ 50 m | 44 do 56 | Zwarty blok w ataku |
| Szerokość OBRONA | 38 do 46 m | | Zwężenie do środka |
| Szerokość ATAK | 54 do 62 m | | Rozciągnięcie obrony rywala |
| Pressing (linia, wariant średni) | `ball.ax` ≥ 40 | 30 do 55 | Wejście w pressing po przekroczeniu własnej tercji |
| Max naciskających | 3 | 2 do 4 | Struktura bloku |
| Wyzwalacz `D` | ≤ 12 m (tyłem), ≤ 6 m (z przodu) | | Zasięg 3 s biegu |
| Max pressing ciągły | 8 s | 5 do 10 | Zmęczenie |
| Kontrpressing | 5 s | 4 do 6 | Gegenpressing |
| Min. bezpieczeństwo podania `s` | 1,0 s (bezpieczne), 1,2 s (do przodu) | | Czas przechwytu rywala |
| Próg strzału A/B/C/D | `dist` 11 / 20 / 28 / 40+ i `xG` 0,18 / 0,06 / 0,03 | | Cel 12 strzałów na drużynę |
| Próg szansy prostopadłego | 0,35 (0,30 w kontrze) | 0,25 do 0,45 | Ryzyko premiowane |
| Dośrodkowanie `ax` | ≥ 75 | 70 do 82 | Linia pola karnego z boku |
| Szansa faulu taktycznego po stracie | 0,25 | 0,10 do 0,40 | Realia ligi |
| Mur | 0 / 2 / 3 / 4 / 5 | | Standard |
| Błąd oceny spalonego | sigma 0,8 m | 0,5 do 1,2 | Dla ok. 4 spalonych |
| Temperatura softmax wyboru | 0,15 | 0,10 do 0,25 | Sporadyczne „gorsze” wybory zamiast sztucznych błędów |

## 8. Cele statystyczne całego meczu (dla kalibracji, matematyk)

Wartości dla obu drużyn łącznie (jeśli nie napisano inaczej). Kalibracja przez zmianę progów z rozdz. 7 i atrybutów modelu, nigdy przez wpisywanie wyniku.

| Statystyka | Cel | Dźwignie (parametry zespołu) | Uwagi |
|---|---|---|---|
| Gole | 2,4 do 2,9 | Progi strzału A/B/C, wolne/rożne, kontra | Wynika z strzałów i obrony (zasada 9) |
| Strzały | ok. 24 (12 na drużynę) | Progi strzału (4.7), dośrodkowanie (4.6), tempo ataku | |
| Strzały celne | ok. 35 % (ok. 8,5 łącznie) | Model strzału `goal.js`; nie tu | Strzał celny = w światło bramki lub obroniony |
| Posiadanie | 45 do 55 % dla każdej | Długość czasu z piłką, kontrpressing, przewaga atrybutów | Silniejsza drużyna może wyjść poza (wyjątek zasady atrybutów), ale średnia dla równych zespołów 50 % |
| Podania | 800 do 900 łącznie | Czas z piłką (4.3), wagi (4.11) | Ok. 425 na drużynę |
| Celność podań | 78 do 84 % | Model `pass.js`, dobór ryzyka w 4.3/4.4 | |
| Auty | ok. 20 | Wybicia, podania w aut, pressing | Jeśli model da ok. 35 do 40, zgłosić matematykowi (rzeczywiste ligi ok. 35 do 40 łącznie); przyjęto cel z zadania |
| Rożne | ok. 9 | Blok strzałów, dośrodkowania wybite na rożny, obrony bramkarza | |
| Wolne/faule | ok. 25 | Wślizg, pressing, faul taktyczny po stracie (5.1), pojedynki M2 | Rozstrzyga sędzia (`sedziowie.md`) |
| Spalone | ok. 4 | Błąd oceny spalonego (4.9), częstość prostopadłych (4.4) | |
| Żółte | ok. 4 | Faule taktyczne, pojedynki | Kartki wg sędziego, w prototypie prosty model (faul z kontry = prawdopodobieństwo żółtej 0,5) |
| Dośrodkowania | 28 do 36 łącznie | 4.6 | |
| Podania długie | 50 do 80 łącznie | 4.8 | |
| Wejścia/wślizgi | 35 do 50 łącznie | 3.4 | |

## 9. Zasady obowiązujące wszystkich zawodników (gracz i AI)

1. Jeden zespół reguł: każdy zawodnik (drużyna gracza, rywal, AI, w przyszłości sterowany przez gracza) używa tej samej logiki, tych samych parametrów i tych samych funkcji ruchu (M1) i pojedynku (M2).
   Gracz zmienia tylko taktykę i skład (dane), nie reguły.
2. Brak sztucznych sufitów i podłóg: nie ma limitu strzałów, podań, goli, posiadania ani „gumki” (rubber banding). Gdy drużyna przegrywa, nie biegnie szybciej ani nie ma większej celności.
   Wpływ wyniku jest wyłącznie przez taktykę z danych (LATER), nigdy przez ukryty bonus.
3. Wynik wynika z przebiegu: gole padają wyłącznie z toru piłki, ustawienia, atrybutów i pojedynków. Zespół AI nie zna wyniku „z góry”; nie ma wylosowanego wyniku meczu.
4. Informacja: zawodnik widzi tylko to, co widzi z odległości i kątem (odczyt toru, DEC, WIZ); reakcja na zdarzenie z opóźnieniem (`moveParams.reaction`). Boty nie „widzą” przez zawodników.
5. Atrybuty rozstrzygają: lepszy podaje celniej, szybciej biega, wygrywa więcej pojedynków. Różnica zespołów wynika z ich danych (siła, forma, morale, zmęczenie).
6. Losowość: ten sam generator (seedowany) dla każdej drużyny; powtórzenie meczu z tym samym ziarnem daje ten sam przebieg (determinizm do testów).
7. Błędy ludzkie są dopuszczalne i potrzebne (temperatura softmax, rozrzut podania, przyjęcie), ale zawsze z modelu, nie z „kostki na wynik”.
8. Różnica taktyk (wysoka/średnia/niska linia, pressing) to zmiana parametrów z rozdz. 2, 3 i 4, bez zmian w kodzie decyzji.

## 10. MUST i LATER

### MUST na pierwszy pokaz (prosto i szybko)
- Stany drużyny: `ATAK`, `OBRONA`, `PO_STRACIE`, `PO_ODBIORZE`, `WOLNA`; przełączanie wg rozdz. 2.4.
- Pozycja docelowa = `dom` z formacji + przesunięcie boczne `k` (2.3) + wysokość linii (średnia, 2.1/2.2), jedna taktyka (średnia).
- Role: bramkarz (podstawowy), ŚO/BO (linia, asekuracja), DP/ŚP/OP/BP/SN/NAP (podstawowe pozycje bez piłki; wbieg NAP i BP za linię w ataku).
- Pressing: jeden naciskający, drugi w odległości 10 m (3.2), blok poza polem; wyzwalacz `D` (3.3).
- Wybór akcji: strzał (progi A/B/C), podanie bezpieczne/do przodu (4.3), prowadzenie (max 3,5 s), podanie długie jako wyjście z presji, dośrodkowanie z `ax` ≥ 75.
- Spalony: prosty (4.9) z błędem oceny.
- Przejścia po stracie i odbiorze: tabele 5.1 i 5.2 w skróconej wersji (kontrpressing 3 osób, kontra: NAP biegnie, pierwsze podanie prostopadłe).
- Stałe fragmenty: aut, rzut od bramki (krótko / długo), rożny (centra w pole), wolny (strzał z bliska, centra z dala).
- Zasady rozdz. 9 (te same reguły dla każdego, brak sterowania wynikiem).
- Konfig `config` z rozdz. 7 jako jedyny plik wartości (zmieniany w etapie 4).

### LATER
- Warianty linii (wysoka/niska) i pressingu (wysoki/niski blok), zależne od taktyki gracza.
- Wahadłowi WB (specjalna rola), asekuracja jednego z dwóch bocznych (pełna), stan zmęczenia pressingu.
- Dośrodkowania cofnięte i drugi słupek (pełny wzorzec), kryjenie mieszane w rożnych (pełne), mur z zawodnikami wg wzrostu.
- Faul taktyczny i kartki wg przepisów (krok D), VAR, karny pełny, rzut wolny pośredni.
- Pułapka spalonego jako świadoma decyzja obrony (w prototypie tylko błąd oceny).
- Cechy indywidualne (rajdy wybitnych dryblerów jako osobna analiza, gra tyłem, słabsza noga).
- Zmiany w trakcie meczu, taktyka gracza w meczu (poza prototypem).
