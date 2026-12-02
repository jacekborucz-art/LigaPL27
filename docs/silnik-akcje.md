# Silnik akcji: ciąg akcji zawodników w meczu gracza (projekt)

Projekt z Nov 29, 2026, zatwierdzony przez właściciela (rozdz. „Decyzje właściciela”). Stan prac: rozdz. 9 „Postęp”
(Dec 1, 2026: krok 0 zrobiony i zatwierdzony, dalej krok A.1, praca na gałęzi `silnik-2d`). Liczby z dopiskiem [SZAC] to szacunki do sprawdzenia pomiarem; liczby z dopiskiem [POM] zmierzono
na obecnym kodzie (v1.26.1 Beta).

Decyzje właściciela (Nov 29, 2026), na których stoi projekt:
- Silnik nie może „znać wyniku”: wynik ma wynikać z przebiegu meczu.
- Zmiana dotyczy tylko meczu gracza (pełny silnik). Mecze w tle (`quickSim.js`) zostają bez zmian.
- Droga „a”: rozbudowa obecnego silnika minutowego o ciąg akcji w każdej minucie. Każdą akcję wykonuje konkretny
  zawodnik według atrybutów, pozycji, instrukcji, taktyki i stanu (rejestr modyfikatorów). Gracz dalej widzi minuty.
- Małe kroki, każdy za wyłącznikiem, łatwy do cofnięcia; przy wyłączniku wyniki bit w bit jak dziś (złote testy jak w krokach 1-2
  Walki taktyk).
- Cel długofalowy: podstawy pod przyszły widok meczu 2D z góry (kropki zawodników i piłka). Silnik produkuje oś czasu,
  przyszły renderer tylko ją rysuje.

Ta decyzja zmienia założenie z `docs/PLAN.md` (rozmowa zespołu, linia 51): „silnik nie może symulować piłki na boisku,
ikony zawodników są wizualizacją”. Po wdrożeniu kropki na boisku będą wynikiem symulacji, nie ozdobą.

## Zasady nadrzędne projektu (decyzje właściciela, Nov 30 i Dec 1, 2026)

Przeczytaj przed każdą pracą nad silnikiem. Te zasady mają pierwszeństwo przed resztą dokumentu i przed ogólnym trybem
pracy z `CLAUDE.md` („commituj i pushuj na `main`”), który nie dotyczy silnika 2D.

1. **Cel.** Nowy silnik meczowy 2D (z animacją: kropki zawodników i piłka na boisku z góry) jest **rozszerzeniem
   i ulepszeniem obecnego silnika**, a nie pisaniem od zera. Obecny silnik minutowy zostaje podstawą (rozdz. 1.6:
   co zostaje, co zastępuje warstwa akcji). Ma być wyraźnie lepszy niż silnik FM2005, który służy za inspirację.
2. **Gra działa na obecnym silniku, bez zmian,** do końca prac. Tag `silnik-v1` oznacza stan obecnego silnika.
3. **Cała praca idzie na gałęzi `silnik-2d`** (utworzona Dec 1, 2026 z `main` = `4fd660b`). Gałąź wypychamy na GitHub,
   żeby inne profile ją widziały. **Zakaz scalania z `main`** (ani kodu, ani pojedynczych kroków) do czasu, aż:
   (a) silnik 2D jest skończony, (b) przeszły testy końcowe (krok G: rozdz. 4.3, bierna gra, puchary, wydajność
   na telefonie, przegląd znawcy, QA), (c) **właściciel wyraźnie zgodzi się na scalenie**. Decyzja właściciela Dec 1, 2026.
4. **Każdy krok za wyłącznikiem** w `src/engine/actions/config.js` (`ACTIONS`). Przy wyłączniku mecz liczy się tak jak
   dziś. Pułapka: złote testy (`tests/engine2.test.mjs`, `tests/enginePipeline.test.mjs`, `tests/tactix.test.mjs`)
   na komputerze z Ghidrą nie przechodzą od co najmniej Nov 28, 2026, także na starych commitach (dziennik, wpis Dec 1, 2026);
   złote skróty liczono w chmurze, a tu wychodzą inne. Dlatego po każdej zmianie kodu uruchom
   `node tools/wzorzec-lokalny.mjs`: porównuje 210 meczów pełnego silnika, siłę drużyn, mecze w tle i krótki sezon
   (trzy układy wyłączników jak w testach złotych) ze wzorcem tego środowiska w `tools/wzorzec-lokalny/`. Wynik
   „obecna gra bez zmian” jest warunkiem każdego kroku. Na nowym komputerze najpierw zapisz wzorzec na kodzie z `main`
   (`git archive main` do osobnego katalogu, tam `node tools/wzorzec-lokalny.mjs --zapisz`, plik skopiuj na gałąź).
5. **Zgoda przed edycją.** Przed każdą zmianą kodu architekt pokazuje właścicielowi plan (pliki, miejsce wstawienia,
   powód) i czeka na zgodę. Bez zmiany formatowania i bez „przy okazji” optymalizacji istniejącego kodu.
6. **FM2005 jako inspiracja.** Projekt Ghidry z grą Football Manager 2005 (`C:\Users\Jack Cave\Documents\testy\testy.gpr`,
   plik `test manager.exe`, dostęp przez GhidraMCP tylko na komputerze właściciela) służy do testów, analizy i inspiracji.
   Bierzemy pomysły opisane własnymi słowami i uczymy się na słabościach tamtego silnika; nie przepisujemy kodu ani stałych
   FM2005. Analizę w Ghidrze robią architekt i agent analityk; programista, gdy nie wie, jak coś rozwiązać, najpierw
   czyta `docs/fm2005-analiza.md`, a potem może sam sprawdzić FM2005 w Ghidrze (tylko odczyt; zasada właściciela
   Dec 1, 2026). Bierze pomysł własnymi słowami, bez kopiowania kodu i liczb, i zaznacza inspirację z adresem. Każde ustalenie
   z Ghidry zapisuj w dzienniku z oznaczeniem: **[SPRAWDZONE]** (adres funkcji lub napisu w Ghidrze), albo
   **[INTERPRETACJA]** (wniosek do potwierdzenia).
   Wyniki analizy FM2005 (agent analityk, Dec 1, 2026), słabości i wnioski dla naszych kroków: `docs/fm2005-analiza.md`.
   Nazwy nadane w Ghidrze mają przedrostek `LP_`.
7. **Dokumentacja na bieżąco.** Każdy krok: wpis w `docs/dziennik.md` (tak, żeby inny profil mógł przejąć pracę),
   status w rozdz. 5 i 9 tego dokumentu. Raporty dla właściciela krótkie, prostymi słowami, na końcu „co dalej”.
8. **Zespół agentów** i kolejność ich pracy: rozdz. 10.
10. **Nic nie może zginąć** (właściciel, Dec 2, 2026): wszystkie decyzje i zagrania zawodnika oraz każda sprawa
   odłożona w recenzjach są w `docs/decyzje-zawodnika.md` z krokiem i statusem; aktualizować po każdym kroku i przeglądzie.
9. **Silnik nie zna wyniku przed symulacją** (właściciel, Nov 29 i Dec 1, 2026). Wynik meczu ma być skutkiem losowań,
   atrybutów zawodników, taktyki i stanu, trochę nieprzewidywalny (słabszy czasem wygrywa). Zakazane: liczenie wyniku
   z góry i „dopasowywanie” przebiegu do wyniku, korekty wyniku po fakcie, sufity goli. Dozwolone: zawodnicy reagują
   na **bieżący** wynik (jak na boisku: prowadzący gra ostrożniej), bez wiedzy o przyszłości. Mecz liczy się minuta
   po minucie (`tick` w `matchday.js`); „Pokaż wynik od razu” tylko liczy dalsze minuty tym samym sposobem.
   Sprawdzone Dec 1, 2026 w obecnym kodzie: na żywo silnik liczy minutę na żądanie, `runToEnd` tylko po „Pokaż wynik”.
   Każdy krok ma test: mecz liczony minuta po minucie = ten sam mecz policzony od razu do końca (ta sama minuta
   nie zależy od tego, co będzie później), a na wielu ziarnach słabsza drużyna wygrywa część meczów.

## Spis

0. Streszczenie
1. Jak dziś działa minuta meczu i co z tego zostaje
2. Model danych: boisko, sektory, zawodnicy, piłka, akcja, oś czasu, format zapisu, ruch i kontrola boiska (2.8-2.9)
3. Silnik akcji: decyzje, rozstrzyganie, taktyka, liczba akcji, koszt obliczeń
4. Spójność z meczami w tle: cele, kalibracja, testy
5. Kroki wdrożenia
6. Związek z Walką taktyk, kroki 3-5
7. Pytania do właściciela
8. Ryzyka
9. Postęp
10. Zespół agentów i zasady ich pracy

## 0. Streszczenie

1. Dziś minuta to kilka rzutów kostką na poziomie drużyny (posiadanie, czy jest akcja, rodzaj, przełamanie, xG z tabeli).
   Zawodnika dobiera się dopiero po rzucie (kto strzelił, kto odebrał). Wyniku końcowego silnik nie losuje z góry,
   ale „kto, gdzie i jak” jest dopisywane do wyniku rzutu.
2. Nowa warstwa: w każdej minucie toczy się ciąg akcji (podanie, przyjęcie, prowadzenie, drybling, pojedynek, dośrodkowanie,
   strzał, odbiór, przechwyt, pressing). Każdą akcję wykonuje konkretny zawodnik, a jej skutek wynika z jego atrybutów
   i atrybutów rywala w pobliżu.
3. Zostaje prawie cały silnik: przebieg meczu (`match.js`), stan zawodników i potok czynników, kartki, VAR, kontuzje,
   zmiany, AI trenera, okrzyki, wykończenie strzału (`shot()`), oceny, statystyki z dziennika zdarzeń.
4. Boisko 105 x 68 m, współrzędne w metrach. Sektory 6 x 5 (30 pól) do decyzji i do zgodności ze strefami potoku
   (tercje boiska odpowiadają strefom DEF, MID, ATT).
5. Pozycje bez piłki liczy czysta funkcja „bloku” (formacja, linia obrony, pressing, szerokość, przesunięcie do piłki,
   strzałki ruchu), bez losowania. Dzięki temu renderer może je odtworzyć z samej osi akcji.
6. Oś czasu: rekord akcji (czas, rodzaj, wykonawca, cel, skutek, punkt startu i końca) i klatki kluczowe tylko przy akcjach
   z piłką; między nimi interpolacja. Ok. 2000 akcji na mecz, ok. 30 KB w zwartym zapisie [SZAC]. Pełnej osi nie zapisujemy
   w zapisie gry.
7. Koszt: dziś pełny mecz liczy się w 6,5 ms na tym komputerze [POM]. Budżet silnika akcji: do 50 ms na mecz na PC
   i do 200 ms na telefonie, czyli do 2 ms na minutę [SZAC]. Minuta gry trwa na ekranie 1 s, więc zapas jest duży.
8. Mecz gracza musi trzymać te same rozkłady co dziś (gole ok. 2,7, remisy ok. 26 %, gospodarze ok. 43 %, żółte ok. 4,
   zależność wyniku od siły jak w meczach w tle). Kalibracja na tych samych parach drużyn, test porównawczy w `npm test`
   i duże serie w narzędziu.
9. Kroki: 0 fundamenty, A ciąg akcji w ataku pozycyjnym (najpierw „cień” bez wpływu na wynik), B współrzędne i oś czasu,
   E podgląd 2D do debugowania (zalecam zaraz po B.1), C pressing i kontra, D stałe fragmenty i faule z pojedynków,
   F oceny i statystyki z akcji, G kalibracja końcowa. Razem ok. 45-60 dni pracy agenta [SZAC].
10. Z Walką taktyk: najpierw krok 3a (wektor cech taktyki i macierz styli jako dane), bo z niego korzystają oba silniki,
   mecze w tle, plan AI i raport o rywalu. Macierz styli staje się „umową”, którą silnik akcji musi spełnić.

## 1. Jak dziś działa minuta meczu i co z tego zostaje

### 1.1 Przebieg meczu (`src/engine/match/match.js`)

- `createMatch` (`core.js`): kontekst meczu, etap match potoku raz na mecz (`M.mx`: pogoda, sędzia, teren, derby, murawa),
  budowa drużyn (`teams.js` `buildTeam`: zawodnicy z dyspozycją dnia, stanem, kapitanem; parametry taktyki `T.P` z formacji
  i instrukcji), siła startowa `T.str0` i różnica `T.strDiff`.
- `step(M)`: jedna minuta. `M.tick++`, zmiany zaplanowane (sparing), `runPhases(M)` (lista `PHASES`), przerwa na schłodzenie,
  decyzje AI trenera (`coach.js` `aiDecide`), doliczony czas z wydarzeń połowy (`addedTime`), koniec połowy, dogrywka,
  seria rzutów karnych.
- `resume`, `runToEnd`, `runToBreak`: przerwa, „Pokaż wynik od razu” (drużynę gracza przejmuje asystent).
- `result(M)`: wynik, statystyki (`matchStats.js` `statsFromEvents`, wyłącznie z dziennika `M.events`), oceny, kartki, urazy.

### 1.2 Fazy minuty (`core.js` `PHASES`)

| Faza | Co robi | Główne zmienne | Losowania (`M.rng`) |
|---|---|---|---|
| teams | kapitan (`updateCaptain`), kondycja (`updateCondition`), strefy (`updateZones`: DEF, MID, ATT, GK, SPA, SPD z atrybutów, pozycji, stanu, kondycji, spójności, osłabienia), `M.ledger` | `T.zones`, `x.cond`, `x.Z`, `T.capES`, `T.threat = 0` | brak |
| possession | udział w posiadaniu `pH = sig(0,2 x (MID gosp. - MID gości) + atut + instrukcje + środek pola + kapitan)` w granicach 0,25-0,75; kto ma inicjatywę (`M.ai`); podania obu drużyn `poisson(8,6 x udział x styl)`, celność z POD, TEC, instrukcji, pressingu rywala, murawy | `M.ai`, `M.possession` | 1 + 2 Poissony + 1 na podanie |
| offside | spalony drużyny z inicjatywą (`K.offsideTick` x linia rywala x ruch zawodników) | | 1-2 |
| foul | faul (`K.foulTick` x pogoda x ranga x sędzia x instrukcje x zmęczenie x kapitan), kto fauluje (pozycja, AGR, kartka, zmęczenie), kartki z VAR, uraz ofiary, groźny wolny (`setPiece`); kartki „inne”, ławka, trener | | 3-8 |
| action | czy jest akcja ataku `pAct = 0,39 x atut x taktyka x stan meczu x okrzyk x końcówka x e^(0,05 delta) x momentum x pogoda`; rodzaj (POZ, SKR, KON, DYS z etapu matchup); karny; przełamanie `sig(brkBase + 0,15 delta + taktyka + kontry + murawa)`; strzał z xG z tabeli (`K.xg`) albo rożny, spalony, odbiór (z protestem w polu karnym i VAR), błąd obrony | `delta` = atak (0,55 ATT + 0,45 MID) minus obrona (0,65 DEF + 0,35 MID) | 4-12 |
| ownGoal | samobój (0,08 na mecz) | | 1 |
| throwIns | aut (0,44 na minutę) | | 1-2 |
| injuries | urazy bez kontaktu (ODP, kondycja, wiek, pogoda), pogłębienie lekkich urazów | | 22+ |
| momentum | przewaga z `T.threat` (akcja +1, przełamanie +3, rożny +2, strzał +6 xG), średnia z 3 minut | `M.momentum` | brak |

### 1.3 Gdzie powstają gole, kartki, kontuzje, oceny

- Gole: `shot()` (`core.js`): strzelec losowany wagą pozycji i atrybutu, asystent wagą pozycji, POD i WIZ (albo DOS);
  szansa gola `xg x e^(0,05 x (wykończenie - GK + 1,4)) x pogoda x bramkarz z pola`; dalej gol (z VAR), obrona, blok,
  słupek, pudło, rożny. Strzały biorą się z: akcji (`phaseAction`), rożnych (`corner`), wolnych (`setPiece`), karnych
  (`penaltyKick`, z dobitką), błędów obrony (`defError`), kontry na pustą bramkę. Do tego samobój.
- Kartki: `phaseFoul` (żółte i czerwone za faul, VAR), `tacticalFoul` (przerwana kontra), `awardPenalty` (faul w polu karnym),
  „inne” żółte, ławka, sztab; `card()`, `sendOff()`.
- Kontuzje: kontaktowe po faulu (`phaseFoul`), bez kontaktu (`phaseInjuries`), pogłębienie gry z bólem (`knockRisk`);
  `injure()`, `aggravate()`.
- Oceny: `x.ev` rośnie i maleje przy zdarzeniach (gol, asysta, kluczowe podanie, strzał celny, odbiór, obrona, kartka,
  stracony gol, błąd, spalony); w `result()` czyste konto, wygrana lub porażka, szum N(0; 0,2); `liveRatings` bez szumu.
  Oceny wpływają dalej na formę i serię „na gazie” (pula psychiki), więc każda zmiana ocen zmienia też kolejne mecze.

### 1.4 Liczby dziś [POM]

Pomiar Nov 29, 2026 (`generateWorld(42)`, Ekstraklasa AI-AI, domyślne taktyki z `createTactics`, 300 i 600 meczów, Node):

| Miara | Na mecz (obie drużyny) |
|---|---|
| Czas liczenia pełnego meczu | 6,5 ms |
| Zdarzeń w dzienniku | 610 (JSON ok. 55 KB) |
| Minut (z doliczonym czasem) | 98 |
| Akcji ataku wg rodzaju | POZ 18,6, SKR 8,4, KON 5,7, DYS 5,7 (razem 38,3) |
| Strzałów | 24,0 (POZ 8,2, DYS 4,7, SKR 3,3, KON 3,0, rożne i dośrodkowania 2,8, wolne 1,3, karne 0,3) |
| Podań | 847 |
| Gole | 2,63 |
| Rożne, spalone, faule, żółte | 9,6, 4,5, 26,6, 3,9 |

Wniosek: ok. 38 „akcji ataku” na mecz to wszystko, co silnik dziś rozgrywa jako sytuacje. Reszta gry (ok. 850 podań)
to tylko licznik z rozkładu Poissona, bez zawodników i bez miejsca na boisku.

### 1.5 Co dziś „wie” silnik

Wyniku końcowego silnik nie losuje z góry: każda minuta to nowe rzuty kostką. Ale:
- o tym, czy jest akcja i czy się udała, decydują liczby drużyny (strefy), nie konkretni zawodnicy; zawodnik jest
  dobierany po rzucie (strzelec, odbierający, asystent);
- xG strzału pochodzi z tabeli dla rodzaju akcji, nie z miejsca strzału;
- część mechanizmów działa wprost na wynik: nasycenie golami obniża xG prowadzącego 2+ (`satXg`), stan meczu od 65. minuty
  zmienia częstość akcji (`gameState`), momentum podnosi szansę akcji.

Po zmianie: o wyniku decyduje przebieg (kto ma piłkę, gdzie, komu podaje, czy wygra pojedynek). Silnik zna bieżący wynik
(tak jak zawodnicy na boisku) i zmienia przez niego zachowanie (ryzyko, liczba ludzi w ataku), ale nie mnoży już
jakości sytuacji ani szansy gola.

### 1.6 Co zostaje, a co zastępuje warstwa akcji (tylko przy włączonym wyłączniku, tylko w meczu gracza)

| Element | Dziś | Po wdrożeniu | Krok |
|---|---|---|---|
| Przebieg meczu, przerwy, doliczony czas, dogrywka, seria karnych | `match.js` | bez zmian | |
| Stan zawodników, potok czynników, warunki meczu | `pipeline.js`, `modifiers.js`, `engine2.js` | bez zmian; wartości czytane przez akcje (rozdz. 3.4) | |
| Kapitan, kondycja, zaangażowanie, okrzyki, zmiany, zmiana taktyki | `teams.js`, `control.js` | bez zmian | |
| AI trenera | `coach.js` czyta zdarzenia `pass`, `passFail`, strzały z `kind` | bez zmian, silnik akcji wypisuje te same zdarzenia | |
| Wykończenie strzału, gol, VAR przy golu | `shot()`, `goal()` | bez zmian; silnik akcji podaje xG z miejsca, strzelca i asystenta | A |
| Akcja ataku (rodzaj, przełamanie, xG z tabeli, odbiór) | `phaseAction` | ciąg akcji | A (POZ), B (reszta) |
| Posiadanie i podania | `phasePossession` (Poisson) | czas przy piłce i podania z akcji | B.2 |
| Spalony | `phaseOffside` (częstość) | z biegu za linię obrony | C |
| Faul taktyczny przy kontrze | `tacticalFoul` | z przejścia po stracie | C |
| Rożne, wolne, auty, wybicia | częstości i `setPiece`, `corner` | wznowienia z miejsca wyjścia piłki, rozegranie z zawodnikami | D |
| Faule i kartki za faul | `phaseFoul` (częstość) | z pojedynków (odbiór, pressing, walka w powietrzu); `card()`, `sendOff()`, VAR bez zmian | D |
| Kartki inne, ławka, sztab, gra na czas | `phaseFoul` | bez zmian | |
| Urazy bez kontaktu, pogłębienie | `phaseInjuries`, `knockRisk` | bez zmian | |
| Urazy kontaktowe | po faulu | po faulu z pojedynku | D |
| Momentum | `T.threat` z akcji ataku | `T.threat` z akcji (wejście w tercję, pole karne, strzał); bez członu momentum w szansie akcji | B.2 |
| Nasycenie golami, stan meczu od 65. minuty | mnożniki akcji i xG | zachowanie w decyzjach (mniej ludzi do przodu, mniej ryzyka) | B.2 |
| Oceny | zdarzenia (gol, asysta, odbiór ...) | te same zdarzenia; składniki z akcji dopiero w kroku F | F |
| Statystyki | `statsFromEvents` | bez zmian (nowe pola z akcji w kroku F) | F |

Mecze w tle i wszystko, co nie jest meczem gracza (`app.js` stare `playMyMatch`, testy, skrypty kalibracji): bez zmian.

## 2. Model danych

### 2.1 Boisko i układ współrzędnych

- Boisko 105 x 68 m. Układ globalny: x od 0 do 105 wzdłuż boiska, y od 0 do 68 w poprzek, gospodarz w 1. połowie
  broni bramki przy x = 0. Po przerwie strony się zamieniają (renderer obraca widok, silnik nie).
- Silnik liczy w układzie drużyny: „do przodu” to zawsze rosnące x drużyny (`ax = atakWPrawo ? x : 105 - x`,
  `ay` lustrzanie), żeby wzory były te same dla obu stron.
- Punkty stałe: bramka szeroka 7,32 m (y 30,34-37,66), pole karne 16,5 m w głąb i 40,32 m szerokie (y 13,84-54,16),
  pole bramkowe 5,5 m, punkt karny 11 m, łuk 9,15 m.
- Rozdzielczość zapisu 0,5 m (x 0-210, y 0-136 w jednym bajcie). Silnik w środku liczy w liczbach zmiennoprzecinkowych.
- Formacje mają dziś sloty w skali 0-100 (`src/data/formations.js`, np. `BR 50,5`: szerokość 50, głębia 5). Przeliczenie
  na metry w układzie drużyny: `x = głębia x 1,05`, `y = szerokość x 0,68` (szablon bazowy, potem kształt z rozdz. 2.3).

### 2.2 Sektory i zgodność ze strefami potoku

Sektory 6 x 5 = 30 pól (w układzie drużyny atakującej):
- długość: 6 pasów po 17,5 m (1-2 własna tercja, 3-4 środkowa, 5-6 tercja ataku; pas 6 to głównie pole karne rywala);
- szerokość: 5 korytarzy (skrzydło 0-13,84 m, półśrodek 13,84-26, środek 26-42, półśrodek 42-54,16, skrzydło 54,16-68),
  granice skrzydeł zgodne z liniami pola karnego.

Zgodność ze strefami potoku (strefy to dziś oceny drużyny, nie miejsca na boisku):
- tercja ataku (pasy 5-6) to starcie ATT atakujących z DEF broniących, środkowa (3-4) MID z MID, własna (1-2) DEF
  atakujących z ATT broniących (pressing rywala); bramkarz to GK, stałe fragmenty SPA i SPD;
- strefy drużyny liczą się dalej co minutę (`updateZones`), bo czytają je AI trenera, raporty, `M.ledger`, wzory posiadania
  przy wyłączniku i kalibracja; w silniku akcji służą jako punkt odniesienia w testach (np. drużyna z ATT wyższym o 1 pkt
  musi mieć podobną przewagę jak dziś);
- sektor ma tabelę wartości „zagrożenia” (ile średnio daje posiadanie piłki w tym miejscu, czyli szansa gola w kolejnych
  sekundach; ogólnie znane pojęcie „expected threat”) [SZAC: od 0,005 w pasie 1 do ok. 0,25 przy polu bramkowym]. Tabelę
  dopasowujemy pomiarem z samego silnika (krok B), nie kopiujemy z cudzych źródeł.

### 2.3 Zawodnicy: pozycje bazowe i przesunięcia bloku

`cel_i` (bez losowania) to punkt, do którego zawodnik bez piłki w danej chwili dąży, nie jego natychmiastowa pozycja
(poprawka po przeglądzie ruchu, rozdz. 2.8: pierwsza wersja tego zdania mówiła „to czysta funkcja stanu”, co sugerowało
teleportację; rzeczywista pozycja to stan całkowany z ograniczonym przyspieszeniem i skrętem, rozdz. 2.8):
`cel_i = kotwica bloku + szablon_i(faza) x skala + przesunięcie do piłki + przesunięcie roli + strzałka_i`.
Prędkość maksymalna, do której dąży ruch (SZY x kondycja, `condSpeed`): sprint 6,5-8,5 m/s, trucht 3,5-4,5 m/s [SZAC].
Bez pełnej fizyki ciała i bez twardych zderzeń (miękka separacja, rozdz. 2.8).

- Szablon z formacji: dwa kształty z tych samych slotów, „przy piłce” (szerzej, dłużej) i „bez piłki” (węziej, krócej).
- Kotwica: wysokość linii obrony w układzie drużyny zależna od piłki i instrukcji „Linia obrony” [SZAC]:
  niska 20-30 m od własnej bramki, średnia 28-40 m, wysoka 36-50 m; im dalej piłka, tym wyżej w tych granicach.
- Skala w głąb (zwartość): bez piłki odległość linii obrony od linii ataku 28-35 m, przy piłce 40-55 m [SZAC].
- Szerokość: bez piłki 38-45 m, przy piłce z parametru formacji `W` i strzałek „szeroko / do środka” (`T.P.W`, `x.pi.cen`):
  45-62 m [SZAC]. Instrukcji drużyny „szerokość” dziś nie ma (decyzja z `docs/strzalki-ruchu.md`), więc liczy się `W`
  i strzałki; krok 3 Walki taktyk może dodać oś SZR.
- Przesunięcie do piłki w poprzek: bez piłki 35 % odchylenia piłki od środka, przy piłce 15 % [SZAC].
- Role: boczny obrońca przy piłce wychodzi o 8-20 m (WB 15-30 m), zależnie od nastawienia; DP zostaje przed obroną;
  napastnik „ciągnie” linię rywala (bieg na spalonym jest możliwy, krok C).
- Pressing (instrukcja „Pressing” i indywidualna „Pressing”): gdy piłka rywala jest w strefie wyzwalania (wysoki: od ok. 65 m
  od naszej bramki, średni: od ok. 50 m, niski: od ok. 35 m [SZAC]), 1-3 najbliższych zawodników idzie do piłki
  (wysoki 2-3, średni 1-2, niski 1); reszta zawęża.
- Krycie: strefowe (obrońca pilnuje swojego sektora, 30 % ciągnięcia do najbliższego rywala) albo indywidualne
  (70 % ciągnięcia do przydzielonego rywala, od strony bramki) [SZAC].
- Strzałki ruchu (`playerInstr.js` `x.pi.moves`, `arrowOf`): w fazie ataku „do przodu” +8 do +12 m, „cofnięcie” -6 do -8 m,
  „do środka” i „szeroko” 6-8 m w poprzek (skosy x0,7), nie bliżej niż 3 m od linii bocznej; bez piłki strzałka działa
  w połowie (zawodnik wraca na pozycję). Dzisiejsze efekty strzałek w liczbach drużyny (`PI.arrow`) przy włączonym
  silniku akcji stają się zbędne w tym zakresie, w którym ruch daje je sam (do sprawdzenia pomiarem w kroku B.2).
- Instrukcje indywidualne (`x.pi`: podania, drybling, strzały, dośrodkowania, odbiór, ruch, pressing) działają w decyzjach
  i rozstrzyganiu tego zawodnika (rozdz. 3.5). Jakość wykonania `q` i konflikt z planem (`refreshPI`) zostają.
- Bramkarz: przy własnej bramce 3-12 m od linii; wysoka linia obrony i gra na przedpolu (WYJ) wysuwają go dalej.
- Osłabienie: brak zawodnika to dziura w kształcie (sloty puste według `planShape`, `T.emptyIdx`), a nie kara w liczbach.
- Ruch do celu: rozdz. 2.8 (Etap 2) rozstrzyga, jak zawodnik dociera do `cel_i` zdefiniowanego wyżej (stan całkowany
  z ograniczonym przyspieszeniem i promieniem skrętu, nie czysta funkcja gotowa „od razu”, jak sugerowała wcześniejsza
  wersja tego rozdziału — poprawka po uwadze znawcy futbolu, rozdz. „Przegląd znawcy futbolu”, punkt o ruchu pod 2D).
  Prędkość maksymalna (SZY x kondycja, `condSpeed`: sprint 6,5-8,5 m/s, trucht 3,5-4,5 m/s [SZAC]) zostaje punktem wyjścia
  wzorów w rozdz. 2.8. Miękka separacja (rozdz. 2.8) zamiast zderzeń; dalej bez pełnej fizyki ciała.

### 2.4 Piłka i stan posiadania

Stan, który silnik niesie z minuty do minuty (`M.act`):
- `ball`: x, y, z (wysokość dla podań górą i dośrodkowań), właściciel albo „w locie” albo „poza grą”;
- `poss`: drużyna przy piłce, faza (`build`: rozegranie od tyłu, `prog`: przejście przez środek, `final`: tercja ataku,
  `trans`: przejście po odbiorze, 8-12 s, `dead`: piłka poza grą, wznowienie), czas od początku posiadania, liczba podań,
  kto zaczął (odbiór, wznowienie);
- `clock`: sekunda meczu w połowie (zegar 60 s na minutę gry; minuta kończy się, gdy zegar przekroczy kolejną pełną minutę,
  a trwająca akcja przechodzi do następnej minuty);
- `pos[22]`: położenie zawodników (x, y) i cel, do którego idą;
- `press`: kto teraz naciska na piłkę.

### 2.5 Akcja (rekord)

| Pole | Opis | Zapis |
|---|---|---|
| `t` | czas startu w dziesiątych sekundy od początku meczu (dogrywka do ok. 72 000) | uint32 albo uint16 na połowę |
| `d` | czas trwania w dziesiątych sekundy (podanie krótkie 8-20, długie 20-35, prowadzenie 15-40, wznowienie 100-400 [SZAC]) | uint8 albo uint16 |
| `k` | rodzaj: podanie krótkie, podanie długie, prostopadłe, dośrodkowanie, przyjęcie, prowadzenie, drybling, pojedynek w powietrzu, strzał, obrona bramkarza, odbiór, przechwyt, wybicie, faul, spalony, aut, rożny, wolny, wybicie od bramki, rzut karny, rozpoczęcie | uint8 |
| `s` | strona (0, 1) | bit |
| `a` | wykonawca: indeks zawodnika w drużynie (`T.players`) | uint8 |
| `r` | cel: odbiorca podania, rywal w pojedynku, brak | uint8 |
| `o` | skutek: udana, nieudana, przerwana faulem, poza grą, gol | uint8 |
| `x0, y0, x1, y1` | punkt startu i końca piłki (0,5 m) | 4 x uint8 |
| `f` | flagi: górą, głową, pod presją, kontra, po wznowieniu | uint8 |
| `v` | wartość pomocnicza: xG strzału (x1000) albo presja | uint16 |

Ok. 14 bajtów na akcję. Zdarzenia dziennika (`M.events`) zostają osobno, w tym samym formacie co dziś; akcja, która
daje zdarzenie (strzał, faul, rożny), ma jego indeks w polu pomocniczym, więc relacja i oś czasu się łączą.

### 2.6 Oś czasu: klatki kluczowe i interpolacja

- Klatka kluczowa powstaje na starcie i końcu każdej akcji z piłką (podanie, przyjęcie, strzał, odbiór, wznowienie):
  piłka (x, y, z), właściciel, położenie 22 zawodników. W przerwach w grze (aut, rożny, kontuzja, VAR, gol) jedna klatka
  na wznowienie i jedna na ustawienie.
- Przy ok. 2000 akcjach daje to ok. 4000 klatek na mecz, czyli średnio co 1,4 s gry [SZAC]; w szybkiej wymianie podań
  co 0,5-1 s, w spokojnym rozegraniu co 1,5-3 s.
- Renderer interpoluje między klatkami: zawodnicy liniowo (z wygładzeniem), piłka po prostej, a przy podaniu górą
  po paraboli (z). Prowadzona piłka „klei się” do nogi zawodnika z wyprzedzeniem 1 m w kierunku ruchu.
- Zasada podziału: silnik produkuje oś czasu (`M.tl`), renderer tylko czyta i rysuje. Renderer nie losuje, nie zmienia stanu
  meczu i nie importuje silnika (poza czystymi funkcjami geometrii z `pitch.js`).

### 2.7 Format zapisu i wpływ na zapis gry

- W pamięci w trakcie meczu: `M.tl = { v: 1, acts: Uint8Array (14 B na akcję), frames: Uint8Array (2 + 44 B na klatkę),
  idx: [początek minuty] }`. Rozmiar [SZAC]: akcje ok. 28 KB, klatki ok. 180 KB, razem ok. 0,2 MB na mecz. Dziennik zdarzeń
  dziś ok. 55 KB w JSON [POM].
- Wersja formatu `v` i wersja silnika w nagłówku: odtwarzanie starszej osi przez nowszy renderer musi być możliwe albo jawnie
  odrzucone.
- Klatki z pozycjami można pominąć i policzyć od nowa z akcji **tylko odtwarzając całą symulację ruchu od początku minuty**
  (stan całkowany, rozdz. 2.8, nie czysta funkcja „na żądanie” — poprawka po przeglądzie ruchu), czyli ten sam koszt
  obliczeń co raz, a nie darmowe odtworzenie z samego wzoru. Jeśli kiedyś zabraknie pamięci, oś to same akcje (ok. 28 KB)
  plus ponowne przeliczenie ruchu po stronie odtwarzającej (ten sam determinizm co replay z rozdz. 7 pytanie 4c).
- Zapis gry (save): pełnej osi nie zapisujemy. Mecz w trakcie nie trafia dziś do zapisu, więc nic się nie zmienia.
  Opcje do decyzji właściciela (rozdz. 7, pytanie 4): (a) nic; (b) skróty goli ostatniego meczu gracza, ok. 10 s i do
  8 akcji przed każdym golem z klatkami, ok. 0,5 KB na gol, do 3 KB na mecz [SZAC]; (c) pełna powtórka ostatniego meczu
  przez ponowne przeliczenie: ziarno meczu (`S.liveSalt`), wersja silnika i lista decyzji gracza z minutami (zmiany,
  taktyka, okrzyki, odprawy), ok. 1-2 KB [SZAC]; działa tylko w tej samej wersji gry.

### 2.8 Ruch zawodnika: stan całkowany, przyspieszenie i promień skrętu (Etap 2, Nov 30, 2026)

Ten rozdział rozstrzyga niespójność, którą zgłosił znawca futbolu (rozdz. „Przegląd znawcy futbolu”, punkt o ruchu pod
2D): pozycja zawodnika bez piłki nie jest liczona „od razu” z gotowego wzoru za każdym razem, gdy jest potrzebna
(jak brzmiała pierwsza wersja rozdz. 2.3), tylko jest **stanem całkowanym krok po kroku od początku minuty, deterministycznie**
(ten sam stan początkowy i ziarno dają ten sam przebieg, bo tak działa reszta silnika — rozdz. 2.7, 3.9). `cel_i` z rozdz. 2.3
(kotwica bloku + szablon fazy + przesunięcia) zostaje, ale jako **punkt, do którego zawodnik aktualnie dąży**, nie jako
jego natychmiastowa pozycja.

Pomysł ograniczonego przyspieszenia i skrętu jest inspirowany ogólną obserwacją silnika FM2005 w Ghidrze (ruch zawodnika
nie jest teleportacją ani skokiem prędkości, tylko ma bezwładność) — bez przejmowania kodu ani stałych FM2005 (decyzja
właściciela Nov 30, 2026, dziennik). Sam wzór czasu dotarcia do celu to standardowa kinematyka ruchu jednostajnie
przyspieszonego (szkolna fizyka, nie coś specyficznego dla FM2005).

- **Krok całkowania**: 0,2 s, czyli 5 kroków na sekundę gry [SZAC; w widełkach znawcy 0,1-0,25 s, 0,2 wybrane jako
  kompromis dokładność/koszt obliczeń, patrz niżej]. Co krok: policz kierunek i odległość do `cel_i`, ogranicz
  przyspieszeniem i promieniem skrętu (niżej), scałkuj nową pozycję i prędkość.
- **Prędkość maksymalna** `v_max` (bez zmian względem rozdz. 2.3, tu doprecyzowana wzorem): sprint
  `v_s = clamp(6,5 + (SZY_ef - 10) / 10, 6,5, 8,5) x condSpeed`, trucht (pozycjonowanie bez presji czasu)
  `v_t = clamp(3,5 + (SZY_ef - 10) / 10 x 0,5, 3,5, 4,5) x condSpeed` [SZAC]. Który z dwóch biegów zawodnik wybiera,
  zależy od pilności celu (odległość i czas do zdarzenia, np. lot podania, powrót po stracie) — decyzja silnika akcji
  (rozdz. 3.2, 3.5), nie część modelu kinematyki.
- **Przyspieszenie** `a_max = clamp(3,0 + (SIL_ef + WYT_ef - 20) / 20 x 1,5, 2,5, 4,5)` m/s² [SZAC], wzdłuż kierunku ruchu
  (podłużne — rozpędzanie i hamowanie). Hamowanie (do zera albo przed zmianą kierunku) 1,5 raza szybsze niż rozpędzanie
  [SZAC: łatwiej się zatrzymać niż przyspieszyć].
- **Promień skrętu** (ograniczony skręt, inspiracja jak wyżej): maksymalna zmiana kierunku na sekundę maleje z prędkością,
  `ω_max(v) = ω0 / (1 + v / v_ref)` [SZAC: `ω0 = 180°/s` przy staniu w miejscu (obrót bez biegu), `v_ref = 4 m/s`]: przy
  `v = 0` zawodnik obraca się swobodnie (pivot), przy pełnym sprincie (`v ≈ 8 m/s`) skręca ok. 60°/s. To osobne
  ograniczenie od `a_max` (boczne, nie podłużne) — zawodnik nie może jednocześnie przyspieszać do przodu i skręcać
  dowolnie ostro: ostry zwrot przy pełnej prędkości wymaga najpierw wytracenia prędkości (naturalny łuk, nie zawracanie
  w miejscu). Krok 0 (implementacja) musi rozpisać dokładny wzór kroku całkowania (jak `a_max` i `ω_max` działają razem
  w jednym kroku 0,2 s, kiedy zawodnik hamuje zamiast skręcać, co przy przeregulowaniu celu) — to zapisujemy tu jako
  wymaganie projektowe, dopracowanie konkretnego algorytmu całkowania zostaje do kodu (QA sprawdzi zgodność z tym opisem).
- **Czas dotarcia do celu** `t(d, v0)` (szacunek do decyzji — presja, pressing, przechwyt, pozycja w czasie lotu podania,
  kontrola boiska rozdz. 2.9 — nie model samego ruchu krok po kroku, który ma pełny wektor prędkości i ograniczenie
  skrętu z wyżej; `t(d, v0)` celowo upraszcza do ruchu po prostej, żeby był tani i deterministyczny w jednym rzucie
  oka, nie iteracyjny): standardowy wzór ruchu jednostajnie przyspieszonego, `v0` to **rzut obecnej prędkości na
  kierunek do celu**, przycięty do `[0, v_max]` (ruch w bok albo do tyłu względem celu liczy się jako `v0 = 0`, czyli
  zawodnik zaczyna rozpędzanie od zera — to zawyża oszacowanie czasu przy ostrych zwrotach, co jest bezpieczniejszym
  błędem niż zaniżenie, bo nie przecenia zdolności zawodnika do przechwytu). Dystans rozpędzania do `v_max`:
  `dA = max(0, (v_max² - v0²) / (2 a_max))`. Jeśli `d ≤ 0`: `t = 0`. Inaczej, jeśli `d ≤ dA`:
  `t = (-v0 + √(v0² + 2 a_max d)) / a_max` (cały dystans w fazie rozpędzania). Inaczej:
  `t = (v_max - v0) / a_max + (d - dA) / v_max` (rozpędzenie, potem stały bieg). Przy `v0 = v_max` wzór upraszcza się
  do `t = d / v_max`, jak w pierwszej wersji rozdz. 2.3. Wymaga `v_max > 0` i `a_max > 0` (zawsze prawdziwe z granic
  wyżej, więc bez dzielenia przez zero).
- **Opóźnienie reakcji** (uwaga znawcy): zanim zawodnik zacznie reagować na nowe zdarzenie (podanie w locie, zmiana
  pressingu rywala), upływa `reakcja = clamp(0,5 - 0,2 x (DEC_ef + PRA_ef - 20) / 20, 0,25, 0,55)` s [SZAC; szybszy
  myśleniem i czytaniem gry zawodnik reaguje szybciej]. Dotyczy tylko momentu, w którym pojawia się NOWY cel (nowe
  zdarzenie): zawodnik, który już dąży do celu wybranego wcześniej, nie płaci tego opóźnienia drugi raz przy każdym
  zapytaniu o czas dotarcia — reakcja to jednorazowy narzut przy zmianie celu, zapisany w stanie zawodnika (rozdz. 2.4),
  nie w samym wzorze `t(d, v0)`.
- **Miękka separacja**: część stanu całkowanego (nie osobna warstwa tylko do rysowania — to by wymagało dwóch
  równoległych źródeł prawdy o pozycji, czego unikamy, rozdz. 2.6 „renderer tylko czyta”). W promieniu 1 m [SZAC]
  działa ograniczone z góry odpychanie (nie `1/d`, żeby uniknąć osobliwości przy dokładnie tej samej pozycji: siła
  rośnie liniowo od 0 przy 1 m do stałego maksimum przy odległości 0), dodawane do kierunku ruchu przed ograniczeniem
  przyspieszeniem i skrętem z wyżej — więc separacja jest mała i nie psuje determinizmu ani presji/kontroli boiska,
  tylko nieznacznie koryguje tor, gdy dwóch zawodników dąży w to samo miejsce.
- **Ruch w locie podania** (uwaga znawcy): przez cały czas lotu piłki (`d` z rozdz. 2.5) odbiorca i najbliższy obrońca
  nadal poruszają się tym samym modelem kinematyki w stronę przewidzianego punktu przyjęcia (nie czekają w miejscu).
  Jeśli obrońca dotarłby tam wcześniej niż piłka (jego `t(d, v0)` do punktu przyjęcia krótszy niż pozostały czas lotu),
  podanie może zostać przechwycone — to tylko dane wejściowe do rozstrzygnięcia z rozdz. 3.3, nie nowy mechanizm szans.
  [Do uszczegółowienia w kroku B.1/B.2, zgłoszone w przeglądzie ruchu: sam punkt przyjęcia to uproszczenie — pełniejsza
  wersja powinna sprawdzać też pośrednie punkty na torze piłki, nie tylko jej koniec, żeby złapać przechwyt w połowie
  lotu, nie tylko na mecie.]
- **Blok jako bryła** (uwaga znawcy): linia obrony dąży do tego, żeby trzymać się razem — różnica głębokości (współrzędna
  wzdłuż boiska) między `cel_i` zawodników obrony w normalnej grze do 1-3 m [SZAC], jako **miękki cel kształtu** (rozdz. 2.3),
  nie twarda korekta już scałkowanej pozycji (twarda korekta byłaby teleportacją, sprzeczną z rozdz. 2.8 — zawodnik,
  który się spóźnia, zostaje z tyłu, aż dobiegnie), poza wyjątkami z ról i strzałek ruchu (rozdz. 2.3); asekuracja:
  najbliższy wolny obrońca częściowo kryje przestrzeń za wychodzącym kolegą; zawężanie: bok dalej od piłki ciągnie do
  środka mocniej niż dziś (35 % zamiast 15 % przesunięcia z rozdz. 2.3, nawet przy piłce, gdy zawodnik jest po stronie
  przeciwnej do niej) [SZAC]. Spalony (krok C) liczy się zawsze z rzeczywistych (scałkowanych) pozycji w chwili podania,
  piłki i przedostatniego obrońcy, w kierunku ataku drużyny z piłką — nie z nominalnej „wysokości linii” z rozdz. 2.3.
- **Bramkarz**: cel pozycji bez zmian względem rozdz. 2.3 (na dwusiecznej kąta bramki, 3-12 m od linii), ten sam model
  kinematyki, ale z wyższym `ω0` (obraca się w miejscu szybciej niż zawodnik z pola) i niższym `v_max` (nie sprintuje
  jak napastnik) [SZAC].
- **Koszt obliczeń** (rozdz. 3.7): krok 0,2 s, mecz ok. 95 minut = 5700 s, czyli ok. **28 500 kroków całkowania na mecz
  na zawodnika** w ciągłym ruchu (poprawka: pierwsza wersja tego wyliczenia miała błąd rachunkowy, dawała 475 —
  znaleziony w przeglądzie ruchu, rozdz. „Przegląd ruchu i kontroli boiska”). Dla 22 zawodników to do ok. 627 000
  kroków-zawodnik na mecz, zanim doliczyć separację i zapytania `kontrola()` z rozdz. 2.9. To **realne ryzyko budżetu**
  z rozdz. 3.7 (2 ms na minutę na telefonie), nie formalność: krok 0 musi to zmierzyć jako pierwszą rzecz, zanim
  powstanie reszta silnika akcji, i jeśli zabraknie budżetu, rozważyć dłuższy krok całkowania (np. 0,3-0,5 s) albo
  pomijanie kroku dla zawodników, których cel się nie zmienił o więcej niż np. 0,5 m od ostatniego kroku (zamiast
  założenia, że tak jest zawsze, jak błędnie sugerowała poprzednia wersja tego zdania).

### 2.9 Kontrola boiska: czas dotarcia i mapa wpływu drużyny (Etap 2, Nov 30, 2026)

Cel: liczbowa odpowiedź na „czyj jest ten kawałek boiska w tej chwili” — do oceny, czy linia podania jest bezpieczna,
do wyboru celu pressingu (kto z drużyny najszybciej dobiegnie do piłki albo do rywala) i w przyszłości do kalibracji
tabeli zagrożenia sektorów (rozdz. 2.2).

Metoda to ogólnie znana w analityce piłkarskiej technika „kontroli przestrzeni” przez czas dotarcia (publiczne źródło
spoza FM2005, np. opisywana w pracach o „expected possession value” i „space control”; nie pochodzi z dekompilacji),
dopasowana do wzoru czasu dotarcia z rozdz. 2.8:

- Dla punktu zapytania `q` (środek linii podania, przewidziany punkt przyjęcia, cel pressingu) policz dla każdego
  zawodnika `i`: `t_i(q) = reakcja_i + t(d_i, v0_i)`, gdzie `d_i` to odległość od obecnej pozycji zawodnika do `q`,
  `v0_i` jego obecna prędkość w stronę `q` (rozdz. 2.8).
- `tA = min_i t_i` drużyny A (najszybszy zawodnik A do punktu `q`), `tB` analogicznie dla B.
- Kontrola drużyny A w punkcie `q`: `kontrola(q) = sig((tB - tA) / skala)` [SZAC: `skala = 0,7 s`, ten sam kształt
  funkcji `sig()`, co gdzie indziej w silniku]: 0,5, gdy obie drużyny dobiegają jednakowo szybko, blisko 1, gdy A
  wyraźnie bliżej, blisko 0, gdy bliżej B.
- **Zapytania na żądanie, nie pełna siatka całego boiska**: `kontrola(q)` liczymy tylko w punktach potrzebnych akurat
  do decyzji (kandydaci podania z rozdz. 3.2, przewidziany punkt przyjęcia, cel pressingu), z odfiltrowaniem zawodników
  dalej niż 30 m od `q` po kwadracie odległości (rozdz. 3.7, zasada „tylko najbliżsi kandydaci”) — zwykle 3-6 zawodników
  na drużynę zamiast 11. **Pusty zbiór** (żaden zawodnik drużyny w 30 m od `q`, np. długie podanie w wolną przestrzeń):
  rozszerz promień do znalezienia co najmniej jednego zawodnika z każdej drużyny (zawsze istnieje, bo drużyna ma 11
  zawodników na całym boisku — 105 x 68 m), nie zostawiaj `tA`/`tB` bez wartości. To świadoma różnica wobec analizy
  silnika FM2005 w Ghidrze (tam zaobserwowano stałą siatkę stref boiska, ok. 12 x 18 pól, liczoną co klatkę): nasz
  silnik ma budżet na telefon ok. 2 ms na minutę (rozdz. 3.7), więc liczymy tylko to, co akurat decyduje o konkretnej
  akcji, nie całą mapę boiska. Jeśli krok E (podgląd 2D) będzie kiedyś potrzebował pełnej mapy do rysowania, dorobimy
  osobną, tańszą siatkę tylko dla tego widoku, bez wpływu na wynik meczu (zasada z rozdz. 2.6: renderer tylko czyta).
- **Użycie przy podaniu** (rozdz. 3.2, 3.3) — pierwsza wersja, do uszczegółowienia w kroku B.1/B.2 (uwaga z przeglądu
  ruchu: sam punkt przyjęcia to za mało, bo obrońca może przechwycić piłkę w połowie lotu, nie tylko na mecie): licz
  `kontrola(q)` w kilku punktach `q` wzdłuż prostej od nadawcy do przewidzianego punktu przyjęcia (np. co 25 % drogi),
  nie tylko w punkcie końcowym; opcja „podanie” dostaje dodatkowe `ryzyko` proporcjonalne do `max(0, 0,5 - kontrola(q))`
  w najgorszym (najniższym) z tych punktów, zamiast dzisiejszego binarnego „zasłonięta linia (+0,8)” z rozdz. 3.3 —
  ten sam wpis w tabeli, dokładniejsza liczba. Pełne porównanie `t_i(q)` obrońcy z czasem lotu piłki do tego samego
  punktu (rozdz. 2.8 „Ruch w locie podania”) zostaje osobnym, dokładniejszym sprawdzeniem w samym rozstrzygnięciu
  (rozdz. 3.3), nie częścią `kontrola(q)` — `kontrola(q)` ocenia ryzyko przed wyborem opcji (rozdz. 3.2), rozstrzygnięcie
  decyduje, co faktycznie się stanie.
- **Cel pressingu** (rozdz. 2.3 „Pressing”): spośród 1-3 wyznaczonych naciskających zawodników drużyny broniącej (liczba
  i strefa wyzwalania z rozdz. 2.3), do piłki (albo do przewidzianego miejsca jej przyjęcia) biegnie ten, którego
  indywidualny czas dotarcia `t_i(q)` jest najmniejszy spośród kandydatów danej drużyny — nie porównanie drużyn
  (`tA`/`tB` z `kontrola(q)` wyżej służy tylko do oceny ryzyka podania, nie do wyboru KTÓRY konkretny obrońca naciska).
  Reszta wyznaczonych naciskających zawęża zgodnie z rolą (rozdz. 2.3), nie wszyscy biegną do tego samego punktu.
- **Poza zakresem Etapu 2** (do decyzji przy krokach C/D, nie teraz): pełna siatka całego boiska, historia kontroli
  w czasie (dziś: tylko stan chwilowy), kontrola z przewidywaniem ruchu piłki (dziś: `q` to punkt stały, nie poruszający
  się cel).

**Testy i kalibracja (do kroku 0 i B.1):**
- Własności modelu do testu jednostkowego, bez zależności od reszty silnika: `t(d, v0)` rośnie monotonicznie z `d` i
  maleje z `v0` do granicy `v_max`; przy `v0 = v_max` upraszcza się do `d / v_max`; `ω_max(v)` maleje wraz z `v` i nigdy
  nie przekracza `ω0`; `kontrola(q) = 0,5`, gdy `tA = tB`, i mieści się w (0, 1).
- Pomiar kosztu: `tools/akcje-kalibracja.mjs` (krok 0) dostaje licznik kroków całkowania i zapytań `kontrola()` na mecz,
  razem z czasem, żeby pilnować budżetu z rozdz. 3.7 od samego początku, zanim powstanie reszta silnika akcji.

## 3. Silnik akcji

### 3.1 Pętla minuty

Przy włączonym wyłączniku mecz gracza dostaje własną listę faz (`M.phases`; bez wyłącznika dzisiejsza `PHASES`, bit w bit):
`teams` (bez zmian), `actions` (nowa: ciąg akcji przez 60 s zegara), `fouls-other` (kartki inne, ławka, sztab), `ownGoal`
(do czasu, aż samobój wyniknie z akcji), `injuries` (bez zmian), `momentum` (z `T.threat` z akcji).

W fazie `actions`:
1. Do końca minuty: wybierz wykonawcę (zawodnik przy piłce albo strona wznowienia).
2. Policz pozycje bez piłki na chwilę startu akcji (rozdz. 2.3) i presję na piłce (rozdz. 3.2).
3. Decyzja zawodnika (rozdz. 3.2), rozstrzygnięcie (rozdz. 3.3), skutki: nowe położenie piłki, zmiana posiadania,
   zdarzenie do dziennika (podanie, strzał przez `shot()`, rożny, faul przez dzisiejsze funkcje kartek), klatki osi.
4. Zegar += czas akcji. Przerwy w grze (aut ok. 12-20 s, wybicie od bramki 20-30 s, rożny 25-40 s, wolny 20-45 s, gol 50-70 s,
   kontuzja i VAR wg zdarzenia) [SZAC] zjadają czas tak, że piłka jest w grze ok. 55-60 minut na mecz.
5. Akcje AI trenera, zmiany i okrzyki działają między minutami, jak dziś (gracz też zmienia między minutami).

### 3.2 Decyzja zawodnika

Opcje (tylko sensowne w danym miejscu, najwyżej ok. 10 na decyzję):

| Opcja | Kiedy | Kandydaci |
|---|---|---|
| podanie krótkie | zawsze | do 6 najbliższych partnerów w 25 m |
| podanie długie, zmiana strony, prostopadłe | partner dalej niż 20 m albo bieg za linię obrony | do 3 celów, w tym punkt przed biegnącym |
| dośrodkowanie | skrzydło w tercji ataku | punkt w polu karnym (bliższy, dalszy słupek, wycofanie) |
| prowadzenie | wolne pole przed zawodnikiem (brak rywala w 4 m) | 5-10 m w kierunku bramki albo w bok |
| drybling | rywal w 3 m przed zawodnikiem | minięcie najbliższego rywala |
| strzał | do ok. 30 m od bramki | jeden (miejsce, kąt, presja) |
| osłona, przytrzymanie | pod presją, wolne tempo, gra na czas | czekanie na wsparcie |
| wybicie | obrońca pod presją we własnej tercji | daleko do przodu albo na aut |

Użyteczność opcji: `U = zysk x p - ryzyko x (1 - p) + styl`, gdzie `zysk` to przyrost wartości zagrożenia sektora
(rozdz. 2.2; strzał: xG), `p` to szansa powodzenia z rozdz. 3.3 (szacowana przez zawodnika, z błędem zależnym od DEC i WIZ),
`ryzyko` to wartość zagrożenia rywala w miejscu straty, `styl` to premie z taktyki i instrukcji (rozdz. 3.5).

Wybór: losowanie z wagami `e^(U / tau)` (softmax). `tau` (rozrzut decyzji) [SZAC]: `tau = tau0 x (1,4 - 0,04 x DEC_ef)`,
pod presją `x (1 + 0,5 x presja x (1 - OPA_ef / 20))`. Dobry decydent częściej wybiera najlepszą opcję, nerwowy pod presją
częściej się myli. Tak samo dla gracza i AI.

Presja na zawodniku przy piłce: `presja = suma po rywalach w 6 m z (1 - odległość / 6) x jakość` (jakość z PRA, SZY, ODB
rywala i jego instrukcji pressingu), w granicach 0-2 [SZAC]. Presja skraca czas decyzji (mniej opcji, krótsze akcje),
obniża celność i przyjęcie, podnosi ryzyko straty. Z rywali w pobliżu liczy się też zasłonięcie linii podania (rywal
bliżej niż 2 m od linii piłki).

Stan meczu (zachowanie, nie liczby wyniku): prowadzący od 65. minuty i przy 2+ golach gra bezpieczniej (mniejsza premia
za ryzykowne podania, mniej ludzi przed piłką), przegrywający ryzykuje (więcej zawodników w polu karnym, więcej strzałów
z dystansu). Siłę tych zachowań bierzemy z dzisiejszych liczb (`BAL.gs`, `SAT`, głód goli `teamHunger`) i kalibrujemy
tak, żeby ogon wyników (6+ goli) został jak dziś.

### 3.3 Rozstrzyganie: szanse z atrybutów

Atrybut efektywny zawodnika w tej minucie (to samo, co dziś w strefach, `teams.js` `eff`):
`A_ef = x.mxPos x atrybut + x.base + suma x.live` (pozycja ze slotu, stan sprzed meczu i dyspozycja dnia, kondycja
i zaangażowanie w meczu). Dzięki temu wszystkie wpisy etapów slot, player i live potoku działają w akcjach bez zmian.

Wzór ogólny: `p = sig(b_k + c x (S_atak - S_obrona) - trudność + kanały)`, `S` to średnia ważona atrybutów efektywnych.
Wagi [SZAC]:

| Akcja | Wykonawca | Rywal | Trudność |
|---|---|---|---|
| podanie krótkie | POD 0,5, TEC 0,2, DEC 0,15, OPA 0,15 | najbliższy linii: UST 0,6, SZY 0,2, DEC 0,2 | długość (0,25 na 10 m), zasłonięta linia (+0,8), presja na podającym (+0,6 x presja) |
| podanie długie, prostopadłe | POD 0,4, WIZ 0,35, TEC 0,25 | UST 0,5, SZY 0,3, SKO 0,2 | długość, wysokość linii rywala, bramkarz na przedpolu (WYJ) |
| przyjęcie | TEC 0,6, ZWI 0,2, OPA 0,2 | naciskający: PRA 0,3, SZY 0,3, AGR 0,2, ODB 0,2 | presja na odbiorcy, piłka górą, murawa |
| prowadzenie | TEC 0,4, SZY 0,4, ZWI 0,2 | najbliższy: SZY 0,6, UST 0,4 | odległość rywala |
| drybling | DRY 0,45, ZWI 0,2, SZY 0,2, TEC 0,15 | ODB 0,4, UST 0,2, SZY 0,2, SIL 0,2 | kąt, asekuracja drugiego obrońcy |
| dośrodkowanie | DOS 0,7, TEC 0,15, WIZ 0,15 | blokujący: UST 0,6, SZY 0,4 | presja, odległość |
| pojedynek w powietrzu | GLO 0,4, SKO 0,4, SIL 0,2 | to samo + UST 0,2 | bramkarz wychodzi (WYJ, CHW) |
| odbiór, wślizg | ODB 0,5, UST 0,2, SIL 0,2, SZY 0,1 | prowadzący: DRY 0,4, TEC 0,3, SIL 0,3 | kierunek (od tyłu: faul częściej) |
| przechwyt | UST 0,5, DEC 0,2, SZY 0,2, PRA 0,1 | podający (patrz podanie) | |
| bieg za linię (spalony, krok C) | RUC 0,6, DEC 0,4 | linia obrony: UST, DEC | wysokość linii, pułapka ofsajdowa |
| strzał | miejsce: xG z odległości, kąta, części ciała, presji, rodzaju podania (prostopadłe, wycofanie, dośrodkowanie) | | |

Strzał idzie do dzisiejszego `shot()`: szansa gola nadal z wykończenia (WYK, OPA, TEC, `finishing`) wobec bramkarza
(`T.zones.GK`, `kFin`), więc skuteczność strzelców i bramkarzy działa jak dziś. Zmienia się tylko źródło xG (miejsce
zamiast tabeli) i wybór strzelca oraz asystenta (z przebiegu, nie z wagi pozycji; `shot()` dostaje wymuszonego asystenta,
tak jak dziś przyjmuje wymuszonego strzelca).

Czułość na siłę [SZAC]: dziś na 1 pkt różnicy `delta` log szansy strzału rośnie o ok. 0,05 (powstanie akcji) + ok. 0,08
(przełamanie przy p ok. 0,46), razem ok. 0,13, a wykończenie dokłada 0,05 na punkt różnicy strzelec-bramkarz. Posiadanie
kończące się strzałem to ok. 3-5 rozstrzygnięć; przy `p` ok. 0,7 każde dokłada `c x 0,3` do pochodnej, więc `c` ok. 0,10-0,12
na punkt daje tę samą czułość. To punkt startu kalibracji, nie wynik.

### 3.4 Rejestr modyfikatorów w akcjach (istniejące kanały)

| Kanał potoku | Gdzie działa dziś | W silniku akcji |
|---|---|---|
| etap attr (`zoneRatings`) | strefy | strefy dalej (AI, raporty, kalibracja); akcje czytają atrybuty wprost |
| etap slot `pos`, `err` | skuteczność i błędy poza pozycją | `x.mxPos` w `A_ef`; `x.mxErr` podnosi ryzyko straty przy wyprowadzeniu (dzisiejszy `defError` staje się zwykłą stratą) |
| etap player `pts` (stan, dyspozycja dnia, stawka x WAZ, trening, autorytet) | `x.base` | `x.base` w `A_ef` |
| etap live (zaangażowanie, kondycja) | `x.live` | `x.live` w `A_ef`; kondycja także w prędkości biegu (`condSpeed`) |
| etap team `zone.field` (spójność, kilku z bólem) | odejmowane od stref | dodawane do `A_ef` każdego zawodnika drużyny; spójność dodatkowo w trafności podań do biegu |
| etap team `zone.field` (osłabienie) | -0,9 na brakującego | neutralny przy włączonym silniku akcji (brak zawodnika widać na boisku; podwójna kara byłaby błędem) |
| `cap` (kapitan przy stawce) | posiadanie, straty podań, faule, kartki | straty podań, faule w pojedynkach, kartki |
| `hunger` (głód goli) | nasycenie przy prowadzeniu | zachowanie w decyzjach przy prowadzeniu |
| matchup `act.*` (rodzaje akcji) | losowanie rodzaju | premie stylu w decyzjach (dośrodkowanie, kontra, strzał z dystansu); docelowo cechy taktyki z kroku 3 |
| matchup `brk` (kontry) | przełamanie | przy włączonym silniku akcji kontry mają wynikać z gry (pressing na krótkie podania przy słabej technice, wysoka linia na szybkich); wpis zostaje do porównań, w akcjach wyłączony po kroku C |
| match `passAcc` (murawa) | celność podań | trudność podania i przyjęcia |
| match `brk` wg rodzaju, `dys` | przełamanie, strzały z dystansu | trudność dryblingu i strzałów z dystansu |
| match `conv` (pogoda) | szansa gola | bez zmian w `shot()` |
| match `act` (pogoda, derby) | częstość akcji | tempo (czas decyzji, długość wznowień) |
| match `foul`, `card`, `red`, `pen`, `penCard`, `tacCard` (sędzia, ranga, derby, murawa) | częstości fauli i kartek | szansa faulu w pojedynku i kartki (krok D) |
| match `fat`, `inj` | zmęczenie, urazy | bez zmian |
| match `hfa`, `home` (teren) | posiadanie, szansa akcji, kartki | mała premia do `A_ef` gospodarza i do pewności decyzji, kartki jak dziś; skala z kalibracji (cel: gospodarze ok. 43 %) |

Nowe wpisy rejestru dla akcji (gdy potrzebne) dostają `when: 'action'` i nowy kanał (np. `pass`, `duel`, `press`);
zasada z `docs/walka-taktyk.md` rozdz. 4 zostaje: jeden wpis w rejestrze, wyłącznik, zakres, opis.

### 3.5 Taktyka w akcjach

| Ustawienie | Mechanizm w akcjach |
|---|---|
| Formacja | szablony pozycji z piłką i bez; kto jest blisko kogo (pojedynki wynikają z ustawienia, np. BP na BO) |
| Nastawienie | liczba zawodników przed piłką, wyjścia bocznych obrońców, premia za ryzyko w decyzjach |
| Podania krótkie / długie | rozkład długości podań w decyzjach, cierpliwość (osłona zamiast podania do przodu) |
| Pressing | strefa wyzwalania, liczba naciskających, intensywność (zmęczenie jak dziś `fatMul`) |
| Linia obrony | wysokość kotwicy bloku, miejsce za plecami, pułapka ofsajdowa (krok C) |
| Krycie | strefowe albo indywidualne (rozdz. 2.3), skutek przy rożnych (krok D) |
| Tempo | czas decyzji i premia za grę do przodu; wolne: dłuższe posiadania, szybkie: więcej strat |
| Kontratak | po odbiorze faza przejścia z premią za szybkie podanie do przodu i biegi za linię |
| Agresja w odbiorze | częstość prób odbioru, siła odbioru, ryzyko faulu i kartki |
| Gra na czas | dłuższe wznowienia przy prowadzeniu, kartki jak dziś |
| Instrukcje indywidualne | premie w decyzjach tego zawodnika (podania, drybling, strzały, dośrodkowania), odbiór, pressing, ruch; jakość `q` mnoży zysk, konflikt z planem jak dziś |
| Strzałki ruchu | przesunięcie celu zawodnika (rozdz. 2.3): kto jest wolny, kto wbiega w pole karne |
| Szerokość | `W` formacji i strzałki; oś SZR po kroku 3 |

Ważne: dzisiejsze efekty instrukcji w liczbach drużyny (`tacticParams`, np. `pActMul`, `D`, `counterVulnMul`) w silniku akcji
nie mogą działać drugi raz obok mechanizmu z tabeli. Przy włączonym silniku akcji każdy efekt ma jedno źródło: albo
mechanizm akcji, albo (na czas przejściowy) dzisiejsza liczba. Lista „źródło efektu” to część każdego kroku.

### 3.6 Ile akcji na minutę

Cele na mecz (obie drużyny) [SZAC, do potwierdzenia przez znawcę]:
- podania 850-1100 (dziś w grze 847 [POM]; właściciel podał ok. 900-1200); celność 75-85 %;
- posiadań ok. 180-240 (po ok. 90-120 na drużynę), średnio 4-5 podań na posiadanie;
- prowadzenia i dryblingi ok. 250-350, pojedynki (odbiory, w powietrzu) ok. 150-200;
- strzały ok. 24-26 (dziś 24,0), rożne ok. 9-10, spalone ok. 4-5, faule ok. 25-28, żółte ok. 4;
- razem ok. 1800-2200 akcji, czyli ok. 20 na minutę meczu (ok. 1 akcja na 2-3 s gry przy piłce w grze 55-60 minut).

### 3.7 Koszt obliczeń na telefonie

- Dziś: 6,5 ms na cały mecz (Node na tym komputerze [POM]); telefon średniej klasy [SZAC] 3-5 razy wolniej, czyli 20-35 ms.
- Budżet silnika akcji [SZAC]: PC do 50 ms na mecz (0,5 ms na minutę), telefon do 200 ms na mecz (2 ms na minutę).
  Na akcję ok. 25 µs na PC przy 2000 akcjach.
- Szacunek kosztu akcji: decyzja do 10 opcji x sprawdzenie linii względem 11 rywali (ok. 2-3 µs), pozycje 22 zawodników
  (ok. 1 µs), rozstrzygnięcie i zapis (ok. 1 µs): ok. 5-10 µs na PC, czyli 10-20 ms na mecz na PC i 40-80 ms na telefonie [SZAC].
- Techniki: tablice typowane, szablony formacji w metrach liczone raz na zmianę taktyki, kwadraty odległości bez pierwiastka,
  tylko najbliżsi kandydaci, tabela zagrożenia jako tablica 30 liczb, brak tworzenia obiektów w pętli, zdarzenia podań nadal
  zbiorczo (`count`) jak dziś.
- Liczenie w tle i odtwarzanie: na ekranie minuta trwa 1 s (x1), więc silnik liczy minutę na żądanie (jak dziś `tick`)
  i ma 500 razy zapasu. Liczenia z wyprzedzeniem całego meczu nie robimy, bo gracz zmienia taktykę między minutami
  (wyliczona przyszłość byłaby nieważna). Przyszły widok 2D odtwarza minutę już policzoną, a następną liczy w tle
  (jedna minuta do przodu; zmiana gracza działa od następnej niepoliczonej minuty, jak dziś). „Pokaż wynik od razu”:
  cały mecz ok. 0,2 s na telefonie. Web Worker niepotrzebny na start.
- Pomiar: `npm run perf` nie obejmuje meczu gracza; nowe narzędzie mierzy mecz z włączonym silnikiem akcji (rozdz. 5, krok 0)
  i pilnuje budżetu.

### 3.8 Zdarzenia, statystyki, AI trenera, relacja

- Silnik akcji wypisuje do `M.events` te same rodzaje zdarzeń co dziś (`pass`, `passFail` zbiorczo na minutę, strzały z `kind`
  POZ, SKR, KON, DYS, SP, FK, PEN, `tackle`, `interception`, `clearance`, `corner`, `offside`, `foul` ...), więc
  `statsFromEvents`, AI trenera (`coach.js` `observe`), relacja, studio, analiza pomeczowa i raporty działają bez zmian.
- `kind` strzału wynika z przebiegu: po dośrodkowaniu SKR, w fazie przejścia KON, z ponad 20 m DYS, po wznowieniu SP albo FK,
  inaczej POZ.
- Relacja: na start jak dziś. Zdania z akcji przy groźnych sytuacjach („Kowalski mija Nowaka i wycofuje do ...”) to osobna
  decyzja (rozdz. 7, pytanie 8).

### 3.9 Losowość i powtarzalność

- Silnik akcji ma własny strumień `new Rng(seed + ':akcje')`; dzisiejszy `M.rng` zostaje dla faz, które się nie zmieniają.
  Dzięki temu porównanie „ten sam mecz z wyłącznikiem i bez” ma te same faule, urazy i kartki tam, gdzie się da
  (wspólne liczby losowe zmniejszają szum pomiaru).
- Ziarno meczu gracza ma dopisek z `S.liveSalt` (niepowtarzalne mecze w przeglądarce); w Node bez dopisku (testy).
- Ten sam stan, ziarno i lista decyzji gracza dają ten sam mecz bit w bit (podstawa powtórek).

## 4. Spójność z meczami w tle

### 4.1 Cele (mecz gracza z silnikiem akcji wobec dzisiejszego pełnego silnika i meczów w tle)

| Miara | Dziś pełny silnik (`walka-taktyk.md` 7.12.2) | Dziś w tle | Cel silnika akcji | Tolerancja |
|---|---|---|---|---|
| Gole na mecz | 2,68-2,79 | 2,78-2,81 | ok. 2,7-2,8 | +-0,08 |
| Remisy | 26,3-27,8 % | 25,7-27,8 % | ok. 26 % | +-2 pp |
| Wygrane gospodarzy | 41,5-43,4 % | 42,6-43,7 % | ok. 43 % | +-2 pp |
| Żółte kartki | 4,0-4,2 | 3,2-3,3 | ok. 4 | +-0,3 |
| Czerwone | 0,15-0,19 | 0,17-0,18 | ok. 0,17 | +-0,04 |
| Odchylenie różnicy goli | 1,59-1,61 | 1,71-1,78 | 1,6-1,75 | |
| 6+ goli w meczu | 5,6-6,2 % | 6,3-6,9 % | ok. 6 % | +-1 pp |
| Punkty na mecz wg różnicy siły (przedziały `str0`) | | `QS.BETA_CLUB` 0,25 | jak dziś pełny silnik | +-0,05 pkt w przedziale |
| Strzały, podania, rożne, faule | 24, 847, 9,6, 26,6 [POM] | | rozdz. 3.6 | |

### 4.2 Metoda kalibracji

1. Cień (krok A.1, B.1): silnik akcji liczy obok dzisiejszego na osobnym strumieniu losowań i nie zmienia meczu.
   Zbieramy: szansę strzału na posiadanie, xG na strzał, gole na mecz z „samych akcji”, czułość na `delta`.
2. Stałe globalne `ACT` (np. `c`, `b_k` akcji, skala xG z miejsca, tempo) dopasowujemy narzędziem do celów z 4.1 na tych
   samych parach drużyn i stanach (próbki z sezonów jak w `docs/walka-taktyk.md` rozdz. 7.4), w przedziałach różnicy siły.
3. Kalibrujemy silnik akcji, nie mecze w tle (decyzja właściciela: `quickSim.js` bez zmian). Jeśli czułość na siłę
   się rozjedzie, poprawiamy `c` i wagi, a nie `QS.BETA_CLUB`.
4. Bez sztucznych sufitów: nie przycinamy wyników ani liczby goli; zmieniamy tylko mechanikę i jej stałe.
5. Wszystkie te same zasady dla obu drużyn w meczu gracza (AI rywala gra tym samym silnikiem akcji).

### 4.3 Testy porównawcze

- `tests/actions.off.test.mjs`: wszystkie wyłączniki akcji `false` = złote skróty dzisiejszego pełnego silnika
  (`tests/enginePipeline.golden.json`) i `tests/bitGolden.test.mjs` bez zmian.
- `tests/actions.test.mjs` (w `npm test`, ok. 20-40 s [SZAC]): powtarzalność, niezmienniki (statystyki zgodne z dziennikiem,
  `checkStatsInvariants`), oś czasu poprawna (czas rośnie, piłka w boisku albo poza grą, zawodnik nie przesuwa się szybciej niż
  pozwala SZY), 400 meczów z szerokimi granicami celów z 4.1.
- `tools/akcje-kalibracja.mjs` (poza `npm test`): 3000-6000 meczów, tabele jak w `walka-taktyk.md` 7.4 (ligi 1-4, przed i po),
  ogon wyników, przedziały siły, serie kontrolowane z 7.12.3 (zmęczenie, dołek, derby, atut boiska, gra z urazem)
  dla silnika akcji i meczów w tle.
- Puchary: mecz gracza w UEFA idzie silnikiem akcji; seria „polski klub gracza w UEFA” musi dać te same punkty na mecz co
  mecz w tle (+-0,05), żeby nie zawyżać siły polskiej piłki.
- Bierna gra (`docs/bierna-gra.md`): powtórka skryptu biernego gracza po każdym kroku, który zmienia liczby.
- `tests/strzalki.test.mjs`, `tests/playerInstr.test.mjs`, `tests/fatigue.test.mjs`, `tests/captain.test.mjs`: kierunki
  efektów muszą zostać (np. zmęczona obrona traci więcej), liczby mogą się zmienić po kalibracji.

## 5. Kroki wdrożenia

Zasady każdego kroku: wyłącznik w `src/engine/actions/config.js` (`ACTIONS`, wszystkie `false` = dziś bit w bit), włączenie
tylko dla meczu gracza przez kontekst z `kickOff` (`ctx.actions`), dokumentacja zmiany (plik, przed, po), złote skróty,
pomiar, kontrola jakości (Opus) i przegląd znawcy futbolu (Sonnet) przed następnym krokiem, wpis w dzienniku i spisie.
Do zatwierdzenia całości silnik akcji jest domyślnie wyłączony w grze.

Podsumowanie:

| Krok | Zakres | Zmienia wyniki przy włączeniu | Szacunek [SZAC] |
|---|---|---|---|
| 0 | **zrobione** (Etap 3, Nov 30, 2026; zatwierdzone przez właściciela Dec 1, 2026): fundamenty: geometria, wyłączniki, lista faz na mecz, narzędzie pomiaru | nie | 2-3 dni |
| A | ciąg akcji w ataku pozycyjnym w sektorach (A.1 cień, A.2 na żywo) | A.1 nie, A.2 tak | 5-7 dni |
| M | piaskownica ruchu od dołu: M1 jeden zawodnik, M2 1 na 1, M3 2 na 2, M4 bramkarz, M5 2 na 2 z bramkarzem; proste testy i podgląd 2D (decyzja właściciela Dec 1, 2026) | nie (osobne scenariusze, poza meczem) | do ustalenia w planie M1 |
| B | współrzędne 2D i oś czasu (B.1 cień 2D, B.2 całe posiadanie jako ciąg, wszystkie rodzaje akcji) | B.1 nie, B.2 tak | 10-14 dni |
| E | prosty podgląd 2D do debugowania (zalecam zaraz po B.1) | nie | 2-3 dni |
| C | pressing, przejścia, kontra, spalone, faul taktyczny | tak | 5-7 dni |
| D | stałe fragmenty, faule i kartki z pojedynków, urazy kontaktowe | tak | 6-8 dni |
| F | oceny i statystyki z akcji | tak (oceny, potem forma) | 3-4 dni |
| G | kalibracja końcowa, włączenie dla gracza, przegląd | tak | 4-6 dni |

Razem ok. 37-52 dni pracy agenta, z przeglądami ok. 45-60 [SZAC]. Później, osobny projekt: widok 2D dla gracza (renderer).

### Krok 0: fundamenty (bez zmiany gry)

- Zakres: moduł `src/engine/actions/` z `config.js` (`ACTIONS`, `ACTIONS_OFF`, stałe `ACT` z komentarzami), `pitch.js`
  (wymiary, sektory, przeliczenie slotów na metry, tabela zagrożenia jako dane startowe); `M.phases` w `createMatch`
  (bez wyłącznika ta sama tablica `PHASES`, `runPhases` bez zmiany kolejności); `ctx.actions` z `kickOff` (dziś `false`);
  `shot()` przyjmuje wymuszonego asystenta (bez wyłącznika nic się nie zmienia); narzędzie `tools/akcje-kalibracja.mjs`
  z metrykami dzisiejszego silnika (rozdz. 1.4, 4.1) jako punkt odniesienia; pomiar czasu meczu pełnego silnika.
- Pliki: `src/engine/actions/config.js`, `src/engine/actions/pitch.js`, `src/engine/match/core.js` (`createMatch`, `runPhases`,
  `shot`), `src/match/matchday.js` (`kickOff`), `tools/akcje-kalibracja.mjs`, `tests/actions.off.test.mjs`, `docs/`.
- Wyłącznik: `ACTIONS.on` (główny).
- Testy: złote skróty bez zmian, `bitGolden` bez zmian, test geometrii (sektor z punktu, sloty w boisku).
- Pomiar: czas pełnego meczu przed i po (bez różnicy).
- Ryzyko: małe; pułapka `M.phases` w testach rejestrujących fazy (`registerPhase` zmienia globalną listę: musi działać
  dla meczów bez silnika akcji jak dziś).

### Krok A: ciąg akcji w ataku pozycyjnym, bez 2D

- Zakres: gdy `phaseAction` wylosuje akcję rodzaju POZ (bramka `pAct` i rodzaj zostają), zamiast przełamania i xG z tabeli
  toczy się ciąg w sektorach: start w środkowej tercji u zawodnika wybranego wagą roli, 2-6 akcji (podanie, prowadzenie,
  drybling, strzał), każda rozstrzygana atrybutami efektywnymi konkretnej pary (atakujący i obrońca przypisany do sektora
  według formacji rywala, np. BP gospodarza na BO gościa). Skutek: strzał przez `shot()` z xG z sektora i presji,
  strata u konkretnego obrońcy (odbiór, przechwyt, wybicie), rożny, spalony, karny (faul w polu karnym z dryblingu).
  SKR, KON i DYS bez zmian.
  - A.1 cień: ciąg liczy się na osobnym strumieniu i zapisuje tylko pomiar (`M.shadow`), mecz bez zmian.
  - A.2 na żywo: ciąg zastępuje przełamanie i xG dla POZ.
- Pliki: `src/engine/actions/sectors.js` (przypisanie par, presja w sektorze), `decide.js`, `resolve.js`, `chain.js`,
  `core.js` (`phaseAction`: jedna gałąź za wyłącznikiem), testy.
- Wyłącznik: `ACTIONS.shadowPoz`, `ACTIONS.chainPoz`.
- Testy: wyłączone = złote skróty; włączone: niezmienniki, powtarzalność, nowe złote skróty `tests/actions.golden.json`
  (50 meczów); w A.2 strzały POZ na akcję POZ i xG na strzał POZ w granicach dzisiejszych (8,2 strzału z 18,6 akcji [POM])
  i czułość na `delta` w przedziałach.
- Pomiar: cień na 3000 meczów; A.2 tabele z rozdz. 4.1 (pełny silnik z A.2 wobec bez), czas meczu.
- Ryzyko: strzelcy POZ zmienią się (dziś waga pozycji, potem przebieg): napastnicy mogą strzelać więcej albo mniej goli,
  co zmienia oceny i wartość zawodników. Pilnować udziału goli wg pozycji (pomiar przed i po).
- Szacunek: 5-7 dni [SZAC].

### Krok M: piaskownica ruchu (od dołu, przed krokiem B)

Decyzja właściciela Dec 1, 2026 (pomysł właściciela, rekomendacja architekta): ruch zawodników budujemy od dołu,
w małych scenariuszach poza meczem, każdy z prostymi testami i podglądem 2D (wczesna część kroku E), zanim ruszy
pełny krok B z 22 zawodnikami. Kolejność:
- M1: jeden zawodnik biegnie do punktu (przyspieszenie, skręt, hamowanie, zmęczenie; rozdz. 2.8).
- M2: 1 na 1, zawodnik z piłką i obrońca (prowadzenie piłki, drybling, doskok, odbiór, pościg).
- M3: 2 na 2 (podanie, lot piłki, przechwyt na torze piłki, wyjście na pozycję, krycie i asekuracja; rozdz. 2.9).
- M4: bramkarz (ustawienie względem piłki i bramki, wyjście z bramki, obrona strzału).
- M5: 2 na 2 z bramkarzem (strzał, obrona, dobitka).
  Decyzja właściciela Dec 2, 2026: w M5 także spalony (linia z rzeczywistych pozycji w chwili podania, moment startu
  napastnika z RUC, prosta pułapka ofsajdowa obrońców); ocena sędziego liniowego z błędem i VAR w kroku D.
  Decyzja właściciela Dec 2, 2026: w M5 także niefortunne zderzenie obrońców (i obrońcy z bramkarzem) w zamieszaniu,
  gdy dwóch zawodników jednej drużyny idzie do tej samej piłki (z czasów dotarcia i braku komunikacji, DEC, UST,
  krzyk bramkarza), oraz samobój.
- M6: stałe fragmenty w piaskownicy (decyzja właściciela Dec 2, 2026): rzut rożny (wykonawca, rodzaj dośrodkowania,
  wbiegnięcia na bliższy i dalszy słupek, krycie strefowe i indywidualne, wyjście bramkarza, walka w powietrzu, główka,
  druga piłka) i rzut wolny (mur: liczba i ustawienie, bramkarz za murem, strzał nad murem, obok albo dośrodkowanie,
  wbiegnięcia). Pełne stałe fragmenty w meczu, sędzia i kartki zostają w kroku D, korzystając z klocków M6.
Zasady: kod w `src/engine/actions/` (czyste funkcje, bez zmian w meczu), testy w `tests/`, podgląd tylko dla twórców.
Rozstrzygnięcia (drybling, odbiór, podanie, strzał) korzystają z `resolve.js` z kroku A, ale z prawdziwymi
odległościami. Inspiracja: `docs/fm2005-analiza.md` (sesja 2: ruch, 1 na 1, bramkarz). Każdy szczebel: plan do zgody
właściciela, potem programista, matematyk lub znawca według potrzeby, QA. Krok B (22 zawodników) składa gotowe klocki M.

### Krok B: współrzędne 2D i oś czasu

- B.1 (cień 2D): pozycje zawodników z modelu bloku (rozdz. 2.3), piłka, zegar akcji, klatki kluczowe, `M.tl`; ciąg z kroku A
  dostaje prawdziwe odległości do opisu, ale decyzje nadal z sektorów (wynik jak po A.2). Pozwala obejrzeć ruch w podglądzie
  (krok E) i zmierzyć sensowność pozycji (np. linia obrony, szerokość, odległości).
- B.2 (całe posiadanie): koniec bramki `pAct` i losowania rodzaju; minuta to ciąg posiadań przez 60 s zegara. Decyzje
  i presja z odległości 2D, wszystkie rodzaje akcji (dośrodkowania, strzały z dystansu, szybkie ataki) z decyzji;
  posiadanie z czasu przy piłce, podania z akcji (koniec Poissona w `phasePossession`), `T.threat` i momentum z akcji,
  stan meczu i nasycenie jako zachowanie (rozdz. 3.2). Wpis `shortHanded` neutralny (rozdz. 3.4).
- Pliki: `src/engine/actions/shape.js` (pozycje, czyste funkcje), `timeline.js` (zapis, kodowanie, odczyt), `chain.js`,
  `decide.js`, `resolve.js`, `core.js` (lista faz silnika akcji), `pipeline.js` (neutralny `shortHanded` za wyłącznikiem).
- Wyłącznik: `ACTIONS.coords` (B.1), `ACTIONS.full` (B.2).
- Testy: oś czasu (czas rośnie, zawodnik nie szybszy niż SZY, piłka w boisku), 22 zawodników zawsze ma pozycję, osłabienie
  i bramkarz z pola, zmiana formacji w meczu (przejście kształtu), strzałki ruchu (kierunek przesunięcia), cele z 4.1.
- Pomiar: pełna kalibracja (rozdz. 4.2), czas meczu na PC i ograniczonym procesorze (CDP `Emulation.setCPUThrottlingRate` 4x
  jako przybliżenie telefonu), pamięć osi.
- Ryzyko: największy krok. Liczba podań i posiadanie w statystykach się zmienią; style (krótkie i długie podania, pressing)
  zaczną działać inaczej niż dziś; AI trenera ocenia przebieg z tych samych zdarzeń, ale ich proporcje się zmienią
  (np. udział strzałów z kontr). Tabele Walki taktyk krok 3 (macierz styli) pilnują balansu.
- Szacunek: B.1 4-5 dni, B.2 6-9 dni [SZAC].

### Krok C: pressing, przejścia i kontra

- Zakres: pressing z rozdz. 2.3 jako akcja (doskok, odbiór, faul), kontrpressing po stracie (3-5 s), faza przejścia
  (pozycje broniących jeszcze nie na miejscu, bo biegną z prędkością zawodnika: kontra wynika z ruchu), bieg za linię obrony
  i spalony z wysokości linii (koniec częstości `phaseOffside`), faul taktyczny przy przejściu (dzisiejsze `tacticalFoul`
  z miejscem i zawodnikiem), wpis `counters` wyłączony w akcjach.
- Pliki: `src/engine/actions/press.js`, `chain.js`, `shape.js`, `core.js`.
- Wyłącznik: `ACTIONS.press`.
- Testy: wysoki pressing na drużynę z krótkimi podaniami i słabą techniką traci więcej (kierunek z dzisiejszego `counterBonus`),
  wysoka linia daje więcej spalonych i więcej sytuacji szybkim napastnikom, cele z 4.1, macierz styli z kroku 3.
- Ryzyko: kontry zbyt mocne albo za słabe przy szybkich napastnikach; zmęczenie pressingiem (dzisiejsze `fatMul`) i nowe
  bieganie liczone dwa razy.
- Szacunek: 5-7 dni [SZAC].

### Krok D: stałe fragmenty, faule i kartki z pojedynków

- Zakres: wznowienia z miejsca wyjścia piłki (aut, rożny, wolny, wybicie od bramki), rozegranie rożnych i wolnych
  z ustawieniem obu drużyn (krycie strefowe i indywidualne, najlepsi w powietrzu, wykonawcy z taktyki `T.takers`, trening
  stałych fragmentów), pojedynki w powietrzu; faul jako skutek pojedynku (odbiór, pressing, walka w powietrzu: AGR,
  instrukcja odbioru, zmęczenie, kartka na koncie, sędzia, ranga, derby), kartki przez dzisiejsze `card()` i `sendOff()`
  z VAR, karny z faulu w polu karnym, uraz kontaktowy ofiary faulu. Częstość „innych” kartek, ławki i sztabu bez zmian.
- Pliki: `src/engine/actions/setPieces.js`, `duels.js`, `core.js` (wyłączenie części `phaseFoul` za wyłącznikiem).
- Wyłącznik: `ACTIONS.setPieces`, `ACTIONS.fouls`.
- Testy: żółte ok. 4 i faule 25-28, twardy odbiór daje więcej fauli i kartek, zmęczeni faulują częściej, kapitan uspokaja,
  derby (+6 % fauli, +20 % żółtych z `walka-taktyk.md` 7.12.3), gole ze stałych fragmentów (dziś ok. 18 % strzałów: rożne, dośrodkowania z wolnych, wolne bezpośrednie i karne [POM]).
- Ryzyko: kartki zmieniają pauzy i składy w całym sezonie gracza; kalibrować na meczach AI-AI pełnym silnikiem.
- Szacunek: 6-8 dni [SZAC].

### Krok E: prosty podgląd 2D do debugowania

- Zakres: ukryty widok (np. parametr adresu `?silnik2d` albo przełącznik testowy), który rysuje `M.tl` na płótnie:
  kropki, piłka, numer, sektory, linia spalonego, strzałka decyzji z wagami opcji, krok po akcji, pauza, tempo. Tylko odczyt
  osi czasu; zwykły widok meczu bez zmian.
- Pliki: `src/ui/actionDebugView.js` (nowy), `src/styles/` (mały plik), haczyk w `matchdayView.js` albo osobna strona narzędzia.
- Wyłącznik: brak parametru = brak widoku.
- Testy: `node --test` widoku (renderuje oś testową), zrzut PC 1600 px i telefon 390 px.
- Ryzyko: małe; nie może trafić do zwykłego interfejsu bez decyzji właściciela (rozdz. 7, pytanie 7).
- Szacunek: 2-3 dni [SZAC]. Zalecam zrobić go zaraz po B.1: błędy pozycji widać od razu, w liczbach trudno.

### Krok F: oceny i statystyki z akcji

- Zakres: nowe statystyki (podania progresywne, wygrane pojedynki, dryblingi, odbiory) z osi akcji; składniki ocen z akcji
  (np. wygrane pojedynki obrońcy, udane podania do tercji ataku) przy zachowaniu średniej i rozrzutu ocen na pozycję.
- Pliki: `src/engine/matchStats.js` (nowe pola), `match.js` (`ratingNoNoise`), widok statystyk.
- Wyłącznik: `ACTIONS.ratings`.
- Testy: średnia i odchylenie ocen wg pozycji jak dziś (+-0,05), „na gazie” i forma w serii sezonów bez przesunięcia.
- Ryzyko: oceny karmią formę i pulę psychiki, więc przesunięcie ocen jednej pozycji zmienia wyniki w kolejnych meczach.
- Szacunek: 3-4 dni [SZAC].

### Krok G: kalibracja końcowa i włączenie dla gracza

- Zakres: pełne serie z rozdz. 4.3, bierna gra, puchary, wydajność na telefonie, przegląd znawcy, QA, decyzja właściciela
  o włączeniu `ACTIONS.on` w grze; nowe złote skróty i `bitGolden` z opisem zmiany; podniesienie wersji (decyzja właściciela).
- Szacunek: 4-6 dni [SZAC].

### Jak cofnąć

- Wyłącznik: `ACTIONS` na `ACTIONS_OFF` (albo `ctx.actions` false w `kickOff`): mecz gracza liczy się jak dziś, bit w bit.
- Pojedynczy krok: jego wyłącznik (kroki są niezależne w kolejności: B.2 wymaga A.2, C i D wymagają B.2).
- Kod: `git revert` commita kroku; moduł `src/engine/actions/` nie jest importowany przez nic poza `core.js` i widokiem podglądu.

## 6. Związek z Walką taktyk, kroki 3-5

Plan z `docs/walka-taktyk.md` rozdz. 8: krok 3 cechy taktyki (9 osi: LIN, ZAP, PRS, KON, TEK, SZR, TMP, BEZ, FIZ; znaczenie
części skrótów do ustalenia w projekcie kroku 3), zerowanie efektów głównych, reguły kontr jako dane (RULES), strażnik balansu;
krok 4 plan AI przed meczem (softmax po kandydatach) i reakcje w meczu; krok 5 raport o rywalu i karta „Plan a rywal”.

Co robić najpierw, żeby nie robić dwa razy:

1. **Krok 3a przed silnikiem akcji** (zalecane): wektor cech taktyki z formacji, instrukcji i zawodników (jedna funkcja,
   np. `tacticTraits(T)`), reguły kontr jako dane i macierz styli (punkty na mecz dla par planów przy równych drużynach)
   z narzędziem `tools/tactix-matrix.mjs` i testem `tests/tactix.test.mjs`. Z tego korzystają: dzisiejszy pełny silnik,
   mecze w tle (styl wpływa na wynik AI-AI, decyzja właściciela), plan AI (krok 4), raport o rywalu (krok 5) i silnik akcji
   (osie wektora to parametry bloku i decyzji: LIN = wysokość linii, PRS = pressing, SZR = szerokość, TMP = tempo,
   KON = przejścia). Wektor cech nie zależy od tego, jak silnik liczy minutę.
2. **Macierz styli jako umowa**: po kroku 3b (strojenie dzisiejszego silnika i meczów w tle do macierzy, cele: trafny plan
   +4 do +7 pp wygranych, najsilniejsza para do 0,45 pkt/mecz) ta sama macierz jest celem kalibracji silnika akcji
   (krok B.2 i C). Mecze w tle czytają macierz wprost, więc mecz gracza i mecze w tle mają te same przewagi styli.
   Strojenie w kroku 3b nie idzie na marne: liczby trafiają do danych, nie do wzorów silnika minutowego.
3. **Kroki 4 i 5 niezależne od silnika akcji**: plan AI wybiera plan z macierzy i wektora cech rywala; raport o rywalu
   pokazuje paski cech. Można je robić równolegle z krokami A-B.
4. **Karta „Plan a rywal” (krok 5)** zyska na silniku akcji (np. „wysoki pressing odebrał 9 piłek na połowie rywala”), ale
   pierwsza wersja z `M.ledger` wystarczy; dane z osi akcji dodajemy w kroku F.
5. **Unikać**: strojenia `typeWeights` i `counterBonus` w dzisiejszym silniku w szczegółach, których silnik akcji i tak
   nie użyje (np. ręczne liczby przełamania dla par stylów); w kroku 3 stroić tylko to, co jest w macierzy i w danych.

Proponowana kolejność całości [SZAC]: 3a (wektor, RULES, macierz, strażnik) -> 3b (strojenie do macierzy, mecze w tle) ->
silnik akcji 0, A -> B.1, E -> 4 (plan AI) i 5 (raport) równolegle -> B.2, C, D -> F, G.

Druga możliwość (pytanie 1): najpierw silnik akcji, krok 3 dopiero na nim. Mniej strojenia w sumie, ale balans styli
(i przewaga trafnego planu) czeka kilka tygodni dłużej, a mecze w tle i tak potrzebują macierzy.

## 7. Pytania do właściciela

1. **Kolejność z Walką taktyk.** (a) zalecane: krok 3 Walki taktyk (wektor cech, macierz styli) teraz, potem silnik akcji,
   który musi spełnić tę samą macierz; (b) najpierw silnik akcji, krok 3 na nim. Przykład: przy (a) za ok. 2 tygodnie trafny plan
   na równego rywala daje ok. 40-43 wygranych na 100 zamiast 36, w meczu gracza i w tle; przy (b) ten efekt przyjdzie dopiero
   po krokach A-C (kilka tygodni później).
2. **Liczniki w statystykach meczu gracza.** Po kroku B.2 podania i posiadanie liczą się z akcji. Przykład: dziś mecz ma
   ok. 850 podań, po zmianie może mieć 950 i celność 81 % zamiast 78 %. Zgoda, żeby statystyki meczu gracza różniły się
   od dzisiejszych (gole, kartki i wyniki trzymamy w celach z rozdz. 4.1)?
3. **Tolerancja wobec meczów w tle.** Proponuję: gole +-0,08 na mecz, remisy +-2 pp, gospodarze +-2 pp, punkty na mecz
   w przedziałach siły +-0,05. Przykład: mecz gracza 2,74 gola i 26,5 % remisów, w tle 2,80 i 26 %: w normie. Czy tak?
4. **Powtórki w zapisie gry.** (a) nic; (b) skróty goli ostatniego meczu, ok. 3 KB; (c) pełna powtórka ostatniego meczu
   przez ponowne przeliczenie, ok. 2 KB, tylko w tej samej wersji gry. Przykład dla (c): po aktualizacji gry powtórka
   starego meczu nie zadziała, skróty z (b) tak.
5. **Oceny z akcji (krok F).** Czy oceny mają liczyć podania i pojedynki? Przykład: środkowy obrońca z 12 wygranymi
   pojedynkami i bez błędu dostaje 7,1 zamiast dzisiejszych 6,6. Uwaga: oceny wpływają na formę i serię „na gazie”.
6. **Faule i kartki z pojedynków (krok D).** Dziś faul to częstość z mnożnikami. Po zmianie faul wynika z konkretnej sytuacji:
   zmęczony obrońca z twardym odbiorem w 85. minucie fauluje częściej niż świeży. Średnio nadal ok. 4 żółte na mecz,
   ale rozrzut między meczami może wzrosnąć (np. 2-7 zamiast 2-6). Zgoda?
7. **Podgląd 2D do debugowania (krok E).** (a) tylko dla twórców (ukryty adres); (b) widoczny dla właściciela w Opcjach jako
   „Podgląd silnika (test)”. Przykład: przy (b) możesz sam obejrzeć, jak ustawia się Twoja linia obrony po zmianie na wysoką.
8. **Relacja z akcji.** (a) relacja jak dziś; (b) przy groźnych sytuacjach 1-2 zdania z przebiegu, np. „Kowalski mija Nowaka
   na skrzydle i dośrodkowuje, Lis uderza głową obok słupka”. Przy (b) relacja jest dłuższa o ok. 20-40 linii na mecz.
9. **Tempo przyszłego widoku 2D (do decyzji później, wpływa na format osi).** (a) tylko ważne akcje w czasie zbliżonym do
   rzeczywistego, reszta minut szybko; (b) cały mecz przyspieszony (minuta w 3-6 s); (c) oba tryby. Oś z tego projektu
   obsługuje wszystkie trzy.

## 8. Ryzyka

- Wydajność na starszych telefonach: budżet 2 ms na minutę [SZAC]; pomiar z ograniczeniem procesora w każdym kroku B-G.
- Rozjazd z meczami w tle: drużyna gracza grałaby innymi zasadami niż reszta ligi. Ochrona: testy porównawcze z rozdz. 4.3
  i kalibracja na tych samych parach.
- Podwójne efekty: instrukcje i formacje działają dziś przez liczby drużyny; w akcjach muszą mieć jedno źródło (rozdz. 3.5).
- Oceny i forma: zmiana strzelców i odbierających zmienia oceny, a oceny zmieniają formę (pula psychiki) w kolejnych meczach.
- AI trenera: progi reakcji (`coach.js`, np. strzały rywala z kontr) są dopasowane do dzisiejszych proporcji zdarzeń.
- Złote testy: każdy krok, który zmienia liczby przy włączeniu, wymaga nowych złotych skrótów silnika akcji; dzisiejsze
  skróty przy wyłączniku nie mogą się zmienić.
- Zakres: pokusa „prawdziwej fizyki”. Zasada: tylko tyle szczegółu, ile zmienia decyzje i rozstrzygnięcia; reszta to renderer.
- Koszt kinematyki ruchu (rozdz. 2.8): ok. 627 000 kroków-zawodnik całkowania na mecz w pierwszym szacunku — zmierzyć
  jako pierwsze w kroku 0, zanim powstanie reszta silnika akcji; jeśli zabraknie budżetu z rozdz. 3.7, wydłużyć krok
  całkowania albo pomijać kroki dla zawodników blisko celu (rozdz. 2.8, przegląd ruchu Nov 30, 2026).

## 9. Postęp

- Nov 29, 2026: projekt (ten dokument), pomiar punktu odniesienia dzisiejszego pełnego silnika (rozdz. 1.4). Czeka na przegląd
  znawcy futbolu i zatwierdzenie właściciela (pytania z rozdz. 7). Kod gry bez zmian.
- Nov 30, 2026 (Etap 2, asystent AI, Copilot SDK w VS Code): rozdz. 2.8 (ruch zawodnika: stan całkowany, przyspieszenie,
  promień skrętu, czas dotarcia do celu) i 2.9 (kontrola boiska: czas dotarcia, mapa wpływu drużyny), tylko docs, kod gry
  bez zmian. Rozstrzyga niespójność z uwagi znawcy futbolu (pozycja jako stan całkowany, nie czysta funkcja na żądanie).
  Inspiracja: ogólna obserwacja silnika FM2005 w Ghidrze (ruch z ograniczonym przyspieszeniem i skrętem), bez kodu ani
  stałych FM2005 (decyzja właściciela Nov 30, 2026); wzór czasu dotarcia to zwykła kinematyka, kontrola boiska to publiczna
  technika analityki piłkarskiej (czas dotarcia), nie coś z dekompilacji. Przegląd zrobiony od razu (agent recenzujący,
  skrót na końcu dokumentu „Przegląd ruchu i kontroli boiska”): znaleziony błąd rachunkowy x60 w koszcie obliczeń i kilka
  niedoprecyzowanych przypadków brzegowych, wszystkie poprawione w tym samym dokumencie tego samego dnia. Czeka na decyzję
  właściciela przed Etapem 3 (krok 0 silnika akcji).
- Nov 30, 2026 (Etap 3, asystent AI, Copilot SDK w VS Code): krok 0, fundamenty (`src/engine/actions/config.js`, `pitch.js`,
  `M.phases`, `ctx.actions`, `shot()` z wymuszonym asystentem, `tools/akcje-kalibracja.mjs`, `tests/actions.off.test.mjs`).
  Scalony z `main` (przed zasadą z Dec 1, 2026), bez zmiany wyników gry.
- Dec 1, 2026 (profil główny, komputer z Ghidrą): niezależna weryfikacja kroku 0, **właściciel zatwierdził krok 0**.
  Od tego dnia praca na gałęzi `silnik-2d`, bez scalania z `main` do testów końcowych i zgody właściciela (zasady
  nadrzędne na początku dokumentu). Następny: krok A.1 (cień). Szczegóły weryfikacji: dziennik, wpis Dec 1, 2026.

## Przegląd znawcy futbolu (Nov 29, 2026, Sonnet), skrót

Liczby [SZAC] z wiedzy o danych meczowych, bez świeżych danych Ekstraklasy.

- Brakujące akcje i decyzje: bramkarz jako decydent (rozegranie krótko lub długo zależnie od pressingu, wyjście do podania
  za linię, przejęcie i piąstkowanie dośrodkowania), podanie wycofane, gra na trzeciego i z pierwszej piłki, piłka luźna
  i druga piłka (stan „bez właściciela”), blok strzału (ok. 30 % strzałów), wślizg i wybór doskok albo asekuracja,
  zgranie i strzał głową, decyzje bez piłki (pokaż się, wbiegnij w pole karne, asekuruj), dobitka po każdej obronie
  i bloku, zmiana strony jako osobne podanie (30 m i więcej na drugie skrzydło).
- Cele liczbowe (obie drużyny): podania Ekstraklasa ok. 750-900 (celność 76-80 %), III i IV liga ok. 550-750 (65-72 %),
  profil na ligę; posiadań ok. 200-260, mediana 3-4 podań na posiadanie; strzały 24-26 (celne ok. 35 %, zablokowane ok. 30 %);
  próby dryblingu 30-45 na mecz (skuteczność ok. 50 %); dośrodkowania 35-45 (celne 25-30 %); straty 100-130 na drużynę;
  gole: gra otwarta 55-60 %, stałe fragmenty 25-30 %, karne ok. 8 %, kontry ok. 10 %; 1./2. połowa ok. 45/55 %;
  czas piłki w grze 52-58 min (niższe ligi 50-55).
- Ruch bez piłki pod 2D, w tej kolejności: (1) pozycje całkowane w stałym kroku 0,1-0,25 s z ograniczonym przyspieszeniem,
  nie liniowa interpolacja klatek; (2) rozstrzygnąć niespójność rozdz. 2.3: pozycje jako stan całkowany od początku minuty,
  deterministycznie; (3) ruch odbiorcy i obrońcy w locie podania; (4) blok jako bryła (równa linia obrony 1-3 m, asekuracja,
  zawężanie). Potem: opóźnienie reakcji 0,3-0,5 s, separacja ok. 1 m, bramkarz, role bez piłki.
- Kolejność: krok 3a (cechy taktyki jako dane) teraz; strojenie 3b tylko dla meczów w tle, a w silniku akcji macierz stylów
  jako kierunek (przewaga z mechaniki, nie wpisana liczba). A.1 (cień) jako narzędzie, A.2 tylko za wyłącznikiem do testów,
  z A.1 od razu do B.1. B.2 podzielić: B.2a posiadanie, podania, rozegranie od bramki; B.2b reszta; realnie 10-15 dni.
  Przed krokiem D kalibrować gole z gry otwartej na ok. 70-75 % goli. Zapisać jawnie podwójne źródła fauli i odbiorów.
- Kalibracja: tolerancja ±0,08 gola i ±2 pp remisów wymaga 3000+ meczów (narzędzie), w `npm test` szerokie granice.
- Rekomendacje do pytań z rozdz. 7: 1 krok 3a najpierw (jak wyżej); 2 statystyki mogą się różnić, cel Ekstraklasy
  ok. 800-900 podań; 3 tolerancja tak, plus rozkład goli wg źródła i udział strzałów z kontr; 4 teraz skróty goli, pełna
  powtórka przy widoku 2D; 5 oceny z akcji najpierw w cieniu przez sezon, bez wpływu na formę; 6 faule z pojedynków tak,
  z rozkładem wg pozycji i wzrostem w 2. połowie; 7 podgląd 2D w Opcjach jako test; 8 relacja jak dziś, po B.2 i D zdania
  z przebiegu; 9 oba tryby tempa, domyślnie ważne akcje (flaga „ważna akcja”, ok. 10 s przed strzałem).

## Decyzje właściciela (Nov 29, 2026)

Właściciel przyjął wszystkie 9 zaleceń znawcy z rozdz. 7 („wszystkie”):
1. Najpierw Walka taktyk krok 3a (cechy taktyki jako dane); strojenie 3b tylko dla meczów w tle, w silniku akcji macierz stylów jako kierunek.
2. Statystyki meczu gracza mogą się zmienić; cel Ekstraklasy ok. 800-900 podań, III liga ok. 650.
3. Tolerancja wobec meczów w tle jak w rozdz. 4 plus rozkład goli wg źródła i udział strzałów z kontr (kalibracja na 3000+ meczów).
4. Powtórki: teraz skróty goli (ok. 3 KB), pełne powtórki przy widoku 2D.
5. Oceny z akcji najpierw w cieniu przez sezon, bez wpływu na formę.
6. Faule i kartki z pojedynków, z rozkładem wg pozycji i wzrostem w 2. połowie.
7. Podgląd 2D w Opcjach jako test.
8. Relacja jak dziś; zdania z przebiegu po krokach B.2 i D.
9. Widok 2D: oba tryby tempa, domyślnie ważne akcje (flaga „ważna akcja”, ok. 10 s przed strzałem).
Kolejność kroków silnika: A.1 (cień) jako narzędzie, A.2 tylko do testów, potem B.1, E, B.2a, B.2b, C, D, F, G.
Zmiana Dec 1, 2026 (właściciel): po A.1 najpierw krok M (piaskownica ruchu M1-M5 z podglądem 2D), potem B.1, E, B.2a ...

## Przegląd ruchu i kontroli boiska (Nov 30, 2026, agent recenzujący), skrót

Przegląd rozdz. 2.8-2.9 (model ruchu i kontroli boiska, Etap 2) przez osobnego agenta recenzującego (rola znawcy i
matematyka kalibracji łącznie), przed zatwierdzeniem właściciela. Znalezione usterki i stan po poprawkach w tym samym
dokumencie (Nov 30, 2026):

- **Błąd rachunkowy w koszcie obliczeń (poprawiony)**: pierwsza wersja rozdz. 2.8 liczyła „krok 0,2 s x 60 s x 95 minut
  ≈ 475 kroków”, co jest błędne (prawidłowo: 95 minut = 5700 s, 5700 / 0,2 = 28 500 kroków na zawodnika, do 627 000
  kroków-zawodnik na mecz). To 60 razy więcej niż pierwszy szacunek — realne ryzyko budżetu z rozdz. 3.7, nie formalność.
  Poprawione w rozdz. 2.8 i dopisane do rozdz. 8 (Ryzyka).
- **Niespójność `ω_max` przy pełnej prędkości (poprawiona)**: tekst mówił „ok. 45°/s” przy `v ≈ 8 m/s`, a ze wzoru
  wychodzi 60°/s (`180 / (1 + 8/4) = 60`). Poprawione na 60°/s, z dopiskiem, że to ograniczenie boczne (skręt), osobne
  od `a_max` (ograniczenie podłużne, przyspieszanie/hamowanie) — oba działają razem, dokładny algorytm kroku całkowania
  (co się dzieje, gdy oba limity konkurują) zostaje do rozpisania w kodzie (krok 0), nie w tym dokumencie.
- **Przypadki brzegowe wzoru `t(d, v0)` (doprecyzowane)**: `v0` ujemne (ruch w stronę przeciwną do celu) i `v0 > v_max`
  (zmiana biegu z większego na mniejszy) nie miały zdefiniowanego zachowania. Poprawka: `v0` to rzut prędkości na
  kierunek do celu, przycięty do `[0, v_max]` — zawyża czas przy ostrych zwrotach (bezpieczniejszy błąd niż zaniżenie).
  `d ≤ 0` daje `t = 0`. Dzielenie przez zero nie występuje, bo `v_max > 0` i `a_max > 0` zawsze z przyjętych granic.
- **Kontrola podania tylko w punkcie końcowym (poprawiona)**: pierwsza wersja rozdz. 2.9 sprawdzała `kontrola()` tylko
  w punkcie przyjęcia, co pomija przechwyt w połowie lotu piłki. Poprawka: kilka punktów wzdłuż toru podania (co 25 %
  drogi), ryzyko z najgorszego punktu; pełne porównanie czasu obrońcy z czasem lotu piłki zostaje w rozstrzygnięciu
  (rozdz. 3.3), nie w `kontrola()` (rozdz. 2.9 ocenia ryzyko przed wyborem opcji, nie samo zdarzenie).
- **Cel pressingu niejasny (poprawiony)**: pierwsza wersja mówiła o „`tB - tA` do punktu piłki” jako kryterium wyboru
  konkretnego naciskającego, co miesza porównanie drużyn (`kontrola`) z wyborem zawodnika. Poprawka: cel pressingu to
  zawodnik z wyznaczonych naciskających z najmniejszym własnym `t_i(q)`, nie różnica drużyn.
- **Pusty zbiór kandydatów przy filtrze 30 m (poprawiony)**: dopisana zasada rozszerzania promienia, gdy żaden zawodnik
  drużyny nie mieści się w 30 m od punktu zapytania (zawsze istnieje jakiś zawodnik na całym boisku).
- **Pozycja jako stan całkowany, nie czysta funkcja (poprawiona w 2.3 i 2.7)**: rozdz. 2.3 i 2.7 dalej nazywały pozycję
  „czystą funkcją stanu” mimo wprowadzenia stanu całkowanego w 2.8 — poprawione na spójne „`cel_i` to punkt docelowy,
  pozycja to stan całkowany”, w tym konsekwencja dla odtwarzania klatek z samych akcji (rozdz. 2.7: wymaga ponownego
  przeliczenia ruchu, nie jest darmowe).
- **Separacja: sprzeczność „tylko do rysowania” kontra wpływ na stan (poprawiona)**: separacja jest częścią stanu
  całkowanego (wpływa nieznacznie na presję i kontrolę boiska), nie osobną warstwą tylko dla renderera — usunięto
  sformułowanie sugerujące drugie, równoległe źródło prawdy o pozycji. Siła odpychania ograniczona z góry (nie `1/d`),
  żeby uniknąć osobliwości przy dokładnie tej samej pozycji.
- **Blok jako bryła: miękki cel, nie teleportacja (doprecyzowana)**: różnica głębokości linii obrony 1-3 m to cel
  kształtu (rozdz. 2.3), nie twarda korekta już scałkowanej pozycji; spalony liczy się zawsze z rzeczywistych
  (scałkowanych) pozycji w chwili podania, nie z nominalnej wysokości linii.
- **Przybliżenie ruchu po prostej w `t(d, v0)` (uznane, nie rozwiązane teraz)**: rzut prędkości na kierunek do celu
  pomija ograniczenie skrętu z samego wzoru (inaczej niż krok po kroku całkowania, który ma pełny wektor prędkości).
  To świadome uproszczenie dla taniego, jednorazowego oszacowania w decyzjach (rozdz. 2.9 wyjaśnia wprost tę różnicę);
  dokładność do zmierzenia w kroku B.1 (porównanie oszacowania z pełną symulacją kroku po kroku na tych samych sytuacjach).
- **Kalibracja liczb (do zrobienia w kroku 0/B.1, nie teraz)**: zakresy prędkości, przyspieszenia, reakcji i skali
  kontroli boiska to [SZAC] do zmierzenia na pomiarach GPS zawodników i na samym silniku (np. górna granica sprintu przy
  SZY maks. z efektywnego zakresu atrybutów, nie założona z góry wartość), zgodnie z zasadą reszty dokumentu.

Żadna z tych poprawek nie zmienia kierunku projektu (stan całkowany z ograniczonym przyspieszeniem i skrętem, kontrola
boiska przez czas dotarcia na żądanie) — to doprecyzowania i korekty błędów w opisie, zebrane przed przekazaniem dalej.

## 10. Zespół agentów i zasady ich pracy

Skład zatwierdzony przez właściciela Nov 30, 2026 (sesja na komputerze z Ghidrą; do Dec 1, 2026 zapisany tylko w rozmowie,
nie w repozytorium). Model i wysiłek według reguł z `CLAUDE.md`, role z `docs/PRZEKAZANIE.md` rozdz. 2.

| # | Rola | Model, wysiłek | Edytuje pliki? | Za co odpowiada |
|---|---|---|---|---|
| 0 | Architekt (główna sesja) | Opus, high | tylko po zgodzie właściciela | plan, briefy dla agentów, analiza FM2005 w Ghidrze, pokazywanie zmian właścicielowi, dziennik |
| 1 | Programista silnika | Opus, high | tak, w osobnym worktree od `silnik-2d` | kod w `src/engine/actions/` i `core.js`, testy, złote skróty |
| 2 | Kontrola jakości (QA) | Opus, high | nie | przegląd po każdym etapie: wyłącznik daje wyniki jak dziś, błędy, wydajność, podwójne efekty |
| 3 | Matematyk, kalibracja | Opus, high | tylko `tools/` | model ruchu i czasu dotarcia, kontrola boiska, rozkłady, kalibracja na 3000+ meczów |
| 4 | Znawca futbolu | Sonnet, medium | nie | realizm: ruch bloku, decyzje z piłką, cele liczbowe (podania, strzały, źródła goli) |
| 5 | Trener ekspert, analityk | Sonnet, medium | nie | pressing, przejścia, kontry, role bez piłki, wpływ na AI trenera (`coach.js`) |
| 6 | Sędzia, ekspert przepisów | Sonnet, medium | nie | spalony z linii obrony, faule z pojedynków, kartki, stałe fragmenty, VAR |
| 7 | Fizjoterapeuta | Sonnet, medium | nie | zmęczenie od sprintów bez liczenia dwa razy (`fatMul`), ryzyko urazów |
| 8 | Grafik, designer | Sonnet, medium | tak, tylko `src/ui/` i `src/styles/` | podgląd 2D w Opcjach (krok E), później widok 2D dla gracza; skill `frontend-design` |
| 9 | Wykonawca testów i pomiarów | Haiku, low | nie | `npm test`, `npm run perf`, gotowe skrypty kalibracji, zrzuty PC 1600 px i telefon 390 px |
| 10 | Redaktor tekstów | Haiku, low | nie | zdania relacji z przebiegu akcji (dopiero po krokach B.2 i D) |

Kto pracuje w którym etapie (strzałka to kolejność):

| Etap | Agenci | Równolegle? |
|---|---|---|
| 0. Tag i dziennik | 0 | nie (zrobione) |
| 1. Krok 3a Walki taktyk | 1 → 2 → 9 | nie (zrobione) |
| 2. Projekt ruchu i kontroli boiska | 0 (Ghidra) i 3 → 4, 5, 7 → 0 | przegląd 4, 5, 7 równolegle (zrobione) |
| 3. Krok 0 (fundamenty) | 1 → 2 → 9 | nie (zrobione, zatwierdzone Dec 1, 2026) |
| 4. Krok A.1 (cień) | 1 → 3 (pomiar) → 4 | nie |
| 5. Kroki B.1 i E (ruch, podgląd 2D) | 1 i 8 → 2 → 4 → 9 | 1 i 8 w osobnych worktree |
| 6. Kroki B.2a i B.2b | 1 → 3 → 2 → 4 → 9 | nie |
| 7. Kroki C i D | 1 → 5, 6, 7 → 3 → 2 → 9 | przegląd 5, 6, 7 równolegle |
| 8. Kroki F i G (testy końcowe) | 3 → 1 → 2 → 4 → 9 | nie |
| 9. Widok 2D dla gracza | 8 → 10 → 2 → 9 | osobny projekt |

Zasady pracy zespołu:
1. Przed każdym uruchomieniem agentów architekt pokazuje właścicielowi, którzy ruszają, z jakim modelem, wysiłkiem
   i briefem w skrócie, i czeka na zgodę (`CLAUDE.md`).
2. Przebieg każdego etapu: plan zmian (pliki, miejsce wstawienia, powód) → zgoda właściciela → programista w worktree
   od gałęzi `silnik-2d` → QA → pokazanie różnicy właścicielowi → scalenie do `silnik-2d` po drugim „tak”.
   Do `main` nic nie trafia przed testami końcowymi i zgodą właściciela (zasady nadrzędne, punkt 3).
3. Agenci konsultacyjni (2-7, 9, 10) nie edytują plików, tylko piszą raporty; wnioski architekt przenosi do `docs/`.
4. Programista ma w briefie zakaz zmiany formatowania i optymalizacji istniejącego kodu bez zgody właściciela;
   zmiany minimalne, tylko tam, gdzie konieczne.
5. Ghidra: analizę robią architekt i agent analityk; programista może sam sprawdzić rozwiązanie FM2005, gdy nie wie,
   jak coś zrobić (tylko odczyt, bez kopiowania kodu i liczb, inspiracja zaznaczona z adresem; zasada właściciela Dec 1, 2026).
