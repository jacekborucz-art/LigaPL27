# Stadion: wygląd rozbudowy i kosztów (projekt, bez wdrożenia)

Stan: Dec 26, 2026. Dotyczy zakładki Klub, Infrastruktura (`src/ui/infraView.js`, reguły `.inf-` w `src/styles/klub.css`). Warianty elementów pochodzą z podglądu `tools/stadion/index.html`. Wszystkie ceny i progi to [SZAC]; ustala je architekt.

## 1. Tokeny (bez nowych kolorów)

| Zastosowanie | Token |
|---|---|
| Stare miejsca, otwarte | `--tf-good`, pełne wypełnienie |
| Stare miejsca, zamknięte na czas robót | `--line`, pełne wypełnienie |
| Nowe miejsca w rusztowaniu | ukośne paski `repeating-linear-gradient` z `--tf-warn`, ramka przerywana `--tf-warn` |
| Do kupienia | `--c` toru (`--tf-good`), jak `.inf-ask` |
| Brak pieniędzy | `--bad-text` |
| Zablokowane | `--text-muted`, ramka przerywana `--line`, znak kłódki (SVG) |
| Posiadane, zakończone | tło `--ok-bg`, tekst `--ok-ink` |

Tła i teksty: `--surface`, `--text`, `--radius-m`, `--space-*`, `--font-display` dla liczb. Przyciski: `.btn--primary` (zatwierdzenie), `.btn--quiet` (reszta), wysokość od `--tap`. Stan zawsze ma też podpis, sam kolor nie wystarcza.

## 2. Trybuny w budowie

Jeden poziomy pas w skali docelowej pojemności, w trzech częściach: otwarte, zamknięte na czas robót (dziś -25 %), nowe. Zastępuje obecny opis pojemności w `progress()` dla `p.kind === 'seats'`. Dane: `cap.now`, `cap.full - cap.now`, `p.seats`, `p.m / p.months`, data jak w `addMonths(p.start, p.months)`.

Panel stoi nad kartami torów, na całą szerokość lewej kolumny. W karcie Stadion zostaje krótka linia „Trybuny w budowie, 45 %” (bez powtarzania liczb).

PC, 1600 px:

```text
+-- Rozbudowa trybun -------------------------------------------------------- 45 % --+  +-- Wnioski ---+
|                                                                                   |  | ...          |
|  [########## otwarte ##########][== zamknięte ==][/// w rusztowaniu ///]          |  +-- Inwestycje-+
|   9 000 miejsc                   3 000 miejsc     +4 000 miejsc                   |  | ...          |
|                                                                                   |  +-- Licencja --+
|  Dziś wchodzi 9 000     Po budowie 16 000     Koniec ok. 1 mar 2028               |  | ...          |
|  Postęp 45 % (5 z 11 mies.)  [=========-----------]                               |  |              |
|  Zapłacono 18 mln zł z 40 mln zł                                                  |  |              |
+-----------------------------------------------------------------------------------+  +--------------+
[ karta Stadion ]            [ karta Baza treningowa ]            [ karta Akademia ]
```

Telefon, 390 px:

```text
+-- Rozbudowa trybun ----- 45 % --+
| [#####][==][////]               |
| # Otwarte           9 000       |
| = Zamknięte         3 000       |
| / W rusztowaniu    +4 000       |
| Po budowie         16 000       |
| Koniec ok. 1 mar 2028           |
| [=========-----------]          |
| 5 z 11 mies.                    |
| Zapłacono 18 z 40 mln zł        |
+---------------------------------+
```

Dostępność: pas ma `role="img"` i `aria-label` z tymi samymi liczbami; legenda jest zwykłym tekstem. Rusztowanie się nie animuje.

Po zakończeniu pas znika, a w karcie Stadion przez 30 dni widać „Trybuny gotowe 1 mar 2028: +4 000 miejsc”.

Model nie wie, na której trybunie powstają miejsca, więc pas pokazuje sumę. Rysunek z góry z rusztowaniem na konkretnej trybunie wymaga pojemności per trybuna w zapisie.

## 3. Wygląd stadionu: cena każdej zmiany

Osobny panel „Wygląd stadionu” pod kartami. Grupy jako rozwijane bloki (`details`): Konstrukcja (trybuny, narożniki, dach, loże VIP, bieżnia, tył trybuny), Wyposażenie (jupitery, tablica wyników, bandy), Boisko i kolory. W nagłówku panelu stale: „Saldo 4,6 mln zł”.

Wiersz elementu: nazwa i obecny wariant, przycisk „Zmień”. Po rozwinięciu lista wariantów jako kafle (przyciski radiowe), każdy z ceną i stanem. Wybór kafla niczego nie kupuje.

PC, 1600 px (kafle w 4 kolumnach, podsumowanie obok):

```text
+-- Wygląd stadionu ------------------------------------- Saldo 4,6 mln zł -------+
| v Konstrukcja                                                                   |
|   Dach na trybunach      teraz: bez dachu                          [Zmień]      |
|   +-----------+ +-----------+ +-----------+ +-----------+ +------------------+  |
|   | Bez dachu | | Nad głów. | | Pierścień | | Przeszkl. | | Dach: pierścień  |  |
|   | masz to   | | 0,6 mln   | | 1,2 mln * | | od poz. 6 | | Koszt  1,2 mln zł|  |
|   +-----------+ +-----------+ +-----------+ +-----------+ | Zostanie 3,4 mln |  |
|                                                           | [Kup dach]       |  |
|                                                           +------------------+  |
| > Wyposażenie                                                                   |
| > Boisko i kolory                                                               |
+---------------------------------------------------------------------------------+
```

Telefon, 390 px (kafle w 2 kolumnach, podsumowanie pod nimi):

```text
+-- Wygląd stadionu -------------+
| Saldo 4,6 mln zł               |
| v Konstrukcja                  |
|  Dach: bez dachu       [Zmień] |
|  [Bez dachu ] [Nad główną ]    |
|  [masz to   ] [0,6 mln zł ]    |
|  [Pierścień*] [Przeszklony]    |
|  [1,2 mln zł] [od poziomu 6]   |
|  Koszt          1,2 mln zł     |
|  Zostanie       3,4 mln zł     |
|  [ Kup dach                  ] |
|  [ Anuluj                    ] |
| > Wyposażenie                  |
| > Boisko i kolory              |
+--------------------------------+
```

„Kup dach” otwiera potwierdzenie w miejscu (wzorzec `.inf-ask`): „Pierścień dachu za 1,2 mln zł [SZAC]. Po zakupie zostanie 3,4 mln zł. Czas montażu: 4 mies.” Przyciski „Zatwierdź zakup” i „Anuluj”. Gdy element wymaga zgody zarządu, przycisk brzmi „Złóż wniosek do zarządu”.

Gdy płatność idzie w ratach albo dokłada miasto, podsumowanie dodaje wiersze „Płaci klub”, „Płaci miasto”, „Na start”. „Zostanie” to saldo minus cała część klubu.

## 4. Stany kafla

| Stan | Podpis na kaflu | Pod kaflami | Przycisk |
|---|---|---|---|
| Posiadane | „masz to” | - | brak |
| Do kupienia | cena | koszt i „Zostanie ...” | „Kup dach”, „Kup jupitery” itd. |
| Brak pieniędzy | cena w `--bad-text` | „Brakuje 700 tys. zł. Saldo 500 tys. zł, koszt 1,2 mln zł.” | nieaktywny |
| Zablokowane | „od poziomu 6” | „Dostępne od poziomu 6. Masz poziom 4: podnieś standard stadionu w karcie Stadion.” | „Pokaż kartę Stadion” |
| Wniosek w toku | „czeka na zgodę” | etapy jak w `.inf-req__steps` | „Wycofaj wniosek” |
| W toku | „w budowie 45 %” | pasek i data końca | brak |
| Zakończone | „gotowe 1 mar 2028” (30 dni, potem „masz to”) | - | brak |

Kilka braków naraz pokazujemy wszystkie, jako listę (np. poziom i pieniądze). Nieaktywny przycisk ma `aria-describedby` wskazujące powód.

## 5. Pustki i błędy

| Sytuacja | Tekst |
|---|---|
| Stadion należy do pierwszej drużyny (rezerwy) | „Rezerwy grają na obiektach pierwszej drużyny. Zmiany robi się tam.” |
| Trwa inna budowa na torze stadionu | „Trwa rozbudowa trybun do ok. 1 mar 2028. Zmiany konstrukcji po jej zakończeniu.” |
| Odmowa zarządu lub miasta | istniejący `refusalNote` |
| Saldo spadło między wyborem a zatwierdzeniem | „Nie kupiono. Brakuje 200 tys. zł.” (`.tf-msg`, `role="status"`) |
| Udany zakup | „Kupiono: pierścień dachu. Gotowe ok. 1 lip 2027.” |
| Brak danych o finansach | istniejący „Brak danych o obiektach klubu.” |

Nazwy i komunikaty w kodzie przez `esc()`, akcje z prefiksem `inf-` w `handleInfraAction`.

## 6. Do decyzji właściciela

1. Powrót do wariantu kupionego wcześniej: pełna cena (spójne z „wszystko kosztuje”), 25 % ceny za montaż, albo za darmo.
2. Płatność za wyposażenie i kolory: od razu w całości; konstrukcja jak dziś (20 % na start i raty). Alternatywa: wszystko w ratach.
3. Miasto i właściciel dokładają do elementów: tylko do konstrukcji, do wszystkiego, albo wcale.
4. „Od poziomu stadion musi być profesjonalny”: od tego poziomu blokujemy słabe warianty (błoto, bez dachu, otwarty tył), wymagamy ich wymiany, albo tylko ostrzegamy.
5. Rusztowanie: pas z sumą miejsc (bez zmian w modelu) albo rysunek z wyborem trybuny (nowe pole w zapisie).
