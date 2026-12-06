# Wdrożenie: klauzula awansu w kontraktach i dynamiczny prestiż klubu

Stan: Dec 6, 2026. Dokument do wdrożenia przez inny profil Claude (opcja 3 z analizy: obie zmiany razem).
Analiza, pomiary i raport eksperta: `docs/kolejka.md`, rozdział „Klub z IV ligi po awansach traci skład”.
Wszystkie liczby w tym dokumencie to [SZAC], chyba że opisano inaczej.

## 0. Zanim zaczniesz

1. `git pull`, przeczytaj `CLAUDE.md`, najnowsze wpisy `docs/dziennik.md`, rozdział z `docs/kolejka.md` (wyżej) i `docs/reputacja.md`.
2. Właściciel zatwierdził kierunek: opcja 3 (klauzula awansu i zasada A) oraz podniesienie wersji gry.
   **Nie zatwierdził jeszcze liczb.** Przed kodem zadaj właścicielowi jedno pytanie z czterema punktami, z przykładami
   liczbowymi z rozdziałów 2 i 3 (domyślnie: rekomendacje z tego dokumentu):
   - wysokość klauzuli awansu (rozdz. 2.2), czy zapytać jeszcze eksperta piłkarskiego,
   - ochrona wielkich marek: miękka pamięć (polecana), twarde dno (dane - 2) albo tylko w górę (rozdz. 3.3),
   - tempo wzrostu prestiżu: 0,35 (polecane) czy 0,5,
   - premia ligi `TIER_REP` dla 2 Ligi +5 i III ligi +2 (rozdz. 4): tak czy nie.
3. Agenci według `CLAUDE.md`: przed uruchomieniem pokaż właścicielowi listę z modelem i wysiłkiem. Propozycja:
   wdrożenie Opus high, kontrola jakości i kalibracja Opus high.
4. Wersja: podnieś liczbę po kropce w `src/config/version.js` (dziś `v1.26.3 Beta`, czyli `v1.26.4 Beta`,
   jeśli w międzyczasie nikt jej nie podniósł). Numer na końcu opisu commita.

## 1. Problem (skrót)

Gracz zaczął w klubie IV ligi, awansował i po 5 sezonach odeszło ok. 3/4 składu. Symulacja (5 sezonów, 2 ziarna,
4 kluby) pokazała:
- ok. 3/4 kadry startowej odchodzi w każdym klubie (kontrakty startowe 1-4 lata i koniec kariery to ok. 62 % odejść),
- problem tylko klubu z IV ligi: pensje z IV ligi. Po awansie wynoszą 0,36-0,56 stawki rynkowej nowej ligi, więc przy
  przedłużeniu zawodnik żąda 2,0-2,6 x obecna pensja (`openNegotiation`, baza `max(obecna, 0,9 x rynkowa)`),
- odmowy przedłużenia zależą od reputacji klubu: prestiż 2 daje ok. 20 % odmów w 2 Lidze, 1 Lidze i Ekstraklasie,
  kluby rodzime 0-3 %. Prestiż jest stały z danych, a premia ligi (`TIER_REP`) jest 0 dla 2 Ligi i niżej.

## 2. Część 1: klauzula awansu w kontraktach zawodników

### 2.1 Zasada

Po awansie klubu pensja każdego zawodnika z kontraktem rośnie o klauzulę awansu. To odwrotność istniejącej obniżki po
spadku (`relegationCut`, domyślnie `FIN.RELEGATION_WAGE_CUT` 0,3). Te same zasady dla gracza i klubów AI.

### 2.2 Liczby (do potwierdzenia przez właściciela)

Stawka rynkowa rośnie przy awansie (`TIER_WAGE` w `src/career/negotiation.js`): IV liga 0,12 → III liga 0,2 (x1,67),
III liga → 2 Liga 0,38 (x1,9), 2 Liga → 1 Liga 0,66 (x1,74), 1 Liga → Ekstraklasa 1 (x1,52).
Rekomendacja: klauzula domyślna to mniej więcej połowa tego skoku, według ligi, do której klub awansował:

| Awans do | Podwyżka domyślna |
|---|---|
| III liga (z IV ligi) | +35 % |
| 2 Liga | +40 % |
| 1 Liga | +35 % |
| Ekstraklasa | +25 % |

Do tego pensja po awansie nie niższa niż minimum nowej ligi (`minWage`: IV liga 250 zł, ligi 1-4 500 zł tygodniowo).

Przykład: zawodnik ma 1000 zł tygodniowo w IV lidze. Po awansie do III ligi ma 1350 zł. Przy przedłużeniu żąda ok.
1,05-1,35 x max(1350, 0,9 x rynkowa) zamiast ok. 2000-2600 zł od pensji 1000 zł.
Budżet płac rośnie przy awansie mocniej (`FIN.K_WAGE`: IV → III x2, III → 2 Liga x1,9, 2 → 1 Liga x2,7, 1 Liga → Ekstraklasa x2,5),
więc podwyżka mieści się w budżecie. Sprawdź to w kalibracji (rozdz. 6).

### 2.3 Kod

- `src/season/rollover.js` ok. linii 366-372: obok obniżki po spadku (`if (old?.tier && c.tier > old.tier)`) dodać gałąź
  awansu `c.tier < old.tier`: `p.contract.wage = round100(wage x (1 + (p.contract.promotionRaise ?? PROMO_WAGE.raise[c.tier])))`,
  potem `max` z minimum ligi, `p.wage = p.contract.wage`. Pomijać `p.loan` i zawodników bez kontraktu (jak przy spadku).
  Awans o dwa poziomy naraz w grze nie występuje; gdyby wystąpił, zastosuj klauzulę raz.
- Stałe: nowy obiekt `PROMO_WAGE = { on: true, raise: { 4: 0.35, 3: 0.4, 2: 0.35, 1: 0.25 } }` obok `FIN.RELEGATION_WAGE_CUT`
  w `src/career/finance.js` (albo w `src/config/`), z komentarzem [SZAC]. Wyłącznik `on: false` przywraca stan sprzed zmiany.
- Pole kontraktu `promotionRaise` (opcjonalne, jak `relegationCut`): w tym wdrożeniu tylko odczyt, gdy istnieje.
  Negocjacje i Edytor bez zmian, chyba że właściciel poprosi (wtedy: `src/career/negotiation.js` element oferty,
  `src/career/editor.js` pole formularza, `src/ui/negotiationView.js` opis, format edytora w `editor.js` linia 62).
- Poczta klubu gracza po awansie: jedna wiadomość (np. „Klauzula awansu: pensje zawodników rosną o 35 %, łącznie
  +X zł tygodniowo”), wzór wiadomości sponsorów po awansie w `src/career/sponsors.js` ok. linii 302. Tekst przez `esc()`
  tylko w UI; wiadomość przez `createMessage` jak w innych systemach.
- Sponsorzy mają osobną klauzulę awansu (`SP.PROMO_RAISE` w `sponsors.js`), nie mylić i nie łączyć.

## 3. Część 2: dynamiczny prestiż klubu (zasada A, rekomendacja eksperta)

### 3.1 Zasada

Reputacja klubu to dziś `prestiż x 7 + TIER_REP[liga] + marka` (`clubBaseReputation` w `src/career/reputation.js`,
marka `repState.brand` w `src/career/reputationSystem.js`). Prestiż z danych (`club.prestige`) jest stały.
Po zmianie prestiż do reputacji staje się dynamiczny: raz po sezonie przesuwa się w stronę celu wynikającego z ligi
i siły kadry. Prestiż z danych zostaje jako „historia” i dla wszystkich innych systemów.

### 3.2 Wzór

Liczony przy przełomie sezonu, dla ligi, w której klub zagra w nowym sezonie:

```text
poziom ligi  = stała średnia prestiżu z danych startowych: Ekstraklasa 7,1; 1 Liga 5,5; 2 Liga 3,75; III liga 2,9; IV liga 2,85
siła         = +1 dla najsilniejszej kadry w lidze, -1 dla najsłabszej, liniowo po miejscu w rankingu
               (ranking po top14 = średnia OVR 14 najlepszych, funkcja top14 w src/season/leagues.js)
S            = poziom ligi + siła
cel          = S + 0,5 x max(0, historia - S)              pamięć: połowa przewagi historycznej
prestiż     += 0,35 x (cel - prestiż), gdy cel > prestiż;  0,20 x (cel - prestiż), gdy cel < prestiż
historia     = prestiż z danych na start; gdy prestiż > historia: historia += 0,1 x (prestiż - historia); nigdy w dół
granice 1-10, ułamki (2 miejsca po przecinku)
```

Pułapki:
- **Siła z prawdziwej kadry, nie z `c.L`.** `c.L` pochodzi z danych i nie rośnie, gdy gracz kupuje zawodników. Z `c.L`
  klub z IV ligi zawsze wychodzi najsłabszy i zasada nie działa (prestiż 2 po 5 sezonach: 3,6 zamiast 4,9).
- **Poziom ligi to stała, nie bieżąca mediana prestiżu.** Mediana z bieżących wartości tworzy pętlę i inflację.
- Ranking w obrębie poziomu ligi (`c.tier`), tylko kluby z kadrą (`game.world.clubs[id]`), bez rezerw (`c.parent`).
  Kluby IV ligi bez kadr (grupy niegrywalne) zostają z prestiżem z danych.
- Symulacja pokazała, że słaby klub z IV ligi po awansie traci prestiż (2 Liga: 3,6 → 2,9). To zgodne z zasadą
  (słaba kadra w nowej lidze), ale napisz o tym właścicielowi w raporcie.

### 3.3 Warianty ochrony marek (wybór właściciela)

| Wariant | Opis | Legia (10), przeciętna kadra, reputacja w 5 sezonach |
|---|---|---|
| Miękka pamięć (polecany) | jak wzór wyżej | 95 / 93 / 91 / 90 / 89, docelowo prestiż 8,55 (reputacja 85) |
| Twarde dno | bez pamięci, dno = dane - 2, tempo 1/3 w obie strony | 95 / 88 / 83 / 81 / 81 |
| Tylko w górę | prestiż nigdy nie spada | 95 przez cały czas; średnia 1 Ligi +0,53 w 10 sezonów (inflacja) |

Przykład dla zgłoszenia (miękka pamięć, tempo 0,35, z premią ligi z rozdz. 4): klub z prestiżem 2, awans co sezon
z IV ligi do 1 Ligi, mocna kadra: reputacja bez marki 14 / 21 / 28 / 42 / 46 (dziś 14 / 14 / 14 / 26 / 26).
Przy tempie 0,5: 14 / 23 / 31 / 46 / 51. Inne przykłady eksperta: `docs/kolejka.md`.

### 3.4 Kod

- Stan w zapisie: `game.repState.pres = { [clubId]: { p: prestiż, h: historia } }` (wzór `ensureReputation` w
  `src/career/reputationSystem.js`: brak wpisu = prestiż i historia z danych, więc stare zapisy działają bez migracji).
- Nowa funkcja np. `prestigeSeasonStep(game)` w `reputationSystem.js`. Wywołanie w `src/season/rollover.js` **po**
  `applyLeagueState(game)` (ok. linii 309, nowe ligi znane) i **przed** `applyClubRep(game)` (linia 310).
  `reputationSeasonEnd` (linia 265) liczy markę jeszcze na starych ligach: tego nie ruszać.
  Sprawdź, czy w chwili wywołania kadry są już po wygaśnięciu kontraktów 30 czerwca; jeśli nie, opisz to w dzienniku
  (siła z kadry końca sezonu też jest do przyjęcia).
- Reputacja: `clubBaseReputation(club)` używa `club.prestige`. Nie zmieniaj `club.prestige` (używają go finanse:
  ranking TV `FIN.TV_RANKING`, kibice, sztab, `startClubPoints`, negocjacje klubów). Zamiast tego w `applyClubRep`
  licz bazę z prestiżu dynamicznego: `p x 7 + TIER_REP + marka` i ustawiaj `c.rep` także dla klubów, które mają wpis
  w `pres`, a nie mają marki (dziś pętla idzie tylko po `brand`). `touched` musi obejmować oba przypadki.
  Uważaj na `src/career/reputation.js:99` (`club.rep ?? clubBaseReputation(...)`): z ustawionym `c.rep` działa samo.
- Wyłącznik: `PRESTIGE = { on: true, up: 0.35, down: 0.2, memory: 0.5, histUp: 0.1, level: {1: 7.1, 2: 5.5, 3: 3.75, 4: 2.9, 5: 2.85} }`
  w `src/career/reputationSystem.js` (obok `REP`) z komentarzem [SZAC]. `on: false`: `applyClubRep` ignoruje `pres`.
- UI: na razie bez nowego widoku. Jeśli reputacja klubu jest gdzieś pokazana (karta klubu), sprawdź, że pokazuje nową
  wartość. Nowy widok tylko za zgodą właściciela.

## 4. Część 3 (osobna decyzja): premia ligi dla 2 Ligi i III ligi

`TIER_REP` w `src/career/reputation.js:38` = `{ 1: 25, 2: 12, 3: 0 }`; 2 Liga, III i IV liga mają 0.
Rekomendacja eksperta: 2 Liga 5, III liga 2, IV liga 0. Działa wobec zawodników z innych lig, w obrębie ligi niczego
nie przesuwa. Zmienia wszystkie kluby tych lig, więc wymaga kalibracji transferów (rozdz. 6). Wdrażać tylko po „tak”
właściciela.

## 5. Zapis, stare zapisy, determinizm

- Stare zapisy: brak `repState.pres` = prestiż z danych, pierwszy krok przy najbliższym przełomie sezonu.
- Klauzula awansu nie zmienia formatu zapisu (`promotionRaise` opcjonalne).
- Bez RNG w obu zmianach (wynik deterministyczny). Złote skróty `tests/bitGolden.test.mjs` mogą się zmienić po
  przełomie sezonu: przelicz je i opisz w komentarzu testu i w dzienniku (tak robiono wcześniej).

## 6. Testy i kalibracja

Nowe testy (`node --test`):
- `tests/promotionRaise.test.mjs`: awans podnosi pensję o klauzulę według ligi, własna `promotionRaise` ma pierwszeństwo,
  minimum ligi, wypożyczeni bez zmian, spadek bez zmian (stara obniżka), wyłącznik `PROMO_WAGE.on = false`, klub AI tak samo.
- `tests/prestige.test.mjs`: krok wzoru (w górę 0,35, w dół 0,2, pamięć, historia rośnie, nigdy w dół), granice 1-10,
  ranking z top14 (klub gracza z mocną kadrą dostaje +1), kluby bez kadr bez zmian, stary zapis bez `pres`, wyłącznik,
  `applyClubRep` ustawia `c.rep` dla klubu z `pres` bez marki, `club.prestige` się nie zmienia.
- Istniejące: `tests/reputation.test.mjs`, `tests/fourthLeaguePlay.test.mjs`, `tests/bitGolden.test.mjs`, pełny `npm test`
  (ponad 2 min, limit 600000 ms albo tło, wynik sprawdzać osobno).

Kalibracja (przed i po, wyniki do `docs/reputacja.md`):
- `node tools/multiseason.mjs widzew <ziarno> 10` dla 2-3 ziaren: średni prestiż dynamiczny na ligę (cel: Ekstraklasa
  ok. 7,1-7,4, 1 Liga ok. 5,5-5,8), liczba klubów z prestiżem 9+, liczba różnych mistrzów w 10 sezonach, współczynnik
  Polski i najwyższe P5 polskiego klubu (kryteria `docs/reputacja.md` rozdz. 4), p50 reputacji regularnych zawodników
  Ekstraklasy (cel 44-52).
- Klub z IV ligi: odmowy przedłużenia po 2 sezonach w 1 Lidze najwyżej ok. 5 %; pensje po awansie wobec stawki rynkowej;
  saldo klubu po klauzuli awansu (czy budżet płac wystarcza). Skrypty z analizy były w scratchpadzie poprzedniej sesji
  i nie są w repozytorium: odtwórz pomiar wzorem `newGameIV` z `tests/fourthLeaguePlay.test.mjs` i pętlą z `tools/multiseason.mjs`.
- `npm run perf` (bez `--save`): krok prestiżu raz na sezon nie powinien zmienić czasu.

## 7. Dokumentacja po wdrożeniu

- `docs/reputacja.md`: nowy rozdział „Prestiż dynamiczny” (wzór, liczby, wyłącznik, kalibracja przed i po).
- `docs/finanse.md` albo `docs/negocjacje.md`: klauzula awansu obok obniżki po spadku.
- `docs/funkcje.md`: linia dla obu funkcji (w tym samym commicie).
- `docs/kolejka.md`: usuń rozdział „Klub z IV ligi po awansach traci skład” albo zostaw w nim tylko to, czego nie wdrożono.
- `docs/dziennik.md`: wpis na górze. Po zmianie plików gry `npm run sw`. Commit po polsku, jedno zdanie o efekcie dla
  gracza, z numerem wersji, push na `main` (zasady w `CLAUDE.md`).
