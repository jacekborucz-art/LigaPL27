# Stadion: połączenie poziomu i pojemności z widokiem 3D

Stan: Dec 26, 2026. Model gry: `docs/infrastruktura.md`. Wygląd panelu: `docs/stadion-wyglad.md`. Bandy i sponsorzy: architekt sponsoringu (`src/career/sponsorTalks.js`).

Gotowe w kodzie:

- `src/career/stadiumSpec.js`: wygląd, progi, ceny, wycena.
- `src/career/infrastructure.js`: budowa elementu przez wniosek (`kind: 'look'`) i zakup od razu (`buyLook`).
- `src/ui/infraView.js`: opis wniosku i budowy elementu w karcie Stadion i na listach.
- `src/ui/stadiumPanel.js`: panel „Wygląd stadionu”, pas trybun w budowie, przyciski podglądu.
- `src/ui/stadiumLink.js`: adres podglądu, czytany w `tools/stadion/index.html`.

Jeszcze nie ma: rusztowania w widoku 3D i dokładnych układów band (rozdz. 7, dla grafika).

Wszystkie progi, udziały i mnożniki w tym dokumencie to [SZAC]. Liczby miejsc w modelu 3D są zmierzone w przeglądarce. Koszty kroków i maksymalne pojemności pochodzą z `LEVELS.stadium` w `infrastructure.js`.

## 1. Inwentarz

| Element w `tools/stadion` | Co już określa gra | Czego brakuje |
|---|---|---|
| Trybuny (4 strony, poziomy 0-5) | pojemność: dane klubu + `seats` | przeliczenie miejsc na układ (jest w `stadiumSpec`) |
| Narożniki, forma narożnika | nic | wynik pojemności, forma do kupienia |
| Zasięg i konstrukcja dachu | nazwa poziomu (6: „Arena z lożami”) | standard poziomu i zakupy |
| Jupitery | nazwy: poziom 3 „z oświetleniem”, 4 „oświetlenie TV” | podgląd nie ma wariantu „bez oświetlenia” |
| Loże VIP | nazwa poziomu 6 | podgląd wymaga trybuny głównej od 18 rzędów (poziom 3) |
| Tablica wyników | nic | standard od poziomu 4 |
| Bieżnia | nic | zakup; zostają tylko dwie trybuny |
| Tył trybun, murawa, krzesełka | barwy klubu (`colors`) | standard i zakupy |
| Bandy | miejsca reklam według poziomu (sponsoring) | podgląd nie ma układu „tylko naprzeciwko” ani drugiego rzędu dookoła |
| Zestawy (presety) | nic | w grze niepotrzebne: układ wynika z danych |
| Rusztowanie | `proj.stadium` | podgląd go nie rysuje |

Dwie różnice skali:

- Model 3D mieści najwyżej 25 212 miejsc, a gra dochodzi do 100 000. Siedem pierwszych drużyn ma dziś więcej (Legia, Lech, Górnik, Wisła Kraków, Śląsk, Lechia, Ruch), więc ich stadiony mają w widoku tę samą, największą bryłę. `spec.capped` to oznacza, panel powinien wtedy napisać: „Widok w uproszczonej skali”. Właściciel wybrał ten wariant (Dec 26, 2026); wyższych trybun w narzędziu nie robimy.
- Najmniejszy układ ma 1 624 miejsca. 28 małych klubów (głównie III liga i rezerwy) ma mniej i dostaje ten układ.

## 2. `stadiumSpec(game, clubId, { phase })`

Funkcja tylko czyta: nie tworzy wpisów w `game.infra` i nie księguje. `phase: 'after'` daje wygląd po zakończeniu budowy w toku.

- Poziom daje standard (dach, światło, tablica, loże, tył trybun).
- Pojemność daje układ trybun z drabiny 21 kroków. Kolejny krok tylko dodaje miejsca, więc rozbudowa nigdy nie zmniejsza trybuny.
- Kilka wariantów w standardzie poziomu: styl klubu ze skrótu identyfikatora, zawsze ten sam.
- Klub nieznany albo bez danych: najprostszy obiekt poziomu 1, `known: false`.

| Miejsca w modelu | Główna, naprzeciwko, bramka A, bramka B | Narożniki |
|---|---|---|
| 1 624 | 1, 0, 0, 0 | otwarte |
| 4 060 | 2, 1, 0, 0 | otwarte |
| 6 236 | 2, 1, 1, 1 | otwarte |
| 8 063 | 3, 2, 1, 1 | otwarte |
| 10 166 | 3, 3, 2, 2 | otwarte |
| 14 238 | 4, 4, 4, 4 | otwarte |
| 16 842 | 4, 4, 4, 4 | zabudowane |
| 20 496 | 5, 5, 4, 4 | zabudowane |
| 25 212 | 5, 5, 5, 5 | zabudowane |

Średnia różnica między pojemnością w grze a modelem to 9 %, największa 22 % (90 klubów mieszczących się w skali). Od poziomu 6 trybuna główna ma co najmniej poziom 3, inaczej loże się nie mieszczą; loże zabierają 370 miejsc. Przy awansie małego stadionu do poziomu 6 układ może się więc przebudować.

## 3. Progi

### Profesjonalny stadion: poziom 6

| | Poziom 5 | Poziom 6 |
|---|---|---|
| Nazwa w grze | Nowoczesny stadion miejski | Arena z lożami (UEFA kat. 4) |
| Koszt kroku | 35 mln zł | 80 mln zł |
| Maks. miejsc | 20 000 | 35 000 |
| Mnożnik przychodu z widza | 0,90 | 1,00 |
| Utrudnienia w budowie | -10 % miejsc | -20 % miejsc |
| Udział miasta | 100 % | 85 % |
| Kluby Ekstraklasy na starcie od tego poziomu | 15 z 18 | 9 z 18 |

Poziom 5 nie wystarcza. Loże są w grze dopiero w nazwie poziomu 6, a przy progu 5 status profesjonalny miałoby od pierwszego dnia 15 z 18 klubów Ekstraklasy, więc nie byłby celem. Miasto płaci też całość kroku do 5, czyli klub miejski dostałby próg za darmo.

### Standard w cenie kroku

| Poziom | Dach | Tył trybun | Światło | Tablica | Loże |
|---|---|---|---|---|---|
| 1-2 | brak | otwarty | brak | brak | nie |
| 3 | nad główną, blacha na słupach | otwarty | maszty | brak | nie |
| 4 | nad główną, płyta | otwarty | maszty | narożnik | nie |
| 5 | nad średnimi i wyższymi | otwarty, beton albo cegła | maszty lub kratowe | za bramką | nie |
| 6 | nad średnimi i wyższymi, kratownice | beton, cegła albo blacha | na dachu | za bramką | tak |
| 7-8 | pełny pierścień | blacha, szkło albo kratownica | na dachu | nad środkiem | tak |
| 9-10 | pierścień z przeszkleniem | szkło albo kratownica | na dachu | nad środkiem | tak |

Oświetlenie od poziomu 3 zostaje, bo tak nazywa się ten poziom, a poziom 4 (oświetlenie TV) jest wymogiem licencji Ekstraklasy. Próg 6 dotyczy lóż, kratownic, membran, pełnego pierścienia, szkła, lamp na dachu i tablicy nad środkiem.

Bieżnia: do kupienia od poziomu 3, tylko do 12 180 miejsc (dwie trybuny). Większa rozbudowa ją usuwa.

## 4. Ceny

```text
cena = koszt kroku do obecnego poziomu x udział elementu x mnożnik wariantu     (poziom 1 liczy się jak 2)
krzesełka = pojemność x 10 000 zł x M(L) x 1 %                                  (100 zł za miejsce na poziomie 6)
```

| Element | Udział | Mnożniki wariantów |
|---|---|---|
| Zasięg dachu | 10 % | brak 0,2; główna 0,4; średnie i wyższe 1; pierścień 1,5; przeszklony 1,8 |
| Konstrukcja dachu | 12 % | blacha 0,6; jednospadowy 0,9; płyta 1; poliwęglan 1,1; fałdy 1,2; membrana 1,6; z otworem 1,8 |
| Tył trybun | 8 % | otwarty 0,3; beton 0,8; cegła 1; blacha 1,1; kratownica 1,2; szkło 1,6 |
| Narożniki | 5 % | łuk 1; bryła 1,2; pawilon 1,5 |
| Bieżnia | 4 % | budowa 1; usunięcie 0,5 |
| Oświetlenie | 3 % | brak 0,2; maszty 1; lampy na dachu 1,1; kratowe 1,2 |
| Tablica | 2 % | brak 0,2; przy trybunie lub w narożniku 1; nad środkiem 2 |
| Murawa | 2 % | naturalna 0,6; sztuczna 1; hybrydowa 1 |

Przykłady w mln zł:

| Zmiana | Poziom 4 | Poziom 5 | Poziom 6 | Poziom 7 | Poziom 8 |
|---|---|---|---|---|---|
| Płyta na kratownicach | 1,44 | 4,2 | 9,6 | 18 | 48 |
| Membrana z poduszek | - | - | 15,36 | 28,8 | 76,8 |
| Pełny pierścień dachu | - | - | 12 | 22,5 | 60 |
| Cegła na tyle trybun | 0,96 | 2,8 | 6,4 | 12 | 32 |
| Maszty kratowe | 0,43 | 1,26 | 2,88 | 5,4 | 14,4 |
| Tablica za bramką | 0,24 | 0,7 | 1,6 | 3 | 8 |
| Tablica nad środkiem | - | - | 3,2 | 6 | 16 |

Najdroższy komplet na poziomie 6 (przeszklenia jeszcze nie ma) przy 18 000 miejsc kosztuje ok. 55 mln zł, czyli 69 % kroku do poziomu 6.

Loże nie mają osobnej ceny: są w 80 mln zł kroku do poziomu 6. Wielkość trybun kosztuje jak dziś (10 000 zł x M za miejsce).

### Wpływ na budżet klubu

Ocena zarządu policzona istniejącym `boardScore` w dniu startu gry (ziarno 21, bez losu -5 do +5; zgoda od 0):

| Klub, zmiana | Cena | Część rocznych przychodów krajowych | Na start, potem miesięcznie | Zarząd |
|---|---|---|---|---|
| Widzew (6), membrana | 15,36 mln | 25 % | 3,07 mln, 1,75 mln przez 7 mies. | 32, zgoda |
| Legia (7), membrana | 28,8 mln | 19 % | 5,76 mln, 2,56 mln przez 9 mies. | 7,3, zgoda |
| Jagiellonia (6), pierścień | 12 mln | 21 % | 2,4 mln, 1,92 mln przez 5 mies. | -0,4, zależy od losu |
| Korona (5), jednospadowy | 3,78 mln | 10,5 % | 0,76 mln, 1,01 mln przez 3 mies. | 13,6, zgoda |
| Arka (4), dach nad wyższymi | 1,2 mln | 8 % | 0,24 mln, 0,48 mln przez 2 mies. | 15,5, zgoda |

Płatność zmniejsza też budżet transferowy (60 % kwoty, 85 % przy bogatym właścicielu): tablica za 3,2 mln zł w Widzewie zabiera z transferów 2,72 mln zł. To istniejąca reguła `book()` w `finance.js`.

### Kluby AI

Te same progi, ceny i standardy. Zmiana elementu nie daje przychodu ani punktów (standard jest już w mnożniku M poziomu, druga premia liczyłaby go podwójnie), dlatego AI jej nie kupuje i wydaje fundusz jak dotąd na bazę, akademię i stadion. Saldo i wyniki klubów AI się nie zmieniają. Ich stadiony różnią się stylem i rosną z poziomem.

## 5. Decyzje eksperta do pytań z `stadion-wyglad.md`

1. **Powrót do dawnego wariantu: pełna cena.** Zdjęty dach nie czeka w magazynie. Zniżka 25 % wymagałaby historii zakupów w zapisie i pozwalałaby tanio przełączać warianty. Przykład: cegła, szkło i znowu cegła na poziomie 6 to 10,24 + 6,4 mln zł.
2. **Płatność: wyposażenie, murawa i kolory od razu, konstrukcja w ratach.** Konstrukcja idzie jak każda budowa: zarząd, pozwolenie miasta (14-28 dni, 95 %), 20 % na start, reszta przez 2-12 miesięcy. Zajmuje tor stadionu, więc nie łączy się z rozbudową trybun. Miejsc w tym czasie nie ubywa. Zakup od razu jest bez wniosku, ale po zapłacie musi zostać miesiąc kosztów klubu (rezerwa z `boardScore`), więc nie wpędza w dług. O pieniądzach na konstrukcję decyduje zarząd (odmowa albo warunek salda), jak przy poziomie. Odmowa blokuje wnioski o stadion do 1 lipca: poziom, trybuny i wygląd tak samo; zakupy od razu nie są wnioskiem, więc zostają. Wniosek ani budowa elementu nie chroni przed karą licencyjną (`licenceUnderway`).
3. **Miasto i właściciel nie dokładają.** Dziś miasto płaci 100 % stadionu do poziomu 5, więc klub miejski miałby na tym poziomie wszystkie zmiany za darmo, wbrew decyzji „wszystko ma kosztować”. Miasto i właściciel nadal dokładają do poziomów, a w nich jest standard.
4. **Od poziomu 6: blokada słabych wariantów i wymiana w cenie awansu.** Nie można wybrać braku dachu, dachu tylko nad główną, blachy na słupach, otwartego tyłu, braku tablicy ani sztucznej trawy. Po awansie na 6 słabe elementy zastępuje standard z 80 mln zł kroku. Osobny rachunek byłby płaceniem dwa razy, a samo ostrzeżenie nie spełnia słowa „musi”. Pozostałe zakupy zostają po awansie. Błoto i murawa zimowa to stan boiska, nie towar.
5. **Rusztowanie: suma miejsc w panelu, trybuny wyliczone z drabiny, bez nowego pola.** Różnica układu przed budową i po niej mówi, które trybuny rosną (`build.sides`), więc rysunek z rusztowaniem jest możliwy bez zmiany zapisu. Mała rozbudowa, która nie zmienia układu, pokazuje trybunę następną w kolejce.

Wybór trybuny przez gracza odkładamy. Wymagałby pola `clubs[id].stands = { main, opp, end1, end2 }` (miejsca na stronę) i `proj.stadium.side`, limitu miejsc na trybunę, wyboru dla AI i podniesienia `game.infra.v` z 3 do 4. Migracja w `ensureInfra`: `stands` ze starego zapisu z drabiny, proporcjonalnie do pojemności, a projekt w toku bez `side` dostaje pierwszą trybunę z `build.sides`.

## 6. Dane i zapis

### Przekazanie do podglądu

Adres po znaku `#`, np. `tools/stadion/index.html#gra1:s=5444&k=c8102e...`. Ma ok. 200 znaków z kilkoma firmami, a najdłuższy, z ośmioma nazwami, mieści się w limicie 3000, nie trafia do sieci i działa offline, bo service worker nie widzi części po `#`. `postMessage` wymagałby czekania na wczytanie ramki i sprawdzania nadawcy. `readStadiumHash` przepuszcza tylko wartości z listy, a zły adres daje zwykły podgląd z panelem. Przełącznik „teraz” i „po budowie” ładuje ramkę z nowym adresem.

### Sponsorzy na bandach

`boardAds` w `stadiumSpec.js` układa najwyżej 8 reklam (decyzja właściciela, Dec 26, 2026: bez napisu „Firmy z regionu”):

1. Firmy z ważnych umów klubu, od największej (główny, rękaw i plecy, nazwa stadionu, dostawca strojów, partnerzy dodatkowi), potem firmy z pakietu partnerów.
2. Umowa zbiorcza `boards` nie ma nazw firm, więc każde jej sprzedane miejsce dostaje firmę z puli 39 firm gry, bez już pokazanych. Klub bez firm też korzysta z puli; różnych reklam jest co najmniej 4 [SZAC]. Kolejność zależy tylko od id klubu.
3. Gdy zabraknie puli, stoi „Liga27”.

Firmy z puli to tylko wygląd: nie mają umów i nie zmieniają pieniędzy. Adres przenosi same nazwy (`an=`), a podgląd sam szuka logo.

`src/ui/sponsorLogos.js` jest wspólnym wejściem dla gry, strojów i stadionu: `sponsorMark(nazwa)` daje `{ name, slug, url }`, `logoHtml(nazwa)` znak do widoku. Bez pliku w `assets/sponsors/` `url` jest `null` i na bandzie stoi nazwa. Nowa firma: wpis w `LOGO_NAMES` i plik `<slug>.webp`.

Na bandzie logo traci przezroczyste marginesy, dostaje jasne albo ciemne tło (to, na którym większa część znaku ma 3:1) i margines 0,25 m po bokach oraz 0,1 m u góry i u dołu [SZAC]. Nazwa zajmuje jeden albo dwa wiersze i ma co najmniej 4,5:1. Rysunek jest przycięty do modułu, a między reklamami z logo jest ciemna przerwa. Gdy plik nie wczyta się w widoku gry, w miejsce obrazu wchodzi nazwa (`logoFailed`).

### Nowe pola

Sam wygląd nie potrzebuje zmian zapisu. Zakup musi zostać zapamiętany:

- `clubs[id].look = { roofForm: 'cushion', ... }`: tylko kupione elementy, powstaje przy pierwszym zakupie.
- `clubs[id].proj.stadium`: `kind: 'look'`, `element`, `variant`; wniosek ma te same dwa pola w `opts`.

Migracja: stare zapisy nie mają pola, a jego brak oznacza standard poziomu. `SAVE_VERSION` w `src/core/store.js` (1) i `game.infra.v` (3) bez zmian. Ograniczenie: starsza wersja gry, wczytując zapis z budową `look`, potraktuje ją jak podniesienie poziomu. Dotyczy to tylko cofnięcia wersji gry.

## 7. Zmiany w istniejących plikach

### Zrobione

`src/career/infrastructure.js`:

| Miejsce | Działanie dla `look` |
|---|---|
| `quote` | tylko tor stadionu i tylko elementy z ceną w ratach; reszta odrzucona także w `submitRequest` i `startProject` |
| `complete` | zapis `I.look`, poziom bez zmian |
| `disruption` | miejsc nie ubywa |
| `IREQ.CITY_DAYS` | pozwolenie miasta 14-28 dni |
| `fixesLicence`, `licenceUnderway` | nie usuwa braku licencyjnego i nie chroni przed karą |
| `refusalBlock` | wspólna blokada po odmowie, używana też w `lookQuote` |
| `projectLabel`, `infraMonth` | nazwa elementu, np. „tablica wyników: za bramką A” |
| `buyLook` | zakup od razu, wpis `infra` |

`src/ui/infraView.js`: „Zakup: konstrukcja dachu: membrana z poduszek” i „Pojemność w czasie prac bez zmian” zamiast opisu budowy poziomu. `src/career/weeklyTodo.js`: wniosek o wygląd nie ukrywa zadania o licencji. `src/career/sponsors.js`: gwarancja frekwencji pomija zmianę wyglądu (architekt sponsoringu).

`src/ui/stadiumPanel.js` (nowy, wstawiany przez `infraView.js`): panel bierze powody blokady z `lookQuote().reasons` i brakującą kwotę z `missing`. Akcje `inf-el`, `inf-pick`, `inf-look-ask`, `inf-look-ok`, `inf-view`, `inf-goto`. Wybór kafla i potwierdzenie są tylko w stanie widoku. Napis „gotowe” przez 30 dni bierze datę z poczty klubu (`infra-gotowe:...`), więc zapis się nie zmienił.

`src/ui/stadiumPreview.js`: `openStadiumPreview({ hash, title })`; bez argumentu skrót Ctrl+Alt+T działa jak wcześniej. Powyżej 25 212 miejsc tytuł i panel podają uproszczoną skalę.

`tools/stadion/index.html`:

1. `import { readStadiumHash } from '../../src/ui/stadiumLink.js';`
2. Po `applyPreset`: `const GAME = readStadiumHash(location.hash);`, a gdy nie jest `null`: `Object.assign(state, GAME, { ads: { ...state.ads, ...GAME.ads } })` i klasa `from-game` na `body` (ukrywa panel i nagłówek).
3. `buildMasts`: przy `lightType === 'none'` wyjście zaraz po wyczyszczeniu lamp.
4. Telefon w pionie (`fitGame`): kamera wzdłuż boiska, odległość liczona z rozmiaru stadionu z masztami, żeby zmieścił się cały.

### Do zrobienia (grafik)

`tools/stadion/index.html`: rusztowanie z `state.works`, bandy „tylko naprzeciwko” i drugi rząd dookoła. Do tego czasu bandy na poziomach 1-4 i 9-10 są przybliżone.

## 8. Testy

Zrobione Dec 26, 2026:

- `tests/stadiumSpec.test.mjs`: 10 z 10 (wszystkie kluby, brak danych, pojemność 300-60 000, progi, ceny, odmowy, budowa, adres).
- Przeglądarka (Chromium), podgląd ze zmianami 1-3 podstawionymi w locie: 95 różnych układów wszystkich klubów, liczba krzesełek w modelu równa `spec.shown`, bez błędów w konsoli.
- `tests/stadiumLook.test.mjs` (po QA): przebieg budowy elementu z zapisem w trakcie (15,36 mln zł co do złotówki, plan sezonu bez zmian), `buyLook` (kwota, odmowy, brak pieniędzy), blokada złych torów, kara licencyjna, blokada po odmowie, teksty widoku, nazwy elementów.

- `tests/sponsorLogos.test.mjs`: spis logo zgodny z katalogiem i firmami, nazwy przez `esc`, bandy z umów, adres, kontrast i mieszczenie się nazw.
- Panel i pas trybun: te same testy w `stadiumLook.test.mjs` oraz przeglądarka 1600 px i 390 px (zakup, wniosek, brak pieniędzy, blokada poziomem, budowa, podgląd teraz i po budowie, Esc).

Niesprawdzone: 10 sezonów klubów AI przed i po zmianie, podgląd offline, prawdziwy telefon.
