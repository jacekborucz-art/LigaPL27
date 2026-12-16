# Edytor i datapack

Prosty edytor gry: nazwy klubów, stadion, pojemność, finanse klubu oraz dane i atrybuty zawodników. Każda zmiana działa od razu w bieżącej grze i trafia do datapacku, który można zapisać do pliku i wczytać w innej grze.

Kod: `src/career/editor.js` (logika, walidacja, datapack), `src/ui/editorView.js` (ekran), `src/styles/editor.css`, obsługa w `src/app.js` (ekran `editor`). Testy: `tests/editor.test.mjs`.

## Jak używać

1. W grze otwórz **Opcje** (na PC przycisk u dołu bocznego menu, na telefonie menu w nagłówku, potem Opcje).
2. Kliknij **Edytor**. Okno się zamyka, otwiera się pełny ekran edytora. **Wróć do gry** (albo Escape) wraca do gry.
3. Zakładki:
   - **Kluby**: lista klubów z kadrą w grze, filtr ligi (Ekstraklasa, 1 Liga, 2 Liga, Wszystkie) i wyszukiwarka. Kliknięcie klubu otwiera formularz: nazwa, nazwa skrócona, nazwa stadionu, pojemność stadionu, saldo, budżet transferowy, budżet płac (tygodniowo). Pod formularzem kadra klubu; kliknięcie zawodnika otwiera jego formularz w tym samym oknie (przycisk „Wróć do klubu”).
   - **Kluby, IV liga**: osobny filtr „IV liga” z klubami IV ligi (276 klubów z danych, w karierze z IV ligą aktualny skład 16 grup razem z klubami z poziomu 6 po awansie; opis wiersza „IV liga, grupa dolnośląska”, wyszukiwanie po nazwie, skrócie i mieście). Te kluby nie mają kadry w grze, więc formularz ma: nazwę, skrót, herb z pliku, dwie barwy (wybór koloru i pole #RRGGBB), nazwę stadionu i pojemność stadionu, plus Zapisz zmiany i Przywróć oryginał. Finansów, kadry, ludzi i rywali tych klubów nie zmienisz, bo gra ich nie ma (decyzja eksperta, Dec 16, 2026: bez finansów i kadry dla klubów spoza grupy gracza, bo w grze nie ma dla nich danych). Zakres: [Klub IV ligi](#klub-iv-ligi-nov-26-2026).
   - **Zawodnicy**: wyszukiwanie po imieniu i nazwisku, filtr klubu i pozycji, najwyżej 100 wyników (od najwyższego OVR). Formularz: imię, nazwisko, narodowość, pozycja, data urodzenia, wszystkie atrybuty 1-20 w grupach jak w grze (techniczne, mentalne, fizyczne, bramkarskie) i potencjał (ukryty POT, 1-20, z dokładnością do 0,1).
   - **Datapack**: liczba zmienionych klubów i zawodników, eksport do pliku, wczytanie pliku, wyczyszczenie datapacku.
4. **Zapisz zmiany** stosuje formularz w grze i zapisuje grę w slocie. Enter w polu formularza działa tak samo.

Na PC lista jest po lewej, formularz po prawej. Na telefonie jedna kolumna: lista, a po wyborze formularz z przyciskiem „Wróć do listy”.

## Walidacja

| Pole | Zasada |
|---|---|
| Nazwa klubu | od 2 do 40 znaków |
| Nazwa skrócona | od 2 do 5 liter lub cyfr |
| Nazwa stadionu | do 60 znaków, puste pole = brak nazwy |
| Pojemność stadionu | liczba całkowita od 500 do 100 000 (klub IV ligi: od 100 do 100 000, puste pole = wartość z danych) |
| Barwy klubu (ligi 1-4 i IV liga) | 2 wymagane i 2 opcjonalne kolory #RRGGBB (barwa 3 i 4 na później w grze, puste pomijane; wielkość liter bez znaczenia, zapis wielkimi) |
| Saldo | liczba całkowita od -1 000 000 000 do 10 000 000 000 zł |
| Budżety (transferowy, płac) | liczba całkowita od 0 do 10 000 000 000 zł |
| Imię, nazwisko | od 1 do 40 znaków |
| Narodowość, pozycja | tylko z listy gry (`NAT_NAMES`, `POS_NAMES`) |
| Data urodzenia | RRRR-MM-DD, wiek w dniu gry od 15 do 45 lat |
| Atrybuty | liczby całkowite 1-20 |
| Potencjał | 1-20, jedno miejsce po przecinku |

W polach liczbowych formularza można pisać spacje (np. `25 000`). Wszystkie teksty trafiają do HTML przez `esc()`.

## Co zmienia edycja

- **Nazwa, skrót, stadion**: pola wspólnych obiektów klubów (`CLUBS_PL`, `CLUBS_L3`). Te obiekty są stanem modułu, nie zapisu gry, dlatego `applyPack(game)` (wołane w `ensureGameShape`, czyli przy każdym wczytaniu gry) najpierw przywraca oryginały zdjęte przy starcie modułu, a potem nakłada zmiany z `game.editor`. Ekran startowy i nowa kariera wołają `restoreOriginals()`, więc inny zapis widzi oryginalne nazwy. Nazwa stadionu pojawia się w informacjach o meczu (zamiast „Stadion gospodarzy”) i w widoku klubu.
- **Pojemność**: przez infrastrukturę (`src/career/infrastructure.js`). Edytor ustawia rozbudowę trybun `game.infra.clubs[id].seats` = pojemność minus pojemność z danych klubu (może być ujemna), potem przelicza plan sezonu (`applyPlan`: `plan.cap`, frekwencja, bilety). Dzięki temu pojemność zgadza się w finansach, dniu meczowym, licencji i ekranie infrastruktury, także w kolejnych sezonach (nowy plan dostaje te same `seats`). Późniejsza rozbudowa trybun w grze dodaje się do tej wartości. Bez stanu infrastruktury edytor zmienia tylko `plan.cap` i ogranicza `plan.att`.
- **Saldo i budżety**: `game.finance.clubs[id].balance`, `transferBudget`, `wageBudget` wprost (bez wpisu w księdze). Klub bez finansów w grze (np. z III ligi) ma tylko nazwy i stadion.
- **Zawodnik**: `first`, `last` i `name`; `nat` i `eu`; `pos` (wariant profilu znika, gdy nie pasuje do nowej pozycji); `birthDate` i `age` (wiek w dniu gry, `ageAt`); `attr`; `hidden.POT`. Po zapisie OVR liczy się funkcją gry `ovrAt(p.attr, p.pos, offsetsFor(p))` (ta sama co w rozwoju zawodników), a wartość rynkowa `marketValue` (zawodnicy polskich klubów). Zmiana zawodnika z klubu gracza odświeża skład i trening.

- **Kontrakt zawodnika** (Dec 6, 2026, tylko zawodnik z klubem): koniec kontraktu (lista dat 30 czerwca, pole obowiązkowe; brak albo data z przeszłości: najbliższy 30 czerwca co najmniej rok po dniu gry, `defaultUntil`), status w drużynie (rola z obietnicy kontraktu: kluczowy, podstawowy, rotacja, perspektywiczny, rezerwowy albo pusty = bez obietnicy), pensja tygodniowa (do `WAGE_MAX`), premia za podpis, premia za gola, premia za występ, klauzula odstępnego (0 = bez klauzuli, opcjonalnie tylko dla klubów z zagranicy), prowizja agenta, roczna podwyżka 0-20 %, obniżka pensji po spadku 0-50 %. Walidacja `checkContract`, zapis `applyContract` w `src/career/editor.js`; `p.wage` = pensja z kontraktu. Kontrakt może trwać najwyżej 6 lat od dnia gry.
- **Wolny zawodnik do kadry**: wiersz wolnego zawodnika otwiera jego kartę z wyborem klubu i formularzem kontraktu (pensja startowa = oczekiwania zawodnika `askWage`), przycisk „Dodaj do kadry”. Nowy zawodnik („Nowy zawodnik”) może od razu dostać klub i kontrakt; bez klubu jest wolny i nie ma kontraktu.

Liczby (finanse, pojemność, atrybuty) są częścią zapisu gry, więc ustawia się je raz: przy edycji albo imporcie.

**Przywróć oryginał** (klub): wracają nazwa, skrót i stadion z danych gry, klub znika z datapacku; finanse i pojemność zostają takie, jak teraz. **Usuń z datapacku** (zawodnik): wpis znika, dane zawodnika w grze zostają. **Wyczyść datapack**: to samo dla wszystkich wpisów.

## Klub IV ligi (Nov 26, 2026)

Edytor zmienia dane klubów IV ligi (poziom 5, `src/data/clubs_l4.js`) i klubów poziomu 6, które awansowały do IV ligi w karierze (`game.leagueState.extra`, docs/iv-liga.md), ale tylko te pola (od Dec 16, 2026 nazwa, skrót i herb jak w ligach 1-3, plus barwy, stadion i pojemność):
- Barwy klubów lig 1-4 (Nov 26, 2026): te same pola barw (1-2 wymagane, 3-4 opcjonalne) w formularzu klubu (`colorFieldsHtml`, `readClubForm`), zapis przez `editClub` w `game.editor.clubs[id].colors` i w datapacku jak przy IV lidze; Przywróć oryginał przywraca barwy z danych.
- `colors`: 2 wymagane kolory (`#RRGGBB`), które czytają tarcze (`src/ui/crest.js`) i koszulki, oraz do 2 opcjonalnych (barwa 3 i 4: miejsce na później, gra ich jeszcze nie używa; 3. barwa z listy właściciela w danych III i IV ligi);
- `stadium`: nazwa stadionu (do 60 znaków, puste pole = bez nazwy), pokazywana w karcie klubu IV ligi;
- `cap`: pojemność (100 do 100 000), czytana przez dane finansowe klubu po awansie do III ligi (`clubFinanceData`) i w karcie klubu. Pole klubu z kadrą `capacity` to osobna sprawa (infrastruktura).

- `name`, `short` (nazwa i skrót, jak w ligach 1-3, te same limity) i `crest` (własny herb z pliku, data:image, do 120 000 znaków): w datapacku v9 (dopisek z 1.28 Beta, bez podbicia wersji). Wartość równa oryginałowi usuwa wpis; herb pusty usuwa własny herb.

Zapis: `game.editor.clubs[id] = { name?, short?, crest?, colors?, stadium?, cap? }` (tylko pola różne od danych gry; wartość równa oryginałowi usuwa wpis). `applyPack` (przy każdym wczytaniu gry) przywraca oryginały (`ORIGINAL` pamięta też barwy i pojemność; klub z poziomu 6 liczy oryginał z `leagueState.extra`, bo obiekt jest tworzony od nowa przy każdym wczytaniu) i nakłada zmiany z `game.editor`. Klub z IV ligi, który awansuje do III ligi, zachowuje barwy, stadion i pojemność z datapacku.
Bramka (Dec 16, 2026): kluby IV ligi edytujesz tylko w karierze w IV lidze (`game.season.l4`). Bez niej zakładka „IV liga” nie pojawia się, lista jest pusta, formularz i zapis (`ed-save-l4`, `ed-reset-l4`, `ed-crest-clear`, wybór herbu) są zablokowane (`clubEditable` w `src/career/editor.js`). Import datapacku nakłada zmiany IV ligi także w innej karierze, bo to dane gry.

Przywróć oryginał (`resetClub`) usuwa wpis i przywraca barwy, stadion i pojemność z danych gry. Kod: `editL4Club` i `checkColors` w `src/career/editor.js`, formularz `l4Form` i lista `editorL4Clubs` w `src/ui/editorView.js`. Testy: `tests/editorL4.test.mjs`.
Import: klub poziomu 6 spoza zapisu (np. z innej kariery) jest pomijany jako nieznany.

## Własny klub w Edytorze (Nov 29, 2026)

Klub utworzony w Nowej karierze (`game.customClub`, docs/iv-liga.md, F5-F7) ma w Edytorze pełny formularz, ale edytor tylko przesuwa punkty
atrybutów: licznik `attrPool` (osobno zawodnicy oraz sztab, prezes i trener, start 0) rośnie, gdy zabierasz punkty, i maleje, gdy je dodajesz;
zapis, który zeszłby poniżej 0, jest odrzucany z komunikatem. Sprzedaż i rozwój w grze nie dodają punktów. Potencjał, kontuzje, saldo i budżety,
dodawanie i zwalnianie zawodników z edytora są zablokowane, pojemność ma zakres kreatora (300-5000). Imiona, wiek, narodowości, pozycje, nazwa,
skrót, barwy, stadion i herb bez limitu. Import datapacku w tej grze pomija zmiany ponad licznik. Inne kluby bez zmian. Kod: `src/career/ownPool.js`.

## Format datapacku

Stan w grze:

```json
{ "v": 1, "seed": 123456, "clubs": { "legia": { "name": "Legia Testowa", "stadium": "Stadion Wojska Polskiego", "capacity": 31000 } },
  "players": { "legia-3": { "first": "Jan", "last": "Kowalski", "attrs": { "POD": 18 }, "pot": 17.5 } } }
```

Plik (`Eksportuj datapack`, nazwa tylko ASCII, np. `LigaPL27-datapack-2026-10-20.json` z datą w grze):

```json
{
  "type": "ligapl27-datapack",
  "v": 1,
  "seed": 123456,
  "created": "2026-11-14T10:00:00.000Z",
  "clubs": { "[id klubu]": { "name": "", "short": "", "stadium": "", "capacity": 0, "balance": 0, "transferBudget": 0, "wageBudget": 0 } },
  "players": { "[id zawodnika]": { "first": "", "last": "", "nat": "POL", "pos": "NAP", "birthDate": "2000-03-15", "attrs": { "WYK": 15 }, "pot": 16.5 } }
}
```

Zapisywane są tylko zmienione pola. Klucze atrybutów jak w `src/data/attributes.js` (`POD`, `DRY`, `WYK`, ...).

Datapack z prawdziwymi danymi zbieranymi przez agentów AI: `docs/datapack/agenci.md` (zasady i prompty),
złoty wzorzec `docs/datapack/wzor.json`, kontrola pliku `node tools/check-datapack.mjs plik.json`.

### Pełny datapack

Przycisk „Eksportuj datapack” (jedyny eksport w edytorze od Nov 19, 2026) zapisuje plik `LigaPL27-datapack-pelny-<data>.json` z bieżącymi
danymi wszystkich klubów z kadrą (wszystkie pola klubu) i wszystkich zawodników świata gry (kluby polskie, zagranica,
wolni zawodnicy), razem z edytowanymi. Format jak wyżej, z `"full": true`; zawodnik ma dodatkowo `club` (nazwa klubu)
i `ovr`, tylko do czytania (import je pomija). Pole, które nie przeszłoby walidacji importu, jest pomijane, więc plik
zawsze da się wczytać. Plik jest bez wcięć: ok. 1,6 MB dla 126 klubów i ok. 4200 zawodników.

Wczytanie pełnego pliku działa jak zwykłego: do datapacku gry trafiają tylko pola, które różnią się od stanu gry
(wczytanie do tej samej gry niczego nie zmienia). Limit rozmiaru pliku przy imporcie: 40 MB.

## Wczytanie datapacku

- Plik musi mieć `type: "ligapl27-datapack"` i wersję `v` od `PACK_V_MIN` do `PACK_V` (src/career/editor.js), inaczej jest odrzucony z komunikatem (np. zapis gry: „To nie jest datapack LigaPL 27”, plik z nowszej gry: „Zaktualizuj grę”).

### Wersje pliku (Nov 18, 2026)

Eksport zawsze zapisuje najnowszą wersję i numer wersji gry (pole `game`, np. „v1.19 Beta”). Import przyjmuje każdą wersję od 1: starszy plik przechodzi przez migracje `MIGRATE[v]` (z wersji v na v + 1) i wczytuje się bez błędu. Nowa wersja pliku = nowa pozycja w `MIGRATE` i wpis w tabeli.

| v | Gra | Zmiany |
|---|---|---|
| 1 | v1.18 Beta | kluby (nazwa, skrót, stadion, pojemność, finanse), zawodnicy (dane, atrybuty, potencjał) |
| 2 | v1.19 Beta | herb klubu (`crest`, obrazek data URL), trener (`coach`), sztab (`staff`), właściciel (`owner`), pozycje dodatkowe zawodnika (`alt`, dopasowanie 0-90 % wpisane przez gracza), kontuzja zawodnika (`injury`: { name, days } albo null = zdrowy), przeniesienie zawodnika (`team`: klub albo null = wolny, limit kadry 21-32, tylko ten sam świat gry), nowi zawodnicy z edytora (sekcja `newPlayers`, w pierwszym wydaniu v1.19 pole `created`, też wczytywane: pełne dane i klub, każdy świat gry), sędziowie (`refs`: imię i nazwisko, wiek, 7 atrybutów, doświadczenie, surowość, każdy świat gry); tylko nowe pola, migracja z wersji 1 bez zmian |
| 3 | v1.19 Beta | atrybuty osób sztabu (`staff`: `a` z 3 atrybutami roli 1-20, docs/sztab-atrybuty.md); plik v1-v2 z samą jakością `q` przesuwa cały profil osoby; tylko nowe pola, migracja z wersji 2 bez zmian |
| 4 | v1.19 Beta | najwięksi rywale klubu (`rivals`: { id klubu: 0-3 }, 1 lokalna rywalizacja, 2 duża, 3 wielkie derby, 0 bez rywalizacji, także zamiast derby z regionu; para działa w obie strony, w grze `game.editor.rivals`); tylko nowe pole, migracja z wersji 3 bez zmian |
| 5 | v1.20 Beta | skaut z 5 atrybutami (`DOS`, `OCE`, `RYN`, `SIE`, `CHA` zamiast `POT`, `OCU`, `RYN`) i regionami (`reg`: { region: 1-20 }, najwyżej 3, docs/skauting.md); `MIGRATE[4]` przelicza stare atrybuty skauta (jakość bez zmian), datapack zapisany w grze tak samo |
| 6 | v1.23 Beta | dyrektor sportowy w sekcji `staff` (rola `dyrektor`, najwyżej 1 osoba, atrybuty `NEG`, `RYN`, `SIE`, `KAD` 1-20, docs/dyrektor-sportowy.md); klub z wakatem dostaje nową osobę z pliku; plik v5 wczytuje się bez zmian, plik v6 w starszej grze: komunikat o nowszej wersji |
| 7 | v1.23 Beta | sztab poza fizjoterapeutą i dyrektorem na skali 1-12 (`q` i atrybuty, docs/sztab-atrybuty.md, rozdział „Skala 1-12”); pliki v1-v6: wartości tych ról przeliczone ze skali 1-20 (x 11/16, 17 -> 12) i przycięte do 12 przy wczytaniu; plik v7 w starszej grze: komunikat o nowszej wersji |
| 8 | Nov 26, 2026 | barwy (`colors`: 2-4 kolory #RRGGBB, 3. i 4. opcjonalne) i pojemność (`cap`, 100-100 000, `null` = z danych) klubów IV ligi i poziomu 6 obok nazwy stadionu (rozdział „Klub IV ligi”); tylko nowe pola, migracja z wersji 7 bez zmian; plik v8 w starszej grze: komunikat o nowszej wersji |
| 9 | Dec 6, 2026 | kontrakt zawodnika z klubem (`contract`: `until` RRRR-06-30, `role` albo "", `wage`, `signOn`, `bonusGoal`, `bonusApp`, `clause`, `clauseForeignOnly`, `agentFee`, `raise` i `relegationCut` w %); brak daty w pliku: kontrakt bez zmiany daty albo, przy dołączeniu wolnego zawodnika, data domyślna rok do przodu; `contract` przy `team` ustala warunki dołączenia; tylko nowe pole, migracja z wersji 8 bez zmian; plik v9 w starszej grze: komunikat o nowszej wersji |
| 9 (dopisek) | Dec 16, 2026 | nazwa (`name`), skrót (`short`) i herb (`crest`) klubów IV ligi i poziomu 6 obok barw, stadionu i pojemności; bez podbicia wersji pliku (nowe wartości w v9), starsza gra (v1.27) wczytuje taki plik bez błędu i ignoruje te pola dla klubów IV ligi |
- Wersja 8 (barwy i pojemność klubów IV ligi) nie wymaga migracji (`MIGRATE[7]`): plik v1-v7 wczytuje się jak dotąd, bez zmian w IV lidze.
- Nieznane klucze są pomijane. Zła wartość znanego pola (typ albo zakres jak w tabeli walidacji; liczby muszą być liczbami JSON) odrzuca cały plik z nazwą klubu lub zawodnika i pola.
- Kluby: stosowane zawsze (identyfikatory klubów są wspólne dla wszystkich gier), nieznane identyfikatory pomijane.
- Akademia: zawodnik od 19 lat na miejscu juniora (`<klub>-a1` ... `-a7`) po wczytaniu przechodzi do pierwszej drużyny (kontrakt rynkowy: 3 lata, 30+ 2 lata, 33+ rok), a przy pełnej kadrze (32) do wolnych (`fixAcademyAges` w `src/career/editor.js`). Kontrola `tools/check-datapack.mjs` ostrzega o takich wpisach.
- Zawodnicy: tylko gdy `seed` pliku = ziarno gry, bo zawodnicy są losowani z ziarna świata. W innym świecie: „Zawodnicy pominięci: inny świat gry”. Zawodników, których już nie ma w grze, edytor pomija; datę urodzenia poza zakresem wieku też.
- Zmiany łączą się z datapackiem gry, gra zapisuje się od razu, a edytor pokazuje podsumowanie (ile klubów i zawodników zastosowano i pominięto).

## Nowa kariera z datapackiem (Nov 18, 2026)

W Nowej karierze, w kroku wyboru klubu, jest opcjonalne pole „Wczytaj datapack”. Bez pliku kadry są losowane jak dotąd.
Z plikiem (najlepiej pełny eksport z Edytora):
- plik jest sprawdzany od razu (`parsePack`), widać nazwę pliku i liczbę klubów i zawodników; nazwy klubów z pliku widać już na liście klubów (`applyPack` na obiektach klubów), „Usuń datapack” przywraca oryginały;
- po podpisaniu kontraktu `newGame` (src/app.js) losuje świat z ziarna pliku (`pack.seed`), więc identyfikatory i przynależność zawodników do klubów są takie jak w grze, z której wyeksportowano plik; potem `importPack` nakłada kluby (nazwy, stadion, pojemność, finanse) i zawodników (dane, atrybuty, potencjał), skład klubu gracza liczy się od nowa, a w poczcie jest wiadomość z podsumowaniem;
- plik bez ziarna: zastosowane tylko kluby.
- Ograniczenie: datapack nie przenosi zawodników między klubami ani nie dodaje nowych (kadry jak w świecie z ziarna pliku). Plik z gry w późniejszym sezonie zawiera zawodników, których w nowym świecie jeszcze nie ma (np. nowi juniorzy): są pomijani.

## Uproszczenia

- Ekran startowy pokazuje oryginalną nazwę klubu przy slocie zapisu (nazwy z datapacku nakłada dopiero wczytanie gry).
- Szacunek pojemności bez gry (`stadiumCapacity`, np. w ocenie sponsorów i karcie klubu przy wyborze kariery) zostaje z danych klubu.
- Zawodnik nie ma przycisku przywrócenia oryginalnych danych (gra ich nie przechowuje); wpis można tylko usunąć z datapacku.
