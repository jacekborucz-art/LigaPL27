# IV liga w grze (5. poziom rozgrywek), etap 1 i etap 2

Stan: Nov 26, 2026. Etap 1: wszystkie 16 grup wojewódzkich IV ligi grają cały sezon „w tle” (bez kadr, tylko wyniki,
tabele, baraże, awanse i spadki). Projekt architekta i decyzje właściciela D1-D12: rozdział „Decyzje” na końcu.
Etap 2 (Nov 28, 2026): nowa kariera może zacząć się w IV lidze, wtedy grupa wojewódzka gracza ma kadry (rozdział
„Etap 2” na końcu, decyzje E1-E4).
Liczby oznaczone [SZAC] to założenia do kalibracji.

Numeracja poziomów: Ekstraklasa 1, 1 Liga 2, 2 Liga 3, III liga 4, IV liga 5, poziom 6 (V liga albo klasa okręgowa).

## Kiedy działa

- Tylko w karierach rozpoczętych od tej wersji (D1). Nowa kariera dostaje `game.season.l4` w `createSeason`
  (opcja `l4Seed`, ziarno gry), kolejne sezony dziedziczą IV ligę w `rolloverSeason`.
- Stare zapisy: brak `season.l4`, bez migracji. Kluby IV ligi grają tylko w Pucharze Polski, beniaminkowie III ligi
  są wybierani jak dotąd (losowanie z wagi, `computeMoves` bez `l4`). Zakładka Rozgrywki, IV liga pokazuje wyjaśnienie.

## Grupy

16 grup wojewódzkich, 276 klubów (`src/data/clubs_l4.js`), dane województw w `src/data/voivodeships.js`:

| Rozmiar | Grupy | Kolejki | Start | Wiosna od | Najmniej spadków (D6) |
|---|---|---|---|---|---|
| 18 | 11 grup | 34 (2 środy w listopadzie) | Jul 31, 2026 | Feb 26, 2027 | 3 |
| 16 | lubelska, podlaska, warmińsko-mazurska, zachodniopomorska | 30 | Aug 7, 2026 | Mar 5, 2027 | 2 |
| 14 | opolska | 26 | Aug 21, 2026 | Mar 19, 2027 | 2 |

- Terminy (D2): jedna kolejka = jeden termin III ligi (`thirdLeagueDates`). Mniejsze grupy opuszczają najpierw środy,
  potem na przemian najwcześniejszy weekend jesieni i wiosny. Wspólny koniec: weekend Jun 5-6, 2027.
- Mecze w sobotę (55 %) albo niedzielę [SZAC], godzina 11:00-17:00 z haszu, środa 17:00, ostatnia kolejka
  w niedzielę o 15:00. Nieparzysta liczba drużyn: pauza (kolejek 2n).
- Grupa III ligi (makroregion) województwa: I łódzka, mazowiecka, podlaska, warmińsko-mazurska; II kujawsko-pomorska,
  pomorska, wielkopolska, zachodniopomorska; III dolnośląska, lubuska, opolska, śląska; IV lubelska, małopolska,
  podkarpacka, świętokrzyska.
- Województwo klubu: pole `voiv` (kluby IV ligi), w ligach 1-4 z regionu (`REGION_WOJ`, przeniesione z sędziów do
  `src/data/voivodeships.js`), `voivOfClub` w `src/season/leagues.js`. Spadkowicz z III ligi trafia do grupy swojego
  prawdziwego województwa (np. Wigry Suwałki do podlaskiej).

## Wyniki

- Model (`src/season/fourthLeague.js`, `L4`): siła = L klubu + forma sezonu N(0; 0,25), gole gospodarza
  Poisson(1,7 x e^(0,6 d)), gościa Poisson(1,3 x e^(-0,6 d)), d = różnica siły [SZAC].
- Ziarno na mecz (`iv-wynik:ziarno:rok:województwo:kolejka:mecz`): wynik nie zależy od dnia liczenia.
- System dnia `fourthLeague` (order 7) rozgrywa mecze z datą nie późniejszą niż dzień gry.
- Pomiar (20 sezonów, 90 160 meczów): 3,20 gola na mecz, gospodarze 47,4 %, remisy 20,4 %, mistrz grupy
  18-drużynowej 77,0 pkt, ostatni 18,7 pkt. Cały sezon IV ligi naraz ok. 22 ms; system dnia `fourthLeague` w `npm run perf`
  ok. 76 ms na sezon (ok. 0,5 % czasu sezonu 13,7 s), terminarz 16 grup w `createSeason` ok. 25 ms.
- Tabela z wyników tą samą funkcją `standings()` co ligi z kadrami (punkty, mecze bezpośrednie, bilans, bramki,
  zwycięstwa).

## Baraże (D5)

- Po ostatniej kolejce wszystkich grup: w każdym makroregionie 4 wicemistrzów województw (drugi uprawniony klub:
  rezerwy tylko, gdy pierwsza drużyna gra wyżej niż III liga).
- Półfinały (Jun 9, 2027): jeden mecz u pierwszej wylosowanej drużyny. Finał (Jun 13, 2027): u drużyny z lepszą
  średnią punktów na mecz. Remis: dogrywka (jedna trzecia lambdy) i karne (0,5 + 0,04 na punkt różnicy siły) [SZAC].
- Daty w `DOMESTIC.liga4` (`src/config/calendar2026.js`), przesuwane z kalendarzem kolejnych sezonów.

## Awanse i spadki (1 lipca, `computeMoves` z opcją `l4`)

III liga, każda grupa (zawsze 18 klubów, razem 72):
- spadek co najmniej z miejsc 15-18; wolne miejsca = 18 - zostający - spadkowicze z 2 Ligi do tej grupy,
- zawsze awansuje 4 mistrzów województw makroregionu (za mało miejsc: spadają też 14., potem 13. drużyna),
- 5. miejsce: zwycięzca baraży makroregionu; bez wolnego miejsca zostaje w IV lidze,
- 6. i dalsze miejsca: utrzymanie najlepszych spadkowiczów (15., potem 16.) „przy zielonym stoliku”,
- województwo bez uprawnionego mistrza (praktycznie nie występuje): finalista baraży.

IV liga, każde województwo (stały rozmiar grupy, D3, D6):
- spadek na poziom 6 co najmniej 3 (grupa 18) albo 2 (grupy 14 i 16) plus nadwyżka spadkowiczów z III ligi
  do województwa nad awansami z województwa,
- rezerwy, których pierwsza drużyna gra w IV lidze albo niżej: przeniesienie administracyjne na poziom 6 (liczy się
  jako spadek),
- awans z poziomu 6 do docelowego rozmiaru grupy: losowanie z wagi siły (waga^2,2) z puli województwa,
- pusta pula: utrzymanie najlepszych spadkowiczów; gdy i to nie wystarcza, grupa gra mniejsza (uwaga techniczna
  w wiadomości końca sezonu).

Pomiar (10 sezonów, losowe tabele lig 1-4): zawsze 16 mistrzów w górę, 0-1 zwycięzców baraży na sezon, 47-50 spadków
na poziom 6 i tyle samo awansów, rozmiary grup stałe, III liga 72, ligi 1-4 126 klubów.

## Poziom 6: pliki właściciela i loader (D3, D4)

- Pliki: `src/data/V liga PL/` (16 plików, jeden na województwo): `v_liga_<woj>.txt` dla małopolskiego,
  mazowieckiego, śląskiego i wielkopolskiego (poziom 6 = „V liga”), `klasa_okregowa_<woj>.txt` dla pozostałych 12
  („klasa okręgowa”). Format: nagłówek, grupy „GRUPA ...”, wiersze „nazwa | barwy | stadion | pojemność”.
  Wartości „bialo-czerwono-czarne”, „stadion miejski”, 1200 oznaczają brak danych i nie są zapisywane.
- Loader `src/data/level6.js`: `loadLevel6()` czyta pliki raz (przeglądarka: `fetch` z tego samego adresu, spacje
  w nazwie folderu kodowane przez `URL`; Node i testy: `fs`), wynik zostaje w pamięci. Gra startuje wczytywanie
  przy otwarciu, nowa kariera i pętla dni (przycisk Dalej) czekają na nie, więc koniec sezonu ma zawsze dane.
  Brak pliku albo błąd odczytu: pusta pula województwa (utrzymania).
- Pula awansu województwa: spadkowicze z IV ligi z wcześniejszych sezonów plus 6 klubów z pliku [SZAC] (kolejność
  losowana raz z ziarna gry, bez klubów już w grze i bez drużyn rezerw „II”, „III”). Waga klubu z pliku 1 albo 2
  (L 6,15 albo 6,4) [SZAC].
- Klub z pliku, który awansuje, trafia do zapisu: `game.leagueState.extra[id] = { name, voiv, w, col?, stadium?, cap? }`
  (ok. 60 bajtów); `applyLeagueState` dopisuje go do znanych klubów, więc dalej nie zależy od plików.
- Service worker: `npm run sw` dodaje pliki `.txt` z tego folderu (bez readme) do trybu offline (`tools/sw-list.cjs`).

## Zapis

- `game.season.l4` (ok. 25 KB na sezon): `{ v, year, dates, groups: [{ voiv, ids, fx, res }], po, done }`;
  `fx` pary (2 znaki base36 na mecz), `res` wyniki (2 znaki, „--” = nierozegrany). Tabela nie jest zapisywana.
- Archiwum sezonu (D10): `archive[].l4 = { champ: { województwo: id }, po: { grupa: id }, up, d6, u6 }`
  (mistrzowie, zwycięzcy baraży, awanse do III ligi, spadki i awanse poziomu 6), bez tabel.
- `leagueState.tiers` zapisuje także poziom 6 (odstępstwa od danych), `leagueState.extra` kluby z plików.

## UI

- Rozgrywki, IV liga (`src/ui/fourthLeagueView.js`): wybór grupy (select, domyślnie województwo klubu gracza, bez
  klubu mazowieckie [SZAC]), podzakładki Tabela (strefy: awans, baraże, spadek co najmniej k), Kolejki, Baraże.
  Po sezonie karta „Mistrzowie województw”.
- Kliknięcie klubu: prosta karta bez zawodników (D7): herb, miejscowość, województwo, miejsce i punkty, forma,
  renoma (gwiazdki z prestiżu), stadion tylko z potwierdzonych danych, historia z archiwum, ostatnie i najbliższe mecze.
- Historia: wiersz „Awans z IV ligi”.
- Poczta (D9): dwie wiadomości na sezon: po ostatniej kolejce (mistrzowie, pary baraży) i po finałach baraży;
  ważne, gdy klub gracza gra w III albo IV lidze.

## Barwy i stadiony klubów IV ligi (D11)

- Plik właściciela `tools/data/iv_liga_kluby_stadiony.txt` (tekst z docx „Kluby IV ligi polskiej 2026 2027”),
  czytany przez `tools/build-lower-leagues.mjs`, który generuje `src/data/clubs_l4.js`.
- Barwy: wszystkie 276 klubów (dopasowanie nazw bez skrótów KS, GKS, LKS itd.). Stadion i pojemność: 57 klubów
  (wpisy konkretne: nazwa obiektu i pojemność niezaokrąglona do setek).
- Nazwy potwierdzone przez właściciela (Nov 26, 2026, `RENAME4` i `ALIAS4` w generatorze, identyfikatory bez zmian):
  KP Piast Iłowa, Radomyślanka Radomyśl Wielki, Iskierka Śmierdnica, GKS Leśnik Manowo; Cement Raciborowice i Termalica II
  Nieciecza zostają (w pliku właściciela jako GKS Raciborowice i Bruk-Bet Termalica II Nieciecza).
- Skutek uboczny: 57 klubów z pojemnością ma finanse jak III liga przy awansie (`thirdLeagueData`, pole `cap`)
  i prawdziwą pojemność w meczach Pucharu Polski.

## Nie w etapie 1

- Puchar Polski bez zmian (D8): 7 zdobywców pucharów wojewódzkich jak dotąd.
- Grywalna grupa IV ligi z kadrami (D12): wdrożona w etapie 2 (rozdział niżej).

## Decyzje właściciela (Nov 26, 2026)

D1 tylko nowe kariery; D2 mniejsze grupy zaczynają później, wspólny koniec; D3 stałe rozmiary grup z pulą poziomu 6
z plików właściciela; D4 nazwa poziomu 6 według plików (V liga albo klasa okręgowa); D5 baraże jednomeczowe;
D6 najmniej 3 albo 2 spadki plus zależne od III ligi; D7 prosta karta klubu; D8 Puchar Polski bez zmian;
D9 dwie wiadomości na sezon; D10 archiwum: mistrzowie i ruchy; D11 barwy dla wszystkich, stadiony dla wpisów
konkretnych; D12 etap 2 później.

## Etap 2: grywalna grupa IV ligi (wdrożone Nov 28, 2026)

Stan: wdrożone na gałęzi agenta (worktree), przed kontrolą jakości i scaleniem z `main`. Wzorzec: grywalna III liga
(`docs/iii-liga.md`). Gracz przy starcie nowej kariery wybiera zakładkę IV liga, grupę wojewódzką i klub. Tylko kluby
tej grupy mają kadry, finanse, trenerów, sztab, infrastrukturę, kibiców i cele zarządu. Pozostałe 15 grup gra jak
w etapie 1 (model `L4`, same wyniki).

### Decyzje właściciela (Nov 28, 2026), E1-E4
- E1 Spadek klubu gracza z III ligi do IV ligi: gracz traci pracę (zwolnienie, rynek pracy trenera); nie generujemy kadr
  grupy. Ta sama zasada przy spadku z grywalnej grupy IV ligi na poziom 6.
- E2 Awans klubu gracza z IV ligi do III ligi: IV liga wraca do trybu tylko do odczytu jak w etapie 1; kluby grupy,
  które w niej zostają, tracą kadry (zawodnicy do wolnych albo usunięci; do ustalenia przy wdrożeniu, zapis ma maleć).
- E3 Puchar Polski: klub gracza z IV ligi zawsze gra w Pucharze Polski, w miejsce jednej losowej drużyny IV ligi
  (zdobywcy pucharu wojewódzkiego z modelu). Bez pucharów wojewódzkich.
- E4 Siła kadr: najlepsza drużyna IV ligi ma kadrę słabszą od średniej III ligi (jak III liga wobec 2 Ligi, test
  w `tests/thirdLeague.test.mjs` jako wzór).

### Decyzje właściciela (Nov 28, 2026, po kontroli jakości), E5-E9
- E5 Klub po awansie z grywalnej grupy do III ligi jest liczony jako słabszy, dopóki kadra się nie wymieni: obniżona L
  w `leagueState.lOff` (`liftOffset` w `src/season/leagues.js`, stosowana w `applyLeagueState`). Na start: L z danych
  + `L5.squadOff` (-0,6). Wygaszanie [SZAC]: co sezon o = min(0, max(-0,6 x (1 - n / 2), -0,6 + wzrost średniej 14
  najlepszych od awansu)), n = sezony od awansu. Przykład: awans 2027, kadra bez zmian: 2027/28 L - 0,6, 2028/29
  L - 0,3, od 2029/30 L z danych; kadra lepsza o 0,4 po roku: 2028/29 L - 0,2. Wpis znika przy o = 0, spadku do IV ligi
  albo bez kadry. Cele zarządu, ocena z tabeli, generowani zawodnicy i akademia liczą się od obniżonej L (pole `L`).
  Dotyczy też klubu AI z grupy, który awansuje (mistrz grupy, zwycięzca baraży), gdy grupa gra dalej.
- E6 Gole i remisy w grupie z kadrami (ok. 2,8 gola, 26 % remisów, jak III liga z kadrami) zostają bez zmian, mimo że
  model grup bez kadr daje ok. 3,2 gola i 20 % remisów. Znane zjawisko; silnik dla niższych lig: `docs/kolejka.md`.
- E7 Rozwiązanie kadr po awansie gracza (E2) i po spadku (E1): do wolnych zawodnicy poniżej 32 lat z OVR od 7,3
  (`DISSOLVE5`, było 30 lat i 7,5), reszta jest usuwana.
- E8 Hojny sponsor zamiast wyższych budżetów: rzadki lokalny sponsor klubu z kadrą w grywalnej grupie, ta sama zasada dla
  gracza i AI, losowanie z ziarna gry (`src/career/sponsor5.js`, stałe `SPONSOR5` w `src/config/fourthLeaguePlay.js`)
  [SZAC]: na start każdego sezonu (także pierwszego) szansa 4 % (ok. 1 na 25) na klub bez umowy, przychody komercyjne
  (sponsorzy i pozostała komercja) x3-5 (co 0,5) przez 2-4 sezony, co sezon 15 % szansy na wcześniejsze wycofanie,
  koniec umowy, gdy klub opuści grupę. Przykład: MKS Piaseczno, komercja ok. 0,42 mln zł, z umową x4 ok. 1,7 mln zł
  na sezon. Wiadomość w Poczcie dla klubu gracza (start i koniec umowy), w Finansach wiersz „Sponsorzy (hojny sponsor, x4)”.
  Średnio w grupie 18 klubów ok. 0,7 nowej umowy na sezon i ok. 1,5-2 aktywne umowy. Bez grywalnej grupy (także przy
  `IV2.on = false` w nowych karierach) nic się nie zmienia: brak pola `game.sponsor5`, plan finansów bez mnożnika.
- E9 Odznaka „Mistrz IV ligi” (`mp_4liga`, trofeum w gablocie obok „Mistrz III ligi”, także przy odtwarzaniu kariery
  z archiwum) i wakaty w grywalnej grupie na rynku pracy trenera (`vacancyList` i oferty agenta w `jobMarket.js` do
  `squadTierMax()`, więc tylko gdy grupa jest grywalna).

### Jak działa
- Stan gry: `game.leagueState.l4play` = województwo grywalnej grupy (np. `mazowiecka`). Ustawia je `newGame`
  (`src/app.js`), gdy wybrany klub jest z IV ligi. Stare zapisy i kariery w ligach 1-4 nie mają tego pola: gra bez zmian.
- `applyLeagueState` (`src/season/leagues.js`) ustawia `setPlayVoiv` (`src/data/clubs_pl.js`): kluby grupy (poziom 5)
  trafiają na listę `CLUBS_PL`, `squadTierMax()` = 5 (bez grupy 4), `inPlayGroup(id)` mówi, czy klub gra w grupie.
  Wszystkie warunki „liga z kadrami do 4” w systemach klubów (rynek, wypożyczenia, sztab, trenerzy AI, właściciele)
  używają teraz `squadTierMax()`.
- Siła kadr (E4): kluby grupy z IV ligi i poziomu 6 w danych startowych mają L = L z danych + `L5.squadOff` (-0,6),
  spadkowicze z III ligi bez zmiany. Baraże IV ligi i model grup liczą się z L z danych (`L5base`), jak w etapie 1.
- Rozgrywki `liga4` (`COMPETITIONS.liga4`, poziom 5, w `LEAGUE_COMPS`, klasa kartek `liga4`). Terminarz z modelu
  grupy (`buildFourthLeague`: te same pary, kolejki, dni i godziny), mecze trafiają do `game.fixtures`
  (`playGroupFixtures`), mecz gracza pełnym silnikiem, reszta w tle (`matchday`). Wynik meczu przepisuje
  `syncL4Result` do `season.l4` (grupa ma znacznik `play`), więc tabele, baraże makroregionu, wiadomości i archiwum
  działają jak w etapie 1. Model `L4` nie rozgrywa grywalnej grupy.
- Puchar Polski (E3): `createCup` dostaje `playerClub5`; klub gracza zastępuje zdobywcę pucharu swojego województwa,
  a gdy tego województwa nie wylosowano, losową drużynę IV ligi z rundy wstępnej (14 drużyn jak dotąd). Także w kolejnych
  sezonach, dopóki gracz prowadzi klub IV ligi.
- Koniec sezonu (`rolloverSeason`): grupa zostaje tylko, gdy klub gracza nadal gra w IV lidze w tym województwie.
  - Awans gracza do III ligi (E2): `l4play` znika, `dissolveDropped` rozwiązuje kadry klubów, które zostają w IV lidze
    albo spadają: do wolnych tylko zawodnicy poniżej 32 lat z OVR od 7,3 (`DISSOLVE5`, decyzja E7), reszta
    jest usuwana. Kluby, które awansowały do III ligi (gracz, czasem zwycięzca
    baraży), zachowują kadry i obniżoną L (E5).
  - Spadek gracza na poziom 6 (E1): zwolnienie (`droppedOut`, wiadomość „spada do klasy okręgowej / V ligi”), klub
    gracza zostaje z kadrą do zmiany pracy (`leagueState.keep`), reszta grupy jak przy E2.
  - Gracz zostaje: spadkowicz z III ligi do tej grupy zachowuje kadrę (pensje z klauzulą spadkową), beniaminek
    z poziomu 6 dostaje nową kadrę, spadkowicz na poziom 6 traci kadrę.
  - Trener bez klubu albo w innej lidze na koniec sezonu: grupa wraca do modelu bez kadr (jak E2).
  - Spadek gracza z III ligi do IV ligi: jak dotąd zwolnienie (E1), kadr grupy nie generujemy. Dotyczy też trenera, który
    w trakcie sezonu przeszedł z grupy do klubu III ligi z tego samego województwa i z nim spadł (warunek `userTier === 5`).
  - Klub gracza zostawiony do zmiany pracy po spadku na poziom 6 (`leagueState.keep`) jest rozwiązywany regułą `DISSOLVE5`
    także przy zmianie pracy (`switchClub`) i przy kolejnym końcu sezonu (klub z kadrą na poziomie 6).
- Rynek pracy trenera: wakaty i oferty agenta także w grywalnej grupie (E9).
- Hojny sponsor (E8) i obniżona L po awansie (E5): wyżej.
- Tabela w chwili meczu gracza: system dnia rozgrywa w tle o świcie wszystkie mecze dnia, także te o tej samej albo
  późniejszej godzinie niż mecz gracza. Do meczu gracza studio, odprawa, tabele w Rozgrywkach i na Pulpicie oraz kolejki
  pokazują je jako nierozegrane (`asOfKickoff` w `src/season/standings.js`, tylko widok, wszystkie ligi). Przed pierwszym
  meczem drużyny studio nie podaje miejsca (jak Pulpit). Przyczyna różnicy w kontroli jakości: studio 1 sierpnia liczyło
  wyniki meczów o 16:00 i 17:00, rozegranych w tle przed meczem gracza o 17:00, a zrzut Tabeli był z 1 lipca.

### Wyłącznik i cofnięcie
- `IV2.on` w `src/config/fourthLeaguePlay.js`: `false` = menu nowej kariery bez zakładki IV liga (nowe kariery jak
  w etapie 1). Kariera, która już ma `l4play`, gra dalej według E1 i E2 (awans albo spadek kończy grywalną grupę).
- `SPONSOR5.on` (`false` = bez hojnych sponsorów, istniejące umowy znikają na początku sezonu) i liczby E8 w `SPONSOR5`;
  E5: `L5.squadOff`, `L5.lOffSeasons`; E7: `DISSOLVE5` w `src/season/leagues.js`.
- Cofnięcie E5-E9 bez cofania etapu 2: E8 `SPONSOR5.on = false`; E5 `L5.lOffSeasons = 0` (wpisy `lOff` znikają przy
  najbliższym końcu sezonu, nowych nie ma); E7 `DISSOLVE5 = { maxAge: 30, minOvr: 7.5 }`; E9 usunąć `5` z `TITLE_BADGE` (`coachCareer.js`).
- Pełne cofnięcie: `IV2.on = false`, potem zapisy z `l4play` dograją sezon i stracą grupę po awansie albo spadku.
  Usunięcie kodu: wycofać commit etapu 2 (lista plików niżej); zapisy z `l4play` trzeba wtedy zakończyć wcześniej
  (pole bez obsługi oznacza utratę klubu gracza z listy).

### Liczby poziomu 5 [SZAC] (`L5` w `src/config/fourthLeaguePlay.js`)
| Obszar | Wartość (III liga dla porównania) |
|---|---|
| Siła kadr | L z danych - 0,6; średnia ligi 6,1 (7,5-7,7) |
| Pensje | x0,12 pensji Ekstraklasy (0,2), minimum 250 zł tygodniowo (500); wartość rynkowa x0,12 (0,2) |
| Narodowość | 97,5 % Polaków (96 %) |
| Finanse klubu (mln zł na sezon, waga w 1-5) | komercja 0,12 + 0,06 w, płace 0,24 + 0,07 w, dopłata miasta 0,12 + 0,05 w, frekwencja 120 + 70 w (najwyżej 80 % pojemności), przychód z widza 5 + w zł, pojemność z pliku właściciela albo 1000, płacowość 0,85 + 0,04 w; przykład MKS Piaseczno (w 5): przychody krajowe 0,5 mln, płace 0,5 mln, dopłata 0,37 mln |
| Mnożniki ligi (finance.js) | komercja 0,08, frekwencja 0,28, ceny 0,3, płace 0,04, koszty 25 %, bez praw TV i premii za miejsce |
| Rynek | wolni zawodnicy: 12 % wagi na poziomie IV ligi (L 6,1), zakupy AI 0,15 na tydzień (0,2), kluby III ligi kupują w IV lidze tylko z makroregionu, wypożyczenia i prekontrakty obejmują grupę |
| Sztab | 3-4 osoby (4-5), po 1 osobie w rolach, bez analityka i skauta, mnożnik pensji dyrektora 0,28 (0,38) |
| Trenerzy AI | jakość +0,4 (0,5), asystent +2,3 (2,0), próg zwolnienia -0,3 (-0,5), pensja od 2500 zł, reputacja startowa -6 (-3) |
| Kariera trenera | mistrz grupy +0,6 reputacji (III liga 1), odznaka „Mistrz IV ligi” (E9) |
| Hojny sponsor (E8) | 4 % na klub na sezon, komercja x3-5 przez 2-4 sezony, wycofanie 15 % na sezon |
| Po awansie (E5) | L z danych - 0,6, wygasa w 2 sezony albo szybciej ze wzrostem kadry |
| Właściciele | mnożnik zmiany 1 (1,25), wycofanie miasta 5 % (4 %), dopłata nowego właściciela 0,18-0,35 mln |
| Kibice | profil z renomy jak w III lidze, incydenty x0,3 (0,4), kary jak w 2 Lidze |
| Infrastruktura | stadion 1-2, baza i akademia 1-2, bez licencji PZPN |
| Rezerwy | drużyny rezerw w grywalnej grupie mają kadry i działają z pierwszą drużyną (delegowanie, powołania) |
| Inne | obozy x0,2, skauting: budżet 30 tys. zł, sędziowie z listy III ligi, media: duży transfer od 50 tys. zł |

### Zmiany w plikach
| Plik | Funkcja | Co |
|---|---|---|
| `src/config/fourthLeaguePlay.js` | `IV2`, `L5` | nowy: wyłącznik i liczby poziomu 5 |
| `src/config/competitions.js` | `COMPETITIONS.liga4` | rozgrywki grywalnej grupy (poziom 5, ławka 9, kartki jak w ligach) |
| `src/data/clubs_pl.js` | `setPlayVoiv`, `playVoiv`, `inPlayGroup`, `squadTierMax`, `leagueLabel` | stan grupy, etykieta „IV liga, grupa ...” |
| `src/data/finanse_klubow.js` | `fourthLeagueData`, `clubFinanceData`, `payLevel` | finanse klubów IV ligi |
| `src/data/names.js` | `FOREIGN_MIX[5]` | narodowości w IV lidze (wcześniej poziom 5 brał mieszankę Ekstraklasy) |
| `src/season/leagues.js` | `applyLeagueState`, `dissolveDropped`, `computeMoves` | grupa na liście klubów, siła L, rozwiązanie kadr (E2), `relegated[6]` |
| `src/season/leagueComps.js` | `L4_COMP`, `compOfClub`, `compClubIds`, `CLASS_KEYS`, `resTable` | rozgrywki `liga4`, tabela klubu z wyników sezonu |
| `src/season/fourthLeague.js` | `buildFourthLeague`, `playGroupFixtures`, `syncL4Result`, `playFourthLeagueUntil`, `fourthLeagueResults` | znacznik `play`, mecze z kadrami, wyniki do modelu, wiersze tabeli |
| `src/season/season.js` | `createSeason`, `rescheduleAround`, `applyResult`, `tableTermFor`, `aiPostMatchTalk` | terminarz grupy, E3, przełożenia (ostatnie kolejki grupy), poziom 5 |
| `src/season/cup.js` | `createCup` | E3 |
| `src/season/rollover.js` | `rolloverSeason`, `newContract`, `processAcademy`, `fillSquad` | E1, E2, utrzymanie grupy, kadry beniaminków, pensje poziomu 5 |
| `src/season/standings.js` | `zonesFor` | strefy grupy z województwa gry |
| `src/season/dailySystems.js` | `leagueStartOf` | start ligi i liczba kolejek grupy |
| `src/world/playerGen.js` | `FOREIGN_BONUS`, `LEAGUE_VALUE` | poziom 5 |
| `src/career/*` (20 plików) | mapy „liga -> wartość”, `squadTierMax()` | szczegóły w przeglądzie niżej |
| `src/training/camps.js`, `src/training/staff.js` | koszty obozów, jakość sztabu | poziom 5 |
| `src/ui/menuView.js`, `src/styles/menu.css` | `stepClub`, `ncClub`, `clubFacts` | zakładka IV liga, wybór grupy, fakty klubu |
| `src/app.js` | `newGame`, akcje `pick`, `profileNext`, listener `#nc-voiv`, `dashHero` | start kariery w IV lidze |
| `src/ui/fourthLeagueView.js` | `renderFourthLeague` | grywalna grupa: mecze z terminarza gry z raportami, pełne karty klubów, Statystyki |
| `src/ui/competitionsView.js` | `leagueClinch`, `renderCompetitions`, `historyView` | tagi grupy, Statystyki, historia „IV liga, grupa ...” |
| `src/ui/fixturesView.js`, `playerTags.js`, `reservesView.js`, `scoutingView.js` | skróty i nazwy | „IV liga”, pauzy w IV lidze, budżet skautingu |
| `src/career/sponsor5.js` | `sponsor5Season`, `sponsor5Mul` | nowy: hojny sponsor (E8) |
| `src/career/finance.js`, `careerSystem.js` | `initClub` (`comMul`), `createFinance` | mnożnik komercji E8, losowanie przy nowej grze |
| `src/season/standings.js` | `asOfKickoff` | tabela w chwili meczu gracza (studio = Tabela, wszystkie ligi) |
| `src/ui/badges.js`, `src/career/coachCareer.js` | `mp_4liga`, `TITLE_BADGE[5]` | odznaka „Mistrz IV ligi” (E9), spadek z IV ligi w odtworzeniu kariery |
| `tests/bitGolden.test.mjs` | 1 test | bit w bit z 98f5db4: Weszło Warszawa (ziarno 4), pełny sezon z rolloverem |
| `tests/fourthLeaguePlay.test.mjs` | 9 testów | nowa gra, E1-E4, utrzymanie grupy, wyłącznik |
| `tests/season.test.mjs` | terminarz i pełny sezon | `liga4` pominięte w karierze bez grywalnej IV ligi |

### Przegląd 29 plików z warunkiem poziomu ligi do 4 (stan Nov 28, 2026)
| Plik | Wynik |
|---|---|
| `src/app.js` | zmiana: wiersz tabeli rywala na Pulpicie do poziomu 5, start kariery, akcje menu |
| `src/ui/menuView.js` | zmiana: zakładka IV liga, wybór grupy, cel i siła na tle grupy |
| `src/ui/editorView.js` | bez zmian: Edytor dla klubów IV ligi zmienia tylko barwy i stadion (dane startowe, kadry IV ligi nie są w datapacku) |
| `src/ui/competitionsView.js` | zmiana: tagi pewnego awansu (rezerwy jak `l4Eligible`), Statystyki grupy, historia |
| `src/world/ephemeral.js` | bez zmian: kadry na mecz tylko dla klubów bez kadry (pozostałe 15 grup w Pucharze Polski) |
| `src/career/reputationSystem.js` | zmiana: marka klubu z tabeli grupy (`resTable`), król strzelców IV ligi |
| `src/career/fans.js` | zmiana: oczekiwane miejsce do poziomu 5, incydenty i kary `liga4` |
| `src/career/coachCareer.js` | zmiana: tytuł i reputacja AI na poziomie 5, `resTable`, trenerzy AI w grupie; bez odznaki za mistrzostwo IV ligi |
| `src/career/reserves.js` | zmiana: rezerwy w grupie z kadrami działają (`squadTierMax`) |
| `src/career/sponsors.js` | bez zmian (komentarz): archiwum IV ligi bez tabel, na start sezonu miejsce nieznane jak u beniaminka |
| `src/career/loans.js` | zmiana: wypożyczenia do i z grupy, koniec wypożyczeń po rozwiązaniu grupy |
| `src/career/preContracts.js` | zmiana: prekontrakty w grupie |
| `src/career/staffMarket.js` | zmiana: poziom 5 w mapach i limicie sztabu, dyrektorzy w grupie |
| `src/career/ownership.js` | zmiana: właściciele w grupie, liczby poziomu 5, tabela z `resTable` |
| `src/career/transfers.js` | zmiana: wolni na poziomie IV ligi, zakupy AI, zasięg III ligi do makroregionu |
| `src/career/jobMarket.js` | zmiana tylko tekstu zwolnienia (E1 z poziomu 5); wakaty dalej tylko w ligach 1-4 |
| `src/career/coachMarket.js` | zmiana: ocena i zwolnienia trenerów AI w grupie, liczby poziomu 5 |
| `src/career/infrastructure.js` | zmiana: stadion na start 1-2, bez licencji poziomu 5 |
| `src/career/scoutOps.js` | zmiana: poziom ligi w ocenie skautów; misje AI dalej tylko ligi 1-3 |
| `src/career/board.js` | zmiana: cele zarządu w IV lidze; oferty pracy dalej tylko z lig 1-4 |
| `src/data/clubs_pl.js` | zmiana: etykieta ligi, stan grupy |
| `src/season/season.js` | zmiana: terminarz, E3, przełożenia, poziom 5 |
| `src/season/leagues.js` | zmiana: lista klubów, siła L, rozwiązanie kadr; ruchy między ligami bez zmian |
| `src/season/thirdLeague.js` | bez zmian: migracja starych zapisów dotyczy tylko III ligi |
| `src/season/standings.js` | zmiana: strefy grupy |
| `src/season/rollover.js` | zmiana: E1, E2, utrzymanie grupy, kadry beniaminków |
| `src/season/dailySystems.js` | zmiana: start ligi |
| `src/season/leagueComps.js` | zmiana: `liga4` |
| `src/season/fourthLeague.js` | zmiana: grywalna grupa; wiadomości końca sezonu bez zmian (ważne dla III i IV ligi) |

Poza listą zmienione (mapy poziomu albo `squadTierMax`): `finance.js`, `negotiation.js` (`TIER_WAGE[5]` tylko z grywalną
grupą), `coaches.js`, `threat.js`, `lateJoins.js`, `retirement.js`, `leagueNews.js`, `referees.js` (lista III ligi),
`academy.js`, `arrears.js`. Po kontroli jakości (Nov 28, 2026) poprawione brakujące miejsca: `moveWish.js` (prośby
zawodników), `foreignMarket.js` (oferty z zagranicy), `coachMarket.js` (zwolnienia trenerów AI w sezonie i zimą),
`staffMarket.js` (`ensureDirectors`: dyrektorzy w grupie), `clubNegotiation.js` (negocjacje dyrektora), `jobMarket.js`
(wakaty, E9), `reserves.js` i `editor.js` (pensje), `transfersView.js` (filtr „Liga” z IV ligą), `matchday.js` (strefa
spadku grupy w odprawie i prasie), `finanse_klubow.js` (dane IV ligi tylko dla klubów grywalnej grupy i w podglądzie
menu, `previewL5`; pamięć podręczna z pojemnością w kluczu), `coaches.js` (premia poziomu 5 tylko z grywalną grupą).
Wcześniejsze zdanie, że `moveWish.js` i `foreignMarket.js` były zmienione, było błędne. Sprawdzone bez zmian: `mailFilter.js` (ta sama liga),
`careerSystem.js` (cel w trakcie sezonu), `squadLimit.js` (limit kadry jak w III lidze), `clubNegotiation.js`,
`authority.js`, `prep.js` i `engine2.js` (poziom 5 już był).

### Pomiary (Nov 28, 2026)
- Siła kadr (E4, 4 ziarna, wszystkie 276 klubów IV ligi): najlepsza drużyna (średnia 14 najlepszych) 7,00-7,29, średnia
  IV ligi 6,0; III liga średnio 7,37. Test `tests/fourthLeaguePlay.test.mjs`.
- Kalibracja grupy z kadrami [SYM] (mecze w tle, 8 sezonów, grupy mazowiecka, śląska, podlaska): 2,78-2,87 gola na mecz,
  gospodarze 42,9-44,3 %, remisy 25,3-27,0 %, mistrz 62-68 pkt, ostatni 21-24 pkt. Kariery (2 sezony, mazowiecka):
  2,82-2,93 gola, gospodarze 41,8-45,1 %, remisy 24,8-25,8 %, mistrz 63 i 77 pkt. III liga z kadrami w tych samych
  karierach: 2,75-2,87 gola, gospodarze 41-44 %, remisy 26-28 %. Etap 1 (model `L4`): 3,20 gola, gospodarze 47,4 %,
  remisy 20,4 %, mistrz 77 pkt. Realia IV ligi [SZAC]: ok. 3,2-3,5 gola, gospodarze ok. 47 %, remisy ok. 20-22 %,
  mistrz 75-85 pkt. Grupa z kadrami gra jak III liga z kadrami (silnik meczu): mniej goli i więcej remisów niż model
  i realia. Bez zmian w silniku (decyzja do właściciela).
- Zapis (JSON): nowa gra 6,36 MB (2 Liga) wobec 7,22 MB (IV liga, +576 zawodników, +0,86 MB); po sezonie 9,60 MB wobec
  10,72 MB; po awansie (E2) 9,79 MB, po spadku (E1) 9,89 MB (zawodnicy grupy usunięci albo wolni).
- Wydajność (`npm run perf`, ten sam komputer po kolei): kariera bez grywalnej IV ligi przed 15,9 s, po 15,1 s (szum,
  bez różnicy); sezon kariery w IV lidze 17,0 s wobec 15,3 s w karierze Widzewem (+11 %, 18 klubów i 306 meczów więcej).
- Kariery 2-3 sezony w IV lidze (skrypt w scratchpadzie agenta): bez błędów i bez NaN; scenariusze awansu (E2), spadku
  (E1), utrzymania i Pucharu Polski (E3) sprawdzone także testami.

### Otwarte pytania do właściciela
- Rozstrzygnięte decyzjami E5-E9 (wyżej). Pomysły znawcy na później: `docs/kolejka.md`.

### Postęp
- Nov 28, 2026: analiza, decyzje E1-E4, plan.
- Nov 28, 2026 (agent wdrożenia, worktree): wdrożenie części 1-9, testy, pomiary, dokumentacja. Dalej: kontrola jakości,
  przegląd znawcy futbolu (liczby `L5`), scalenie z `main`, pytanie „podnieść wersję?”.
- Nov 28, 2026 (agent wdrożenia, worktree): poprawki po kontroli jakości (A1-A6), decyzje E5-E9, poprawki wyglądu (B6),
  test bit w bit z 98f5db4 (`tests/bitGolden.test.mjs`). Dalej: scalenie z `main`, pytanie „podnieść wersję?”.
- Nov 28, 2026: scalone z `main` (`f0dc735`), wersja v1.25.3 Beta (`342202e`). Etap 2 zamknięty.

## Etap 3: własny klub (wdrożone Nov 29, 2026)

Stan: wdrożone i scalone z `main` (Nov 29, 2026): etap 3 `e816a7a` (v1.26 Beta), edycja kadry F5-F7 `80e7a76`, `3ecb277`
(v1.26.1 Beta), nowy wygląd kreatora `3934c8f` (v1.26.1 Beta). Otwartych prac brak. Nowa kariera: zakładka IV liga,
przycisk „Własny klub”. Gracz tworzy klub, który zajmuje miejsce wybranego klubu IV ligi w grupie wojewódzkiej.

### Decyzje właściciela (Nov 29, 2026), F1-F4
- F1 Finanse: 3 poziomy (skromny, średni, zamożny), bez dowolnej kwoty. Poziom = waga klubu 2, 3 albo 4 (kluby grupy mają
  wagę 1-5). Budżet z formuł `L5.fin` (komercja, dopłata miasta, widownia), przy pojemności 1000: ok. 0,49 / 0,62 / 0,74 mln zł
  na sezon; w formularzu liczony na żywo z wybranej pojemności. Pierwotne założenie 0,6 / 0,9 / 1,3 mln zł [SZAC] przekraczało
  największy klub grupy (waga 5, ok. 0,87 mln zł), więc dopasowane do `L5`.
- F2 Siła kadry z poziomu finansów: ta sama waga daje L 6,4 / 6,65 / 6,9 (rozrzut klubów grupy 6,15-7,15) i renomę 2 / 3 / 3,
  od L dochodzi `L5.squadOff` (E4 zachowane: zamożny słabszy od średniej III ligi, test). Zawodnicy i sztab losowani od nowa
  z ziarna gry jak dla każdego klubu grupy. Pomiar (3 ziarna): średnia 14 najlepszych rośnie skromny < średni < zamożny.
- F3 Własne miasto (wpisane), województwo z wybranej grupy.
- F4 Herb domyślnie tarcza z dwóch barw; wgranie obrazka opcjonalne (to samo zmniejszanie do 128 px co w Edytorze, `crestFromFile`).

### Decyzje właściciela (Nov 29, 2026), F5-F7: edycja kadry i sztabu własnego klubu
- F5: krok kontraktu w kreatorze (tylko własny klub) pyta „Chcesz edytować kadrę i sztab?” (domyślnie Nie, `nc.ownEdit`, akcja `own-edit`).
  Tak: po podpisaniu `newGame` otwiera Edytor od razu na własnym klubie (filtr IV liga, klub wybrany). Edytor własnego klubu jest też później
  w Opcjach, Edytor (pełny formularz klubu: nazwa, barwy, stadion, finanse, sztab, prezes, kadra). Trener własnego klubu to gracz, więc nie ma
  jego formularza (jak dla każdego klubu gracza); po zwolnieniu gracza trener klubu AI wchodzi do puli ludzi.
- F6 Pula punktów (licznik z edytora, poprawka tego samego dnia): `game.customClub.attrPool = { players, people }` to punkty pozostałe do
  przesunięcia, start 0 (także w starym zapisie). Edytor tylko przesuwa punkty: każda zapisana zmiana atrybutów dodaje deltę
  (nowa wartość minus stara) i jest dozwolona, gdy licznik po niej nie spadnie poniżej 0. Zabranie punktów jednej osobie lub atrybutowi
  (zapis) zwiększa licznik, dodanie innej osobie go zmniejsza; można też przesunąć w jednym zapisie. Licznik nie zależy od sumy kadry,
  więc sprzedaż, zwolnienie, odejście i rozwój zawodników w grze nie uwalniają punktów. Osobno `players` (zawodnicy) i `people` (sztab,
  dyrektor, trener, prezes). Komunikat odrzucenia całego zapisu: „Pula punktów atrybutów ... jest za mała: ta zmiana dodaje X punktów,
  a zostało Y”; edytor pokazuje „Pozostało X punktów” (karta klubu, karta zawodnika, sztab; liczone na żywo przy wpisywaniu).
  Bez limitu: imię, nazwisko, wiek (zakres edytora), narodowość, pozycje. Zablokowane dla własnego klubu: potencjał (`hidden.POT` bez zmian
  także przy zmianie wieku), kontuzja, dodawanie i przenoszenie zawodników do klubu (`joinBlock`), zwalnianie do wolnych z edytora
  (`releaseBlock`), nowa osoba w roli dyrektora, saldo i budżety (poziom finansów tylko w kreatorze, F1); pojemność w zakresie kreatora
  300-5000. Nazwa, skrót, barwy, stadion i herb zostają edytowalne. Kod: `src/career/ownPool.js`, `src/career/editor.js`
  (`ownPlayerPoolBlock`, `ownPeopleBlock`, `ownPoolView`, `editClub`), `src/ui/editorView.js`.
- F7: reguły dotyczą tylko własnego klubu (`isOwnClub`); inne kluby jak dotąd (test). Datapack: przy wczytanym pliku przycisk „Własny klub”
  jest nieaktywny; import w trakcie gry z własnym klubem pomija atrybuty ponad pulę, potencjał, kontuzje i dodawanie zawodników
  (`editPlayer`, `editStaff`, `editOwner`, `importWorldPlayers` mają te same blokady, więc plik nie obchodzi puli).
- Sztab, dyrektor, trener i prezes mają jedną wspólną pulę `people` (rozdzielenie na sztab i prezesa to zmiana w `ownPeopleBlock`).
- Jak cofnąć: usunąć krok `ownEditAsk` (menuView) i wywołania `ownPlayerPoolBlock`/`ownPeopleBlock` w `editor.js` i `editorView.js`;
  zapisy z `attrPool` grają dalej (pole ignorowane). Test: `tests/ownClubPool.test.mjs` (7).

### Jak działa
- Formularz (`ownBox` w `src/ui/menuView.js`): nazwa (3-40 znaków, bez powtórzenia nazwy klubu z gry), skrót (3 litery lub cyfry),
  miasto, stadion, pojemność (300-5000 [SZAC]), 2 różne barwy, poziom finansów, herb. Walidacja `checkOwnClub`
  (`src/data/ownClub.js`) z komunikatami przy polach, błędy po „Dalej”. Potem grupa (lista województw) i klub do zastąpienia
  (rezerwy odpadają); podgląd klubu z danymi formularza (`previewOwn`, bez śladu w danych gry) i umowa z nazwą własnego klubu.
  Własny klub nie łączy się z datapackiem (przycisk nieaktywny, gdy wczytano plik).
- Zapis: `game.customClub = { v, id, level, name, short, colors, city, stadium, cap, crest? }`, `id` to identyfikator zastąpionego
  klubu (terminarz, grupa, województwo, miejsce zostają). Dawny klub znika: nazwa, skrót, barwy, miasto, stadion, pojemność,
  siła, renoma i region (unikalny, więc bez derbów lokalnych; w danych klubów IV ligi nie ma wpisów rywali, kibiców ani finansów).
- Nakładanie na wspólny obiekt klubu, odwracalne (`src/data/ownClub.js`, dwie niezależne kopie danych gry):
  - siła (waga, renoma, L, region): `applyOwnStrength` z `applyLeagueState` (po przywróceniu L, przed obniżeniem L grupy),
    przywracana przy kolejnym `applyLeagueState` (nowa gra, inny zapis),
  - tożsamość: `applyOwnClub` w `applyPack` (po nazwach z zapisu, przed zmianami z edytora), przywracana przez `restoreOriginals`.
    Dla edytora tożsamość własnego klubu jest „oryginałem” (Przywróć oryginał wraca do niej).
- Wczytanie zapisu, rollover (zostanie w grupie, awans do III ligi z E5), Puchar Polski, karta klubu, prasa i poczta (nazwa z obiektu
  klubu) pokazują własną nazwę. Po zwolnieniu gracza klub zostaje zwykłym klubem AI z tą samą tożsamością.
  Lista zapisów w menu bierze nazwę i herb z `customClub` (`slotClubInfo` w `src/core/store.js`).
- Nowa kariera po własnym klubie w tej samej sesji ma oryginalne kluby (test porównuje `CLUBS_L4` bit w bit).

### Wyłącznik i cofnięcie
- `OWN.on` w `src/config/ownClub.js`: `false` = menu bez przycisku „Własny klub”; zapisy z `customClub` grają dalej z własną tożsamością.
- Poziomy, zakresy pól i liczby w `OWN` (`levels`, `cap`). Pełne cofnięcie: wycofać commit etapu 3; zapisy z `customClub` zachowają wtedy
  klub pod nazwą dawnego klubu (pole bez obsługi jest ignorowane).

### Pliki
`src/config/ownClub.js`, `src/data/ownClub.js` (nowe); `src/career/editor.js` (`applyOwnClub`, `restoreOriginals`, `applyPack`);
`src/season/leagues.js` (`applyLeagueState`); `src/ui/menuView.js`, `src/styles/menu.css` (formularz, podgląd, umowa);
`src/app.js` (`newGame`, akcje `own-*`, `crestFromFile`); `src/core/store.js`; test `tests/ownClub.test.mjs` (8 testów).

### Ryzyka
- Nazwy pól i obiekty klubów są wspólne dla gry: każda nowa ścieżka, która wczytuje zapis, musi wołać `applySeasonState` i `applyPack`
  (jak dotąd `ensureGameShape`).
- Datapack zawierający zastąpiony identyfikator nadpisze nazwę własnego klubu (edytor wygrywa).
