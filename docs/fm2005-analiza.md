# Silnik meczowy FM2005: analiza jako inspiracja dla LigaPL27

Data: Dec 1, 2026. Autor: agent analityk (Ghidra przez GhidraMCP), na zlecenie architekta.

Zasady tego dokumentu: opisujemy mechanizmy własnymi słowami. Nie ma tu kodu z dekompilacji, pseudokodu przepisanego
z FM2005 ani liczb (stałych) z FM2005. Adresy w Ghidrze są podane, żeby kolejna sesja mogła wrócić do miejsca.
Oznaczenia: **[SPRAWDZONE]** (widziane w kodzie lub danych, adres obok), **[INTERPRETACJA]** (wniosek do potwierdzenia).

## Streszczenie prostymi słowami

1. Mecz w FM2005 jest liczony krok po kroku, po kilka kroków na każdą sekundę gry. W każdym kroku każdy zawodnik
   i piłka przesuwają się o kawałek, a zawodnicy co jakiś czas podejmują nową decyzję.
2. Wynik nie jest znany z góry: wszystko wynika z kolejnych losowań i atrybutów. Losowanie jest powtarzalne (to samo
   ziarno daje ten sam mecz), co gra wykorzystuje do sprawdzania, czy mecz nie "rozjechał się" po zmianie taktyki.
3. Zawodnik bez piłki wybiera jedno z kilkudziesięciu nazwanych zachowań (np. "wejdź w wolne pole", "kryj zawodnika",
   "doskocz do rywala z piłką", "wróć na pozycję z taktyki"). Zawodnik z piłką wybiera podanie, prowadzenie, strzał,
   dośrodkowanie, wybicie lub przytrzymanie.
4. Ważną liczbą jest "presja" na zawodniku: ilu rywali jest blisko, jak blisko i czy doskakują. Presja wpływa na decyzje
   i na to, jak dobrze zawodnik przyjmie piłkę.
5. Ruch jest realistyczny jak na 2004 rok: zawodnik przyspiesza stopniowo, a przy ostrym skręcie zwalnia.
   Piłka leci po wyliczonym z góry torze z odbiciami, może trafić w słupek lub poprzeczkę, a wiatr ją znosi.
6. Atrybuty "psychiczne" w meczu co jakiś czas są losowane na nowo (dzień konia albo słabszy moment), a nastrój
   zawodnika zależy m.in. od wyniku, rangi meczu i ukrytych cech.
7. Słabości: ogromne funkcje z dziesiątkami losowań w jednym miejscu, brak zabezpieczeń przy losowaniu z niedodatnim
   zakresem, logika "na sztywno" w setkach rozgałęzień, wiele zachowań zależnych od numeru wersji silnika, mało
   przejrzysty wpływ atrybutów.
8. Dla nas najcenniejsze: krok czasu i deterministyczne ziarno, presja jako jedna liczba, ruch z bezwładnością,
   piłka jako tor z wysokością, siatka stref do oceny zagęszczenia, lista nazwanych akcji bez piłki i przy stałych
   fragmentach. Nasz silnik powinien robić to samo, ale czytelniej, z kalibrowanymi wagami i testami.

## Jak przeprowadzono analizę

- Narzędzia: Ghidra z projektem właściciela (`test manager.exe`, x86 PE, 51 925 funkcji, potwierdzone przez
  `get_program_info`), GhidraMCP; odczyt plików gry tylko do odczytu (`match events/events.cfg`, `match events/match_sounds.cfg`,
  `tables/*.mdt`, `preset_tactics/*.tac`).
- Data: Dec 1, 2026.
- Metoda: nazwy klas RTTI (`.?AVMATCH_*`), napisy diagnostyczne z nazwami metod (np. `MATCH_PLAYER::action()`,
  `MATCH_BALL::plot_bounce()`, `MATCH_SESSION::play_match_to_time()`), tabela nazw akcji `ME_*`, odwołania do nich,
  dekompilacja w górę i w dół. Nie analizowano całości: największe funkcje (np. `LP_MATCH_PLAYER_action`, ok. 50 KB kodu)
  przejrzano tylko wybiórczo.
- Klasy silnika znalezione przez RTTI [SPRAWDZONE]: `MATCH` (010200ac), `MATCH_BALL` (01039258), `MATCH_PLAYER` (01039298),
  `MATCH_PLAYER_ACTION` (01039274), `MATCH_TEAM` (010394d8), `MATCH_MANAGER` (010394bc), `MATCH_PHYSIO` (01039450),
  `MATCH_REFEREE` (0101feec), `MATCH_LINESMAN` (0101fecc), `MATCH_INJURY` (0101ff4c), `MATCH_STADIUM` (0101ff08),
  `MATCH_SESSION` (00ffa964), `MATCH_CONTROLLER` (00ff8c34), `MATCH_SERVER` (00ffa1cc), `PITCH_ACTION_ZONES` (00ff8804).
  (Adresy to napisy nazw klas RTTI `.?AV...@@`.)

Zmienione nazwy w Ghidrze (wszystkie z przedrostkiem `LP_`), plus dwa komentarze dekompilatora (00b37800, 0082e6a0):

| Adres | Nowa nazwa | Co robi (skrót) |
|---|---|---|
| 00b37800 | `LP_MATCH_play_to_time_tick` | jeden krok czasu meczu (główna pętla) |
| 00b2c4e0 | `LP_MATCH_setup_seed_kickoff` | przygotowanie meczu, ziarno RNG, losowanie rozpoczynającego |
| 005cae70 | `LP_MATCH_SESSION_play_match_to_time` | prowadzi mecz do zadanego czasu, kontrola zgodności losowań |
| 005cab80 | `LP_MATCH_SESSION_calculate_incidents` | liczy mecz z wyprzedzeniem, drugi przebieg kontrolny |
| 005a01a0 | `LP_MATCH_CONTROLLER_play_one_match_update` | wykrywa rozjazd meczu i odtwarza go od początku |
| 0082e6a0 | `LP_MT19937_rand_below` | losowanie z zakresu [0, n) (Mersenne Twister) |
| 0082e5f0 | `LP_MT19937_regenerate` | odnowienie stanu generatora |
| 0082e7f0 | `LP_MT19937_init_by_seed` | inicjalizacja stanu z ziarna |
| 0082e840 | `LP_RNG_set_seeds` | ustawienie dwóch ziaren |
| 0082e990 | `LP_RNG_ctor_seed_from_tickcount` | konstruktor generatora z ziarnem z zegara systemu |
| 0082e730 | `LP_RNG_rand_below_thunk` | przejście do losowania |
| 0082e970 | `LP_RNG_reseed_thunk` | przejście do ustawienia ziaren |
| 00b201d0 | `LP_rand_range` | losowanie z przedziału [a, b) |
| 00b428a0 | `LP_MATCH_PLAYER_rand_below` | losowanie z generatora meczu (z obiektu zawodnika) |
| 00b428b0 | `LP_MATCH_PLAYER_rand_range` | losowanie z przedziału (z obiektu zawodnika) |
| 00b60e70 | `LP_MATCH_PLAYER_action` | wykonanie bieżącej akcji zawodnika (ogromny przełącznik) |
| 00b798d0 | `LP_MATCH_PLAYER_action_code_to_name` | kod akcji na nazwę `ME_*` |
| 00b42ed0 | `LP_MATCH_PLAYER_plan_run_path` | tor biegu: przyspieszenie, skręt, koszt wysiłku |
| 00b44d20 | `LP_MATCH_PLAYER_change_condition` | zmiana kondycji w meczu |
| 00b88bf0 | `LP_MATCH_PLAYER_add_rating_points` | punkty do oceny meczowej i wahania morale |
| 00b8a230 | `LP_MATCH_PLAYER_set_next_decision_time` | kiedy zawodnik podejmie następną decyzję |
| 00b79830 | `LP_MATCH_PLAYER_add_commentary_event` | zgłoszenie zdarzenia komentarza |
| 00b277c0 | `LP_MATCH_event_happened_recently` | czy zdarzenie było niedawno (komentarz, dźwięk) |
| 00b42980 | `LP_MATCH_PLAYER_get_match_ball` | wskaźnik na piłkę meczu |
| 00b4d3e0 | `LP_MATCH_PLAYER_calc_pressure` | liczenie presji rywali na zawodniku |
| 00b1fcf0 | `LP_MATCH_PLAYER_get_pressure` | odczyt presji (liczy, gdy nieaktualna) |
| 00b5ef60 | `LP_MATCH_PLAYER_on_gain_possession` | przejęcie piłki: statystyki, oceny, pierwszy kontakt |
| 00b56880 | `LP_MATCH_PLAYER_find_best_space` | szukanie najlepszego wolnego miejsca wokół zawodnika |
| 00b7b1e0 | `LP_MATCH_PLAYER_calc_match_mood_modifier` | nastrój i motywacja w meczu |
| 00b52130 | `LP_MATCH_PLAYER_roll_mental_state` | ponowne losowanie bieżących wartości cech psychicznych |
| 00b75dd0 | `LP_MATCH_PLAYER_roll_challenge_injury` | losowanie urazu po starciu |
| 00b70bd0 | `LP_MATCH_BALL_plot_bounce` | wyliczenie toru piłki z odbiciami, słupkiem, wiatrem |

Nazwy nadane w sesji 2 (37 funkcji) są w tabeli "Nowe nazwy w Ghidrze (sesja 2)" na końcu pliku.

## 1. Główna pętla meczu i krok czasu

- **Krok czasu.** Mecz to licznik kroków w obiekcie `MATCH`. Funkcja `LP_MATCH_play_to_time_tick` (00b37800) przy każdym
  wywołaniu przetwarza jeden krok i zwiększa licznik o jeden; pętla nadrzędna woła ją aż do zadanego czasu
  (`LP_MATCH_SESSION_play_match_to_time`, 005cae70). [SPRAWDZONE]
- **Rozdzielczość czasu.** Przeliczenie minut i sekund na kroki w tej funkcji pokazuje kilka kroków na sekundę gry;
  część czynności (np. dźwięk tłumu) dzieje się co stałą liczbę kroków, a nie w każdym. [SPRAWDZONE: 00b37800, fragment
  z przeliczeniem minut i sekund oraz warunek co n kroków]
- **Górny limit czasu.** Pętla ma twardy limit kroków (z zapasem na dogrywkę); po nim mecz jest zamykany. [SPRAWDZONE: 00b37800]
- **Fazy meczu.** Pole flag w `MATCH` koduje część meczu (czas podstawowy albo dogrywka, pierwsza albo druga połowa).
  Na końcu każdej części wywoływana jest inna funkcja zamknięcia (00b32b30, 00b32f60, 00b33c00, 00b341d0). [SPRAWDZONE: rozgałęzienie
  w 00b37800]; to, która funkcja odpowiada której połowie, jest [INTERPRETACJA] z układu bitów.
- **Doliczony czas.** Przerwy w grze (gole, zmiany, urazy) dopisują czas do licznika doliczonego; przy końcu połowy
  dochodzi losowa część (w drugiej połowie czasu podstawowego dodatkowe losowanie), wynik jest zaokrąglany do pełnych minut,
  przycinany od góry, a w nowszej wersji silnika górna część jest jeszcze losowana. Doliczony czas jest ogłaszany zdarzeniem.
  [SPRAWDZONE: 00b37800, fragment przed `FUN_00599500`; warunek drugiej połowy w 00b20210]
- **Skróty (highlights) a pełny mecz.** Symulacja zawsze liczy każdy krok; tryb skrótów wpływa tylko na to, które fragmenty
  są pokazywane. `MATCH` ma tablicę z wartością dla każdego kroku meczu (zerowana w `LP_MATCH_setup_seed_kickoff`), do której
  zdarzenia dopisują "ciekawość" (np. zmiana posiadania zwiększa licznik bieżącego kroku w `LP_MATCH_PLAYER_on_gain_possession`).
  Pętla pomija wyświetlanie kroków bez wartości. [SPRAWDZONE: 00b2c4e0 zerowanie, 00b5ef60 zapis, 00b37800 odczyt];
  dokładny próg wyboru skrótu [INTERPRETACJA].
- **Mecz liczony z wyprzedzeniem.** `LP_MATCH_SESSION_calculate_incidents` (005cab80) liczy mecz do przodu względem tego,
  co ogląda gracz, a potem gra drugi egzemplarz od początku i porównuje końcowy licznik losowań; jeśli się różni, liczy trzeci
  raz i bierze trzeci wynik. [SPRAWDZONE: 005cab80 i napis 00d363f8]. Wynik nie jest "ustalany", tylko wyliczany wcześniej
  tym samym procesem; nie widać korekty przebiegu pod wynik. [INTERPRETACJA: nie przejrzano wszystkich wywołań]
- **Rozjazd po zmianie taktyki.** `LP_MATCH_CONTROLLER_play_one_match_update` (005a01a0) porównuje licznik losowań
  z serwerem; przy różnicy tworzy nowy `MATCH`, ustawia te same ziarna i odgrywa mecz od początku do bieżącego kroku.
  [SPRAWDZONE: 005a01a0, napisy 00d2fc40, 00d2fa00, 00d36528]
- **Przygotowanie meczu.** `LP_MATCH_setup_seed_kickoff` (00b2c4e0) zeruje stan, ustawia generator z dwóch zapisanych ziaren,
  buduje siatkę stref boiska, losuje drużynę rozpoczynającą i losuje kąty (najpewniej kierunek wiatru). [SPRAWDZONE: 00b2c4e0];
  "wiatr" [INTERPRETACJA, zgodne z użyciem w torze piłki i biegu, patrz rozdz. 5].
- **Wersje silnika w jednym pliku.** W wielu miejscach zachowanie zależy od numeru wersji zapisanego w `MATCH`
  (stare i nowe wzory obok siebie). [SPRAWDZONE: liczne porównania pola wersji, np. 00b42ed0, 00b4d3e0, 00b52130, 00b7b1e0];
  cel (odtwarzanie starych zapisów meczów) [INTERPRETACJA].

## 2. Ruch zawodników, pozycje, presja

- **Zachowania bez piłki jako nazwane akcje.** Kod akcji zawodnika ma nazwę z tabeli `ME_*` (`LP_MATCH_PLAYER_action_code_to_name`,
  00b798d0, napisy 00ef2d00 do 00ef4300). Grupy [SPRAWDZONE]:
  - ruch: na pozycję z taktyki, w wolne pole, do piłki, po odbiór podania, do krycia zawodnika, "trzymaj dystans" od rywala
    z piłką lub od odbierającego, doskok do rywala z piłką, krycie przestrzeni między rywalami, za piłkę, wyjście na pozycję
    nie na spalonym, podejście linią (`PUSH_UP`), w kanał, zakładka (overlap), bieg po podanie zwrotne, do dobitki,
    przechwyt górnej piłki, bramkarz skraca kąt;
  - wiele akcji ma wersję "kontynuuj" (decyzja trwa kilka kroków, a nie jeden);
  - osobne zestawy ustawień przy rożnych, wolnych bezpośrednich i pośrednich, autach (atak i obrona, np. mur, słupki,
    krycie wysokiego, krycie niskiego, "na skraj pola karnego", "przeszkadzaj bramkarzowi");
  - kody "nie chce mi się" i "za zmęczony" (brak akcji z powodu zaangażowania albo kondycji).
- **Kiedy zawodnik decyduje.** Zawodnik ma czas następnej decyzji; `LP_MATCH_PLAYER_set_next_decision_time` (00b8a230)
  przesuwa go o podaną liczbę kroków. Akcja trwa do tego czasu. [SPRAWDZONE]; od czego zależy długość (np. od decyzji,
  przewidywania) [INTERPRETACJA, nie sprawdzono wywołań].
- **Tor biegu (bezwładność).** `LP_MATCH_PLAYER_plan_run_path` (00b42ed0) wylicza z góry tablicę pozycji na kolejne kroki:
  prędkość rośnie stopniowo do maksimum (przyspieszenie z atrybutu), kierunek zmienia się o ograniczony kąt na krok,
  a im ostrzejszy zakręt względem obecnego kierunku, tym mniejsza zachowana prędkość (zależne od dwóch atrybutów, najpewniej
  zwinność i równowaga). Bramkarz ma osobne reguły. Bieg ma koszt wysiłku na krok, który rośnie przy biegu pod wiatr.
  Pozycje są w liczbach całkowitych ze stałym przecinkiem, kąty w stopniach, sinus i cosinus z tabel.
  [SPRAWDZONE: 00b42ed0, tabele w pamięci od 012152b0 i pliki `tables/*.mdt`]; przypisanie pól do konkretnych atrybutów
  [INTERPRETACJA].
- **Pozycje z taktyki.** Pliki taktyk (`preset_tactics/*.tac`) mają dla każdego zawodnika zestaw par współrzędnych ułożonych
  jak mała siatka punktów kotwicznych. [SPRAWDZONE: odczyt bajtów pliku]. Że to pozycje zależne od miejsca piłki (punkt
  docelowy zawodnika przesuwa się z piłką) [INTERPRETACJA, nie znaleziono funkcji czytającej].
- **Siatka stref.** `MATCH` dzieli boisko na zgrubną prostokątną siatkę pól; dla każdego pola trzyma liczniki zawodników
  obu drużyn i czas ostatniego użycia. Siatkę budują `LP_MATCH_setup_seed_kickoff` (00b2c4e0), używa jej szukanie miejsca
  (00b56880). [SPRAWDZONE]; związek z panelem "action zones" (`PITCH_ACTION_ZONES`, `MATCH_ACTION_ZONES_PANEL`) [INTERPRETACJA].
- **Szukanie wolnego miejsca.** `LP_MATCH_PLAYER_find_best_space` (00b56880) sprawdza punkty na okręgu wokół zawodnika
  (krok kąta i promień częściowo losowe, zależne od cech zawodnika) i ocenia każdy: kara za zagęszczenie pola siatki
  (rośnie szybciej niż liniowo), kara za rywali w pobliżu, premia za kierunek na bramkę, premia za zgodność ze skrzydłem
  wskazanym w instrukcjach, uwaga na linię spalonego i linię obrony, unikanie kolizji z partnerem. Wybiera najlepszy punkt
  powyżej progu. [SPRAWDZONE]
- **Presja.** `LP_MATCH_PLAYER_calc_pressure` (00b4d3e0): suma wkładów rywali w zasięgu (bliżej = więcej), dodatkowo za rywali
  przed zawodnikiem i za tych, którzy właśnie doskakują; potem losowe zmniejszenie zależne od cech psychicznych (opanowanie
  pomaga "nie czuć" presji). Wynik jest w pamięci podręcznej do końca kroku. [SPRAWDZONE]
- **Pressing i krycie** są akcjami bez piłki (doskok, krycie, "trzymaj dystans"). Kto i kiedy wybiera doskok [nie ustalono].

## 3. Decyzje zawodnika z piłką

- **Opcje** (kody akcji przy piłce, 00b798d0) [SPRAWDZONE]: zwykłe podanie, podanie w pole karne, w kanał, długie na skraj
  pola karnego, dośrodkowanie do zawodnika albo w pole, wybicie (zwykłe, do połowy, w kanał, przewrotką), podanie głową,
  zgranie, prowadzenie piłki, obrót z piłką, przytrzymanie, zagranie przed siebie i bieg, strzał (kilka rodzajów: siła,
  plasowany, lob, podkręcony, z woleja, przewrotka, główki, karne z kilkoma wariantami), minięcie bramkarza, symulacja
  ("TAKE_A_DIVE"), wybicie na aut przy urazie, podanie z rozpoczęcia, wyrzut bramkarza.
- **Przyjęcie piłki.** Przy przejęciu (`LP_MATCH_PLAYER_on_gain_possession`, 00b5ef60) zawodnik może wybrać "zrób sobie
  miejsce przy przyjęciu" albo "przyjmij w biegu". Decyduje porównanie kilku losowań: losowanie bazowe minus losowanie
  zależne od presji, wobec losowania zależnego od morale w meczu. Punkt docelowy przyjęcia bierze z szukania miejsca.
  [SPRAWDZONE]
- **Wybór akcji.** Główny wybór odbywa się w `LP_MATCH_PLAYER_action` (00b60e70) i funkcjach wołanych z niej. To jeden
  ogromny przełącznik po kodzie akcji, z wieloma losowaniami (dziesiątki wywołań generatora). Komunikat diagnostyczny
  "No decision found" (00ef2bc0) jest zgłaszany, gdy żadna gałąź nie wybrała akcji. [SPRAWDZONE]. Czy wybór jest
  przez punktację opcji i wybór najlepszej, czy przez progi losowe [INTERPRETACJA: z tego, co widać, przeważają
  sekwencje warunków "jeśli losowanie z atrybutu > próg", a nie jawne porównanie wszystkich opcji].
- **Cechy psychiczne w danej chwili.** `LP_MATCH_PLAYER_roll_mental_state` (00b52130) co jakiś czas losuje bieżące wartości
  kilku cech (z bazowych atrybutów skalowanych do setek), z częstością zależną od innej cechy (najpewniej konsekwencji)
  i nastroju; w nowszej wersji na częstość wpływa też bieżący wynik i ranga meczu. Decyzje używają tych "chwilowych" wartości.
  [SPRAWDZONE: mechanizm]; [INTERPRETACJA: które to cechy].
- **Nastrój i motywacja.** `LP_MATCH_PLAYER_calc_match_mood_modifier` (00b7b1e0) liczy modyfikator w obu kierunkach z ukrytych
  cech (np. odporność na presję, ważne mecze, profesjonalizm), z różnicy reputacji drużyn, z bieżącej różnicy bramek,
  z derbów i rangi, z sytuacji zawodnika (np. niezadowolenie, powrót do byłego klubu). Wynik jest przycinany. [SPRAWDZONE:
  mechanizm]; [INTERPRETACJA: dokładne znaczenie pól].
- **Morale w meczu.** Duże zdarzenia (wpis punktów do oceny) losowo podnoszą albo obniżają skalę morale zawodnika
  (`LP_MATCH_PLAYER_add_rating_points`, 00b88bf0). [SPRAWDZONE]

## 4. Rozstrzyganie: podania, odbiory, pojedynki, strzały, obrony

- **Wyniki pojedynków jako kody.** Tabela kodów ma osobne wyniki: nieudane przyjęcie, przegrany pojedynek, nieudany
  przechwyt, nieudany odbiór, przegrane wejście barkiem, przyjęcie i zatrzymanie; po stronie bramkarza: obrona złapana,
  złapana nisko, niezłapana, muśnięcie, chwyt, piąstkowanie, "rozrzucenie" piłki, brak obrony; po stronie obrońcy:
  odbiór blokiem, wślizg, wejście barkiem, wymuszenie straty, wybicie z linii. [SPRAWDZONE: 00b798d0]
- **Kto przejmuje piłkę.** `LP_MATCH_PLAYER_on_gain_possession` (00b5ef60) rozpoznaje, czy piłkę przejął partner podającego
  (podanie udane, podanie kluczowe, asysta przy wejściu w pole karne) czy rywal (przechwyt), dopisuje statystyki i punkty
  oceny obu stron oraz "momentum" drużyny. [SPRAWDZONE]
- **Statystyki zawodnika w meczu** (nazwy pól widoku, 00d50900 do 00d50b10) [SPRAWDZONE]: podania próbowane i udane,
  podania kluczowe, odbiory próbowane i wygrane, główki próbowane i wygrane, główki kluczowe, przechwyty, rajdy z piłką,
  spalone, faule popełnione i wywalczone, asysty, strzały i celne, kondycja, ocena.
- **Strzał i obrona.** Rodzaje strzału są kodami (rozdz. 3); bramkarz ma akcje "ruch do obrony", "ruch do obrony karnego",
  "czekaj na przechwyt", "skróć kąt". Sam wzór na gola [nie ustalono: nie znaleziono funkcji rozstrzygającej strzał].
- **Atrybuty.** Atrybuty zawodnika są skopiowane do pól obiektu `MATCH_PLAYER` (część w skali do setek); nazw pól nie
  ma w pliku, więc przypisanie pole = atrybut jest [INTERPRETACJA] tam, gdzie je podano.

## 5. Piłka i boisko

- **Tor piłki liczony z góry.** `LP_MATCH_BALL_plot_bounce` (00b70bd0) wypełnia tablicę punktów toru (pozycja, wysokość,
  znacznik) na kolejne kroki. Wysokość opada i piłka się odbija, każde odbicie traci energię, po odbiciach toczy się.
  Gdy piłka jest w powietrzu, wiatr ją znosi proporcjonalnie do siły wiatru i wysokości. [SPRAWDZONE]
- **Bramka i słupki.** Funkcja sprawdza przecięcie linii bramkowej: między słupkami i poniżej poprzeczki to gol, trafienie
  w okolicę słupka albo poprzeczki daje odbicie pod losowym kątem z ograniczeniami (żeby nie wróciło w tę samą stronę),
  wyjście poza linie to aut albo róg albo wybicie. Jest komunikat o braku miejsca w tablicy toru. [SPRAWDZONE: 00b70bd0,
  napis 00ef2c38]
- **Piłka przy nodze.** Plik `ball_at_feet_offsets.mdt` i napis `MATCH::ball_at_feet_offsets()` (00eee264): przesunięcia
  piłki względem prowadzącego. [SPRAWDZONE: istnienie]; [INTERPRETACJA: użycie przy prowadzeniu i animacji].
- **Tabele matematyczne.** Kąty, odległości, pierwiastki, kierunki są brane z tabel w plikach `tables/*.mdt`, wczytywanych przy
  starcie (napisy 00eee100 do 00eee2fc). Zamiast liczyć trygonometrię, silnik czyta tabele. [SPRAWDZONE]
- **Siatka stref**: rozdz. 2.

## 6. Kondycja, urazy, faule, kartki, stałe fragmenty, spalony

- **Kondycja.** `LP_MATCH_PLAYER_change_condition` (00b44d20) zmienia kondycję o koszt wysiłku przeskalowany ustawieniem
  meczu; spadek jest łagodzony przez atrybut (najpewniej wytrzymałość). Zawodnik ma pamięć wysiłku z ostatnich kroków
  (bufor kołowy) i sumę tego okresu, czyli rozróżnia zmęczenie bieżące (ostatnie sprinty) od całkowitego. [SPRAWDZONE];
  który atrybut [INTERPRETACJA]. Gdy kondycja spada, bieg kosztuje więcej (część wzoru w 00b42ed0) [SPRAWDZONE].
- **Uraz po starciu.** `LP_MATCH_PLAYER_roll_challenge_injury` (00b75dd0): szansa urazu zależy od rodzaju akcji rywala
  (najgroźniejsze wejście obiema nogami, potem wślizg, kopnięcie, łokieć, faule mniej groźne, szarpanie za koszulkę
  bardzo rzadko), od podatności na urazy zawodnika i od ustawień meczu (najpewniej boisko i pogoda). Wynik to stopień urazu.
  [SPRAWDZONE]. Na początku `LP_MATCH_PLAYER_action` jest wywołanie tej funkcji i dalsze losowanie zgłoszenia urazu jako
  zdarzenia. [SPRAWDZONE: 00b60e70, początek]
- **Faule jako akcje.** Kody: zagranie ręką, szarpanie, blokowanie, wejście obiema nogami, podcięcie, pchnięcie, łokieć,
  uderzenie pięścią, uderzenie głową, kopnięcie, odepchnięcie, "patrzenie w oczy", dyskusja z sędzią, obraza sędziego
  i liniowego, popchnięcie i uderzenie sędziego, kopnięcie piłki po gwizdku, symulacja. [SPRAWDZONE: 00b798d0]
- **Kartki i sędzia.** Klasa `MATCH_REFEREE` istnieje, zdarzenia kartek są w `events.cfg` (żółta, druga żółta, czerwona,
  czerwona za faul taktyczny, za rękę). Wzoru na kartkę i wpływu sędziego [nie ustalono].
- **Spalony.** Kod akcji "wyjdź na pozycję" i "zabłąkany na spalonym" oraz znacznik spalonego na piłce przy podaniu
  (komentarz "sam na sam" ma wersję "nielegalną", gdy znacznik jest ustawiony). [SPRAWDZONE: 00b798d0, 00b5ef60].
  Sędzia liniowy jako klasa (`MATCH_LINESMAN`) istnieje; zdarzenia "apelacja o karnego odrzucona, ale liniowy przyznał"
  i podobne są w `events.cfg`. Mechanizm błędu liniowego [nie ustalono].
- **Stałe fragmenty.** Bogaty zestaw ról przy rożnych, wolnych i autach (rozdz. 2), osobne kody strzału z wolnego i karnego,
  "podejdź do wykonania", "cofnij się do wykonania", "czekaj na wybór akcji przy stałym fragmencie". [SPRAWDZONE]
- **Komentarz.** `events.cfg` ma kilkaset zdarzeń w wielu językach (w tym polskim), każde z kilkoma wariantami tekstu
  na żywo i do raportu. Numer zdarzenia w kodzie to stały przesunięty indeks na tej liście. [SPRAWDZONE: zgodność dwóch
  sąsiednich zdarzeń "sam na sam" i "sam na sam nielegalnie" z kodem w 00b5ef60]

## 7. Generator liczb losowych

- **Typ.** Mersenne Twister (MT19937): inicjalizacja stanu z ziarna, odnowienie stanu, temperowanie wyniku; wynik skalowany
  mnożeniem do zakresu [0, n). [SPRAWDZONE: 0082e6a0, 0082e5f0, 0082e7f0]
- **Ziarna.** Domyślny konstruktor bierze ziarna z zegara systemu (`GetTickCount`). [SPRAWDZONE: 0082e990]. Mecz ma własny
  generator w obiekcie `MATCH`, ustawiany na początku meczu z dwóch zapisanych ziaren (`LP_MATCH_setup_seed_kickoff`).
  [SPRAWDZONE]
- **Determinizm.** Licznik pozycji generatora w `MATCH` (w komunikatach "random index") służy jako suma kontrolna
  przebiegu: ten sam licznik na końcu oznacza ten sam mecz. [SPRAWDZONE: 005cae70, 005a01a0, 005cab80]
- **Jeden strumień na wszystko.** Wszystkie losowania meczu (ruch, decyzje, urazy, komentarz, tor piłki przy słupku)
  idą z jednego strumienia. [SPRAWDZONE dla wywołań przez `LP_MATCH_PLAYER_rand_below`]; [INTERPRETACJA dla miejsc wołających
  generator bez jawnego obiektu].

## Słabości i błędy silnika FM2005

1. **Brak zabezpieczenia zakresu losowania.** Losowanie z zakresu zero albo ujemnego nie jest blokowane: dla zera zwraca
   zawsze zero, dla ujemnego liczbę ujemną. W `LP_MATCH_PLAYER_roll_challenge_injury` warunek "uraz, gdy wynik losowania
   równa się zero" przy zakresie zero daje uraz zawsze, a przy ujemnym prawie nigdy. Zakres zależy od ustawień meczu
   i podatności zawodnika, więc przy skrajnych wartościach szansa skacze z małej do pewności. [SPRAWDZONE: 0082e6a0, 00b75dd0];
   czy takie wartości występują w praktyce [INTERPRETACJA].
2. **Jeden strumień losowy na wszystko.** Każda zmiana w dowolnym miejscu (np. dodatkowe losowanie dla komentarza)
   przesuwa wszystkie kolejne losowania, a więc i wynik. Stąd potrzeba porównywania przebiegów i odtwarzania meczu od zera.
   [SPRAWDZONE: mechanizm z 005a01a0 i 005cab80]
3. **Weryfikacja przez ponowne liczenie meczu.** Serwer liczy mecz drugi raz, a przy niezgodności trzeci i bierze trzeci,
   zamiast znaleźć przyczynę rozbieżności. To objaw niepełnego determinizmu (np. zależność od stanu spoza meczu).
   [SPRAWDZONE: 005cab80]; przyczyna [INTERPRETACJA].
4. **Ogromne funkcje i logika w rozgałęzieniach.** `LP_MATCH_PLAYER_action` ma kilkadziesiąt tysięcy bajtów kodu i dziesiątki
   losowań; trudno ocenić, jak atrybut wpływa na wynik, i łatwo o nieprzewidziane interakcje. [SPRAWDZONE: rozmiar 00b60e70]
5. **Stare i nowe wzory obok siebie** zależnie od numeru wersji silnika. Kod rośnie, a każda wersja ma inne zachowanie.
   [SPRAWDZONE: liczne porównania pola wersji]
6. **Twarde progi i przycięcia.** Wiele wartości jest przycinanych do sztywnych granic (ocena, morale, doliczony czas,
   modyfikator nastroju), a efekty pojawiają się skokowo przy przekroczeniu progu. [SPRAWDZONE: 00b88bf0, 00b37800, 00b7b1e0]
7. **Losowanie zamiast rozkładu.** Często wynik to suma kilku losowań "od zera do atrybutu" porównana z innym losowaniem;
   rozkład takich sum jest trudny do kalibracji i przewidzenia. [SPRAWDZONE: np. 00b5ef60, 00b7b1e0]
8. **Nastrój zależny od reputacji i bieżącej różnicy bramek.** Nie jest to sterowanie wynikiem (silnik nie zna przyszłości),
   ale modyfikator z reputacji drużyn może utrwalać przewagę faworyta niezależnie od gry. [SPRAWDZONE: 00b7b1e0, mechanizm];
   siła efektu [INTERPRETACJA].
9. **Mało przezroczysty wpływ atrybutów.** Atrybuty wchodzą jako górne granice losowań w wielu miejscach, bez jednego wzoru;
   to sprzyja "magicznym" atrybutom (znanym z FM2005 graczy z wysokim tempem i przyspieszeniem). [INTERPRETACJA: nie
   zmierzono, tylko wniosek z budowy kodu]
10. **Trygonometria z tabel w liczbach całkowitych.** Szybkie w 2004 roku, ale daje skoki kątów i błędy zaokrągleń.
    [SPRAWDZONE: tabele `tables/*.mdt` i odwołania z 00b42ed0]
11. **Brak sterowania wynikiem.** W przejrzanych funkcjach nie znaleziono korekty przebiegu pod wynik, sufitu goli ani
    wyniku liczonego z góry. [INTERPRETACJA: przejrzano tylko część kodu]

## Wnioski dla silnika LigaPL27

Zasada nadrzędna (rozdz. "Zasady nadrzędne", punkt 9 w `silnik-akcje.md`): silnik nie zna wyniku z góry; wynik wynika
z losowań, atrybutów, taktyki i stanu. FM2005 to potwierdza jako wykonalne: liczy krok po kroku i nie widać w nim sterowania.

| Obszar | Pomysł z FM2005 wart wzięcia (własnymi słowami) | Jak zrobić lepiej u nas | Krok planu |
|---|---|---|---|
| 1. Pętla i czas | stały krok czasu; mecz liczony do zadanego czasu; licznik losowań jako suma kontrolna | zostać przy kroku z rozdz. 2.8 (0,2 s); test "minuta po minucie = od razu do końca" (punkt 9 zasad); sumę kontrolną strumienia `:akcje` zapisywać w dzienniku pomiaru; nie liczyć meczu z wyprzedzeniem dla gracza | 0, B |
| 1. Skróty | tablica "ciekawości" dla każdego kroku, skróty to tylko wybór pokazania | ciekawość z wartości zagrożenia sektora (rozdz. 2.2) i zdarzeń, liczona w osi czasu `M.tl`; podgląd skrótów bez wpływu na symulację | B, E |
| 2. Ruch | tor biegu z przyspieszeniem, ograniczonym skrętem i utratą prędkości przy zakręcie; koszt wysiłku na krok | już mamy w rozdz. 2.8; dodać zależność zachowanej prędkości od kąta skrętu i zwinności jako płynną funkcję, bez tabel; liczby zmiennoprzecinkowe | B |
| 2. Zachowania bez piłki | lista nazwanych zachowań z wersjami "kontynuuj" i czasem następnej decyzji | jawny słownik ról (wejdź w wolne pole, kryj, doskocz, asekuruj, zakładka, w kanał, wróć) z czasem reakcji z atrybutów; decyzja co kilka kroków, a nie co krok | B, C |
| 2. Siatka stref | zagęszczenie w polach siatki jako kara przy wyborze miejsca | zamiast liczników w polach użyć mapy kontroli z rozdz. 2.9 (czas dotarcia), siatka sektorów tylko do statystyk | B |
| 2. Presja | jedna liczba presji z rywali w zasięgu, większa od tych przed zawodnikiem i doskakujących, łagodzona opanowaniem | to samo jako wzór z rozdz. 3.2, ale bez losowania odczucia presji: opanowanie wchodzi do wzoru deterministycznie, losowość tylko w rozstrzygnięciu | A, C |
| 3. Decyzje | szukanie miejsca przez ocenę punktów na okręgu; pierwszy kontakt zależny od presji i morale | wybór opcji przez użyteczność i softmax z rozdz. 3.2 (czytelne wagi zamiast kaskady progów); punkty na okręgu jako kandydaci do prowadzenia i wejścia w wolne pole | A, B |
| 3. Stan psychiczny | chwilowe wartości cech losowane co jakiś czas (dzień konia) | jedna "dyspozycja dnia" na mecz plus płynne wahania (np. błądzenie losowe z ograniczeniem) zamiast skoków; wpływ konsekwencji na amplitudę, jawny w `A_ef` z rozdz. 3.3 | A |
| 4. Rozstrzyganie | osobne kody wyników pojedynków (nieudane przyjęcie, przegrany odbiór, rodzaje obrony bramkarza) | rozstrzygnięcie z rozdz. 3.3 (`p` z różnicy atrybutów, sigmoid) i osobny wynik jakościowy (np. obrona złapana, odbita do boku, przed siebie), bo to daje dobitki i rożne | A, D |
| 5. Piłka | tor z wysokością, odbiciami, wiatrem, słupkiem i poprzeczką | piłka jako stan całkowany (pozycja, wysokość, prędkość) w tej samej osi czasu; słupek i poprzeczka z geometrii; wiatr z pogody meczu jako mały wpływ; bez tabel | B |
| 6. Kondycja | bufor wysiłku z ostatnich kroków plus suma całkowita | dwa stany: zmęczenie chwilowe (odnawia się w spokojnych fazach) i ogólne (z `zmeczenie.md`); pressing kosztuje bieżąco, nie liczyć dwa razy (ryzyko z kroku C) | C |
| 6. Urazy | szansa urazu zależna od rodzaju wejścia rywala i podatności | ta sama idea w kroku D, ale z przyciętym zakresem prawdopodobieństwa (nigdy 0 ani 1 przez błąd zakresu) i testem rozkładu urazów na 1000 meczów | D |
| 6. Stałe fragmenty | role przy rożnych, wolnych i autach (słupki, mur, krycie wysokiego, przeszkadzanie bramkarzowi, na skraj pola) | słownik ról dla `setPieces.js` z wyborem z taktyki `T.takers` i przypisaniem według atrybutów (gra głową, skoczność) | D |
| 6. Faule i kartki | faul jako akcja zawodnika (wiele rodzajów, także zachowania wobec sędziego) | faul jako skutek pojedynku z AGR, zmęczenia i instrukcji, kartka przez `card()`; rodzaj faulu do komentarza i ryzyka urazu | D |
| 6. Spalony | znacznik spalonego przy podaniu; zachowanie "wyjdź z pozycji spalonej" | linia spalonego z pozycji 2D w chwili podania, bieg za linię z RUC i DEC, akcja powrotu na pozycję legalną | C |
| 7. Losowość | Mersenne Twister, ziarno meczu, licznik jako suma kontrolna | osobne strumienie dla akcji, komentarza i reszty (rozdz. 3.9), żeby tekst komentarza nie zmieniał wyniku; każde losowanie z zakresem sprawdzanym (zabezpieczenie przed zerem i liczbą ujemną) | 0, A |
| Oceny | punkty oceny z konkretnych zdarzeń (podanie kluczowe, przechwyt, obrona), ocena jako suma punktów | składniki ocen z akcji w kroku F, z kalibracją średniej i rozrzutu na pozycję; bez sztywnych progów skokowych | F |
| Komentarz | zdarzenia komentarza z wariantami tekstu, w tym na żywo i do raportu | nasze zdarzenia z osi akcji, tekst wybierany z osobnego strumienia losowego | F |

Czego nie bierzemy: kaskad losowań porównywanych z innymi losowaniami, modyfikatora nastroju z różnicy reputacji drużyn,
dublowania wzorów zależnie od wersji, tabel trygonometrycznych, liczenia meczu z wyprzedzeniem i ponownego liczenia
przy rozbieżności.

## Czego nie udało się ustalić / co dalej

Nie ustalono (do sprawdzenia w następnej sesji):

1. Funkcji rozstrzygającej strzał i obronę bramkarza (wzór na gola). Punkt startu: gałęzie kodów strzału (od kodu
   "rodzaj strzału: domyślny") w `LP_MATCH_PLAYER_action` (00b60e70) i funkcje wołane stamtąd.
2. Wzoru udanego podania i przechwytu (gdzie powstaje tor podania i kto ma szansę go przeciąć).
3. Wzoru faulu, kartki i wpływu sędziego (klasa `MATCH_REFEREE`, zdarzenia kartek; można szukać wywołań
   `LP_MATCH_PLAYER_add_commentary_event` z numerem zdarzenia żółtej kartki).
4. Gdzie czytane są pozycje z taktyki i jak zależą od miejsca piłki (napis `MATCH_MANAGER::load_tactics()` w okolicy 00ef4600).
5. Kto i kiedy wybiera doskok (pressing), jak działa pułapka ofsajdowa i linia obrony.
6. Pełne mapowanie pól `MATCH_PLAYER` na atrybuty (warto znaleźć funkcję kopiującą atrybuty z `PLAYER` do `MATCH_PLAYER`).
7. Szczegóły przeliczenia ustawień meczu (pola w `MATCH` mnożące koszt wysiłku i szansę urazu): pogoda, murawa czy
   suwak "szybkość meczu".
8. Czy FM2005 ma przewagę własnego boiska w silniku meczowym (nie znaleziono).

Co dalej (propozycja): krótka druga sesja Ghidry na punkty 1 i 2 (strzał i podanie), bo to najważniejsze dla kroku A;
wyniki dopisać do tego pliku i do `docs/dziennik.md` z oznaczeniami [SPRAWDZONE] i [INTERPRETACJA].

## Sesja 2 (Dec 1, 2026): ruch, 1v1, 2v2, bramkarz, strzał i podanie

Zakres: tylko to, co pomaga zbudować drabinkę prototypów ruchu M1 do M5. Zasady jak wyżej: bez kodu z dekompilacji,
bez pseudokodu i bez stałych liczbowych z FM2005; adresy w Ghidrze podane do powrotu. Wszystkie nowe nazwy w Ghidrze
mają przedrostek `LP_` (lista w podrozdziale "Nowe nazwy w Ghidrze (sesja 2)"). Funkcje `LP_MATCH_PLAYER_action`,
`LP_MATCH_PLAYER_decide_off_ball` i `LP_MATCH_PLAYER_build_kick_plan` dekompilator zwraca obcięte (zbyt duże), a
`LP_MATCH_PLAYER_decide_on_ball` (00bc8000) nie daje się zdekompilować (przekroczenie czasu), więc ich opis jest niepełny.

### Streszczenie prostymi słowami (sesja 2)

1. Ruch zawodnika jest planowany z góry: przy każdej decyzji silnik wylicza listę pozycji na kolejne kroki (przyspieszanie,
   skręcanie z ograniczoną szybkością obrotu, zwalnianie na zakręcie), a potem zawodnik "odtwarza" tę listę do następnej decyzji.
2. Ta sama funkcja planowania działa też "na sucho": liczy tylko, w którym kroku zawodnik dotrze do punktu. Tak silnik sprawdza,
   czy zawodnik zdąży do piłki, a bramkarz i obrońcy wybierają punkt na torze piłki, w którym będą pierwsi.
3. Piłka po kopnięciu ma z góry wyliczony tor (wysokość, odbicia, toczenie, podkręcenie); każdy, kto chce ją przejąć,
   szuka na tym torze najtańszego punktu, a nisko lecące piłki są preferowane.
4. Gdy zawodnik dotyka piłki, osobna funkcja liczy "trudność kontaktu" (szybkość i wysokość piłki, odległość, kąt względem
   ustawienia ciała, rywale obok) i zwraca wynik: przyjęcie, nieudane przyjęcie, odbicie, główka, wybicie, blok, faul albo
   (u bramkarza) chwyt, odbicie, muśnięcie, piąstkowanie.
5. Nie ma jednego "wzoru na gola": gol wynika z toru strzału, z tego, czy bramkarz fizycznie sięga piłki (zasięg z atrybutów
   minus kara za szybkość piłki i krótki czas reakcji) i z oceny pewności rąk, która wybiera rodzaj obrony.
6. Podanie to "plan kopnięcia" (cel, siła, wysokość, podkręcenie) z losowym rozrzutem celu zależnym od atrybutów i presji;
   plan jest sprawdzany próbnym lotem piłki, a zbyt ryzykowny odrzucany.
7. W pojedynku 1 na 1 obrońca może nie atakować (trzymać dystans), gdy rywal jest szybszy albo obrońca nie jest bliżej piłki;
   wejście w piłkę rozstrzyga porównanie losowań z atrybutów, a skłonność do faulu zależy od agresji i "brudnej gry".
8. Słabości: kaskady losowań i progów, wybór "kto biegnie do piłki" według odległości zamiast czasu dotarcia, bramkarz
   ustawia się na linii do środka bramki (nie na dwusiecznej kąta), wiele zależności od numeru wersji silnika.

### S2.1. Ruch pojedynczego zawodnika (M1)

- **Plan biegu jako tablica kroków.** `LP_MATCH_PLAYER_plan_run_path` (00b42ed0) dostaje cel, prędkość docelową, flagi
  i opcjonalnie krok startowy; zapisuje do bufora zawodnika rekord na każdy krok (pozycja, ustawienie ciała, prędkość,
  koszt wysiłku) i zwraca krok dotarcia. Z krokiem startowym dopisuje plan na końcu obecnego
  (`LP_MATCH_PLAYER_plan_run_path_from_end`, 00b44cf0). [SPRAWDZONE: 00b42ed0, 00b44cf0]
- **Tryb "na sucho".** Jedna z flag wyłącza zapis do bufora; funkcja zwraca wtedy tylko krok dotarcia. Owijka
  `LP_MATCH_PLAYER_time_to_reach` (00b47380) używa tego jako "czasu dotarcia". [SPRAWDZONE: 00b42ed0, 00b47380]
- **Przyspieszenie.** Prędkość rośnie co krok o przyrost z atrybutu (najpewniej przyspieszenia), aż osiągnie prędkość docelową;
  przyrost jest mniejszy, gdy zostało jeszcze dużo kąta do obrotu. Jest dolna granica prędkości. [SPRAWDZONE: 00b42ed0];
  nazwa atrybutu [INTERPRETACJA].
- **Skręt i utrata prędkości.** Kierunek zmienia się co krok najwyżej o "szybkość obrotu" zawodnika, liczoną przy starcie meczu
  z atrybutu (najpewniej zwinności) w `LP_MATCH_PLAYER_setup_match_attributes` (00b50050). Prędkość na starcie planu jest
  przycinana tym mocniej, im większy kąt między obecnym kierunkiem a celem. Zawodnik z piłką ma szybkość obrotu skalowaną
  atrybutem (najpewniej prowadzenia piłki), nie mniej niż połowa normalnej. [SPRAWDZONE: 00b42ed0, 00b50050]
- **Bieg bokiem i tyłem.** Flagi wybierają, gdzie zawodnik patrzy: na piłkę, na bramkę, na punkt między celem a piłką, na rywala.
  Gdy ustawienie ciała różni się od kierunku biegu, maksymalna prędkość spada proporcjonalnie do różnicy kątów, łagodzona dwoma
  atrybutami (najpewniej zwinność i równowaga). Osobny tryb dodaje przesunięcie boczne co krok (krok odstawny). To mechanizm
  "jockeyingu" i cofania się obrońcy. [SPRAWDZONE: 00b42ed0]; nazwy atrybutów [INTERPRETACJA].
- **Łuk zamiast linii; obrót na końcu.** Przy dłuższym biegu pierwszy kierunek jest średnią kierunku do celu i kierunku
  "następnego" punktu, więc tor lekko się wygina. Na końcu zawodnik obraca się w miejscu do żądanego ustawienia. [SPRAWDZONE: 00b42ed0]
- **Zatrzymanie, dotarcie, ponowne planowanie.** Pętla kończy się, gdy minęła szacowana liczba kroków i zawodnik jest blisko celu.
  Plan może też urwać się po stałej liczbie kroków (krótki plan) albo w kroku przejęcia piłki (synchronizacja z torem piłki).
  Plan jest liczony od nowa przy nowej decyzji (`LP_MATCH_PLAYER_set_next_decision_time`, 00b8a230); akcje "kontynuuj"
  najpierw sprawdzają, czy cel istotnie się zmienił. [SPRAWDZONE: 00b42ed0, 00b60e70]
- **Prędkości robocze.** Chód (`LP_MATCH_PLAYER_get_walk_speed`, 00b42370), trucht (`LP_MATCH_PLAYER_get_jog_speed`, 00b42320),
  pośrednia (`LP_MATCH_PLAYER_get_mid_speed`, 00b46880), sprint (`LP_MATCH_PLAYER_get_sprint_speed`, 00b422a0). Wszystkie zależą
  od atrybutu szybkości i spadają, gdy suma wysiłku z ostatnich kroków przekroczy próg; sprint ma dodatkową karę z metody
  wirtualnej. Często prędkość jest losowana między dwoma poziomami (`LP_rand_between_speeds`, 00b42920). [SPRAWDZONE];
  co oznacza kara z metody wirtualnej (najpewniej prowadzenie piłki) [INTERPRETACJA].
- **Koszt wysiłku na krok.** Rośnie z prędkością i z kątem biegu pod wiatr, maleje z atrybutem kondycji naturalnej; trafia do
  bufora zmęczenia chwilowego. [SPRAWDZONE: 00b42ed0]
- **Atrybuty meczowe.** `LP_MATCH_PLAYER_setup_match_attributes` (00b50050) wypełnia pola `MATCH_PLAYER` wartościami z
  `LP_MATCH_PLAYER_get_effective_attribute` (00b4e760): atrybut bazowy plus poprawki z kondycji, zmęczenia chwilowego,
  nastroju i presji, potem jedna z kilku nieliniowych transformacji wybranych flagą. Część cech psychicznych jest uśredniana
  z wartościami lidera drużyny w proporcji do jego przywództwa. Deszcz lub śnieg obniżają szybkość, przyspieszenie i równowagę.
  [SPRAWDZONE: 00b50050, 00b4e760]; które pole to który atrybut [INTERPRETACJA: z użycia w ruchu i w pojedynkach].
- **Piłka przy nodze.** Odległości do piłki liczone są "od stopy": do pozycji zawodnika dodawane jest przesunięcie z tabeli
  zależnej od ustawienia ciała (`LP_MATCH_PLAYER_dist_from_feet`, 00b423b0; tabela od 011601d0). [SPRAWDZONE]
  Częstotliwości i długości dotknięć piłki przy prowadzeniu nie znaleziono [nie ustalono].

### S2.2. Piłka: lot, odbicia, przechwyt (M1 do M3)

- **Kopnięcie.** `LP_MATCH_BALL_kick_plot_flight` (00b726f0) dostaje cel, wysokość, siłę, podkręcenie i rodzaj zagrania.
  Czas lotu to odległość razy współczynnik ustawień meczu podzielona przez siłę. Podkręcenie przesuwa tor w bok proporcjonalnie
  do odległości, nie działa przy krótkich zagraniach i narasta stopniowo. Tor to odcinki: lot, odbicie (każde zmniejsza siłę
  i podkręcenie współczynnikami boiska), toczenie do zatrzymania. [SPRAWDZONE: 00b726f0, 00b70bd0]
- **Odczyty w kroku t.** `LP_MATCH_BALL_get_pos_at_tick` (00b6fc80), `LP_MATCH_PLAYER_get_path_pos_at_tick` (00b41a90),
  `LP_MATCH_PLAYER_dist_to_ball_at_tick` (00b86d30). [SPRAWDZONE]
- **Wybór punktu przechwytu.** `LP_MATCH_PLAYER_find_intercept_point` (00bb3740) przegląda kolejne kroki toru piłki do horyzontu
  (koniec toru, wyjście piłki, krok już zarezerwowany przez innego). Koszt punktu to odległość plus kara za wysokość piłki
  rosnąca szybciej niż liniowo; punkty ponad zasięgiem skoku (bramkarz w polu karnym: zasięg rąk) są pomijane. Zawodnik
  z dobrym przewidywaniem (losowanie z dwóch atrybutów) sprawdza trybem "na sucho", czy zdąży: zapas czasu obniża koszt,
  spóźnienie mocno go podnosi. Słabszy ocenia tylko odległość. Wybiera najtańszy punkt, a gdy nic nie pasuje, miejsce
  zatrzymania piłki. [SPRAWDZONE: 00bb3740]
- **Decyzja "biegnę przechwycić".** W `LP_MATCH_PLAYER_decide_off_ball` (00bd6660) zawodnik wybiera przechwyt (zwykły albo górnej
  piłki), gdy jego czas dotarcia nie jest późniejszy niż przejście piłki ani niż najlepszy czas już zgłoszony; biegnie sprintem,
  cel korygowany o przesunięcie stopy. [SPRAWDZONE: fragment 00bd6660]
- **Rejestr "kto pierwszy".** `MATCH` trzyma jednego zgłoszonego przechwytującego i jego krok; nowy zawodnik zastępuje go, gdy ma
  wcześniejszy krok (przy remisie decyduje przydział krycia i odległość). W trakcie biegu cel jest losowo przesuwany, gdy losowanie
  z odległości przekroczy sumę dwóch atrybutów (błąd oceny toru). [SPRAWDZONE: 00b60e70, case przechwytu]
- **"Kto z drużyny goni piłkę".** `LP_MATCH_PLAYER_is_team_ball_chaser` (00b76900) z `LP_MATCH_TEAM_nearest_to_point_at_tick`
  (00b9fab0): jeden gracz najbliższy piłce według planowanych pozycji, tylko odległość. [SPRAWDZONE]

### S2.3. Pojedynek 1 na 1 (M2)

- **Kontakt z piłką.** `LP_MATCH_PLAYER_resolve_ball_contact` (00b53ac0) buduje "trudność" z: szybkości piłki (z dodatkiem, gdy
  piłka przed chwilą odbiła się lub została zagrana), wysokości piłki względem zasięgu skoku (`LP_MATCH_PLAYER_jump_reach_height`,
  00b77730), odległości od piłki i kąta między lotem piłki a ustawieniem ciała (piłka "zza pleców" trudniejsza), łagodzonej
  losowaniem z atrybutu pierwszego kontaktu albo prowadzenia. Trudność ponad tolerancję daje nieudane przyjęcie. Funkcja zwraca
  też "wynik rywalizacji" do porównania kilku zawodników przy tej samej piłce. [SPRAWDZONE: 00b53ac0]
- **Rywal obok przy przyjęciu.** Rywale blisko piłki i w podobnym kierunku są porównywani atrybutem (najpewniej siłą)
  i odległościami; przewaga rywala daje "nieudane przyjęcie i zatrzymanie" albo faul. [SPRAWDZONE]; atrybut [INTERPRETACJA].
- **Obrońca: atak czy trzymanie dystansu.** Obrońca nie wchodzi w piłkę (zostaje przy trzymaniu dystansu), gdy nie jest
  zaangażowany i jest dalej od piłki niż rywal o więcej niż margines z atrybutu odbioru, albo gdy rywal jest szybszy, bliżej
  piłki i ma wysoką cechę techniczną (w nowszej wersji także kąt ustawienia). [SPRAWDZONE: 00b53ac0, końcowa część]
- **Wynik odbioru.** Wynik rywalizacji obrońcy to losowanie z atrybutu odbioru minus trudność, minus iloczyn losowań z siły
  i równowagi rywala dzielony przez jego odległość od piłki. Piłka w zasięgu bez wyciągania: odbiór blokiem, w przeciwnym razie
  wślizg. [SPRAWDZONE: 00b53ac0]; miejsce porównania wyników kilku zawodników [INTERPRETACJA: pętla kroku 00b37800].
- **Faul.** `LP_MATCH_PLAYER_calc_foul_propensity` (00b866b0): losowanie agresji skalowane "brudną grą", wyższe wobec rywala już
  faulowanego. Rodzaj faulu (`LP_MATCH_PLAYER_choose_foul_type`, 00b8a2b0): wejście obiema nogami przy ataku z dużego kąta od tyłu,
  popchnięcie w powietrzu, podcięcie albo blokowanie zależnie od tego, kto jest bliżej piłki. Sędzia
  (`LP_MATCH_REFEREE_judge_challenge`, 00be74e0) może zamienić wślizg lub blok w faul i ustala kartkę (surowość, symulacja,
  korzyść); drugi arbiter (`LP_MATCH_OFFICIAL_assess_incident`, 00b44e50) ocenia zdarzenie z losowym odchyleniem na korzyść
  swojej drużyny. [SPRAWDZONE]; podział ról arbitrów [INTERPRETACJA].
- **Pościg.** Doskok planuje bieg z patrzeniem na rywala i prędkością zależną od odległości (chód, trucht, sprint). Odcięcia
  drogi (bieg na punkt przed rywalem) nie znaleziono [INTERPRETACJA: 00bd6660 obcięte].

### S2.4. Gra bez piłki w 2 na 2 (M3)

- **Pozycja z taktyki zależna od piłki.** `LP_MATCH_PLAYER_get_tactic_anchor_pos` (00b5ac00) interpoluje dwuliniowo punkt z małej
  siatki kotwic taktyki (osobne zestawy z piłką i bez piłki) według położenia piłki, przesunięty mentalnością i linią obrony.
  Zamyka pytanie 4 z sesji 1. [SPRAWDZONE: 00b5ac00]
- **Korekty roli.** `LP_MATCH_PLAYER_calc_tactical_position` (00b5b5e0) poprawia punkt: krycie rywala, instrukcje, odstęp od
  partnera. [SPRAWDZONE: struktura]; szczegóły [nie przeczytano całości].
- **Wybór zachowania** w `LP_MATCH_PLAYER_decide_off_ball` (00bd6660): przechwyt, do piłki, krycie, trzymanie dystansu, doskok,
  wyjście ze spalonego, podejście linią, "puść na aut", "zostaw bramkarzowi", ruch po podanie zwrotne; każda gałąź ustawia cel,
  prędkość roboczą i czas decyzji. [SPRAWDZONE: przypisania kodów w 00bd6660]; warunki krycia człowieka kontra strefy [nie ustalono].
- **Podaj i biegnij.** Po podaniu zawodnik z pewnym prawdopodobieństwem (atrybut gry bez piłki) szuka wolnego miejsca przed sobą
  (`LP_MATCH_PLAYER_find_best_space`) i biegnie po podanie zwrotne. [SPRAWDZONE: 00b60e70, case podania]
- **Spalony przy podaniu.** `LP_MATCH_TEAM_check_offside` (00b482a0) wyznacza linię spalonego z losowym błędem oceny w chwili
  podania. [SPRAWDZONE: struktura]; nazwa [INTERPRETACJA].

### S2.5. Bramkarz (M4)

- **Skracanie kąta.** W `LP_MATCH_PLAYER_gk_decide` (00bc0670) cel bramkarza leży na prostej od punktu bramki do piłki,
  w odległości będącej częścią odległości piłki, z dolną i górną granicą; przy sam na sam wychodzi dalej zależnie od atrybutu
  wychodzenia z bramki i biegnie sprintem, poza tym prędkością pośrednią. Bliska wolna piłka: bieg do piłki. [SPRAWDZONE];
  że punktem bramki jest środek linii, a nie dwusieczna kąta [INTERPRETACJA: funkcja 00b42260].
- **Decyzja o obronie.** Ta sama funkcja wybiera przechwyt, ruch do obrony, czekanie na przechwyt i "spróbuj obronić w następnym
  kroku". [SPRAWDZONE: kody w 00bc0670]
- **Czy sięga piłki.** `LP_MATCH_PLAYER_gk_resolve_save` (00b598a0): zasięg rzutu z atrybutu bramkarskiego i losowań (zwinność,
  refleks), mniejszy, gdy bramkarz porusza się w innym kierunku niż piłka. Wymagana odległość to suma różnic w dwóch osiach plus
  kara za szybkość piłki (mała dla wolnych, szybko rosnąca dla mocnych) i za krótki czas od kopnięcia (reakcja). Piłka ponad
  zasięgiem rąk (`LP_MATCH_PLAYER_gk_reach_height`, 00b77750) jest poza zasięgiem. Gdy nie sięga: nieobronione albo próba
  w następnym kroku. [SPRAWDZONE: 00b598a0]
- **Rodzaj obrony.** Gdy sięga: wynik pewności z zapasu zasięgu, losowań z chwytania, kary za niedosięgnięcie ważonej szybkością
  piłki i kary za pogodę. Wyniki: złapanie (wysoko albo nisko), odbicie przed siebie, piąstkowanie wysokiej piłki, "rozrzucenie"
  w tłoku, muśnięcie na granicy zasięgu. [SPRAWDZONE: 00b598a0, 00b53ac0]
- **Dośrodkowania.** W wyborze punktu przechwytu bramkarz w polu karnym używa zasięgu rąk; przy wysokiej piłce i tłoku częściej
  piąstkuje. [SPRAWDZONE: 00bb3740, 00b53ac0]
- **Wybicie i wyrzut.** Kody istnieją; wyboru adresata [nie ustalono].

### S2.6. Strzał (M5)

- **Wykonanie.** Case strzałów w `LP_MATCH_PLAYER_action` (00b60e70) bierze z `MATCH` przygotowany plan strzału (cel w bramce,
  wysokość, siła, podkręcenie) i wywołuje `LP_MATCH_BALL_kick_plot_flight`; liczy strzał celny lub niecelny z toru i punkty oceny
  zależne od presji. [SPRAWDZONE]
- **Gol.** Rozstrzygają: tor piłki (przecięcie światła bramki w `LP_MATCH_BALL_plot_bounce`), dotarcie bramkarza
  (`LP_MATCH_PLAYER_find_intercept_point`, `LP_MATCH_PLAYER_gk_resolve_save`) i bloki obrońców
  (`LP_MATCH_PLAYER_resolve_ball_contact`). Osobnej "szansy na gola" nie ma. [SPRAWDZONE: łańcuch wywołań]
- **Decyzja i celowanie.** Plan strzału powstaje w `LP_MATCH_PLAYER_decide_on_ball` (00bc8000) przez
  `LP_MATCH_PLAYER_build_kick_plan` [INTERPRETACJA: 00bc8000 nie dekompiluje się; ta sama struktura planu co podanie].
  Wyboru punktu w bramce i wzoru rozrzutu strzału [nie ustalono].

### S2.7. Podanie i pierwszy kontakt (M3)

- **Plan kopnięcia.** `LP_MATCH_PLAYER_build_kick_plan` (00ba8810): rodzaj, cel, wysokość, odległość, siła losowana z przedziału
  zależnego od odległości, podkręcenie losowe ograniczone wysokością piłki. Rozrzut celu: losowe przesunięcie w obu osiach,
  większe przy niższym atrybucie technicznym (w nowszej wersji); presja zmienia wybór wariantu; cel przycinany do boiska.
  [SPRAWDZONE: fragmenty 00ba8810]
- **Próbny lot.** `LP_MATCH_evaluate_kick_plan_trial_flight` (00b2aa40) puszcza próbnie tor, liczy presję w punkcie odbioru
  i zagrożenie przechwytem; plan z wynikiem ponad próg jest odrzucany. [SPRAWDZONE: wywołania w 00b2aa40, porównanie w 00ba8810];
  dokładny sens wyniku [INTERPRETACJA].
- **Wykonanie.** `LP_MATCH_PLAYER_execute_kick_plan` (00b4f8f0) kopiuje plan, kopie piłkę, oznacza adresata, sprawdza spalonego;
  rozrzut nie jest tu dodawany. [SPRAWDZONE]
- **Pierwszy kontakt adresata** to `LP_MATCH_PLAYER_resolve_ball_contact` (S2.3), potem wybór "zrób sobie miejsce" albo
  "przyjmij w biegu" (sesja 1). [SPRAWDZONE]

### S2.8. Słabości (sesja 2)

1. **Kto goni piłkę: odległość zamiast czasu.** 00b9fab0 liczy tylko odległość, bez szybkości i ustawienia ciała. [SPRAWDZONE]
2. **Dokładny test "zdążę" tylko dla wybranych.** W 00bb3740 włącza go losowanie z atrybutów; błąd oceny jest skokowy. [SPRAWDZONE]
3. **Bramkarz na prostej do środka bramki,** a nie na dwusiecznej kąta: gorzej kryty bliższy słupek przy strzale z boku. [INTERPRETACJA]
4. **Zasięg bramkarza jako suma osi** zamiast odległości euklidesowej: piłka po przekątnej jest "dalej". [SPRAWDZONE: 00b598a0]
5. **Kaskady i iloczyny losowań** w kontakcie, odbiorze i faulu; trudne do kalibracji. [SPRAWDZONE: 00b53ac0, 00b866b0]
6. **Sztywny plan do następnej decyzji;** reakcja na zmianę toru piłki zależy od momentu decyzji. [SPRAWDZONE: 00b42ed0, 00b8a230]
7. **Liczby całkowite i tabele kątów** w planie biegu. [SPRAWDZONE: 00b42ed0]
8. **Gałęzie zależne od wersji silnika** w każdej przeczytanej funkcji obszaru. [SPRAWDZONE]
9. **Ogromne funkcje decyzji** (00bc8000 nie dekompiluje się, 00bd6660 i 00ba8810 obcięte). [SPRAWDZONE]

### S2.9. Wnioski dla prototypu ruchu M1 do M5

**M1: jeden zawodnik biegnie do celu.**
- Pomysł z FM2005: jeden planista ruchu z trybem wykonania i trybem "na sucho" (czas dotarcia); przyspieszenie z atrybutu,
  ograniczona szybkość obrotu, mniejsza prędkość przy dużym kącie skrętu oraz przy biegu bokiem i tyłem; obrót w miejscu na końcu.
- U nas lepiej: ciągła fizyka (prędkość wektorowa, osobno przyspieszenie i hamowanie, łagodne krzywe zamiast progów), liczby
  zmiennoprzecinkowe, korekta celu bez pełnego przeliczania planu; czas dotarcia liczony tą samą funkcją co ruch.
- Testy: zawodnik o SZY 18 dobiega 30 m wyraźnie szybciej niż SZY 8; wyższe przyspieszenie wygrywa sprint na 5 m przy równej
  szybkości maksymalnej; zawrót o 180 stopni trwa dłużej niż bieg prosto na ten sam dystans; bieg tyłem wolniejszy niż przodem;
  czas "na sucho" zgadza się z rzeczywistym biegiem (różnica najwyżej jeden krok); zmęczony zawodnik ma niższy sprint.

**M2: 1 na 1.**
- Pomysł: jedna funkcja chwili kontaktu (szybkość i wysokość piłki, kąt do ustawienia ciała, odległość, presja); obrońca z jawnym
  wyborem "trzymaj dystans" albo "atakuj"; blok kontra wślizg z tego, czy piłka jest w zasięgu; faul z agresji i kąta wejścia.
- U nas lepiej: atak lub dystans z porównania czasów dotarcia do piłki i jawnego ryzyka; szansa odbioru jako sigmoid różnicy
  atrybutów (odbiór kontra prowadzenie, siła, równowaga), bez iloczynów losowań; faul jako osobny wynik z czytelną szansą;
  prowadzenie z jawną odległością piłki od stopy i dotknięciami zależnymi od techniki i prędkości.
- Testy: obrońca wolniejszy od napastnika częściej trzyma dystans; piłka "luźno" przy nodze zwiększa odsetek udanych odbiorów;
  ODB 18 wygrywa z DRY 8 częściej niż odwrotnie; wślizg z tyłu daje więcej fauli niż z przodu; 1000 pojedynków daje stabilne odsetki.

**M3: 2 na 2.**
- Pomysł: punkt przechwytu wybierany po całym torze piłki (odległość, wysokość, czy zdążę); rejestr "kto pierwszy"; plan podania
  z rozrzutem i próbnym lotem; pozycja z taktyki interpolowana od piłki; podaj i biegnij.
- U nas lepiej: przechwyt wyłącznie z czasów dotarcia dla wszystkich, losowość tylko w błędzie oceny, płynnie zależna od
  przewidywania; wybór podania przez użyteczność (zysk, ryzyko przechwytu z czasów dotarcia rywali, presja) i softmax; siła
  podania dobrana do czasu dotarcia i wygodnej prędkości przyjęcia; krycie człowieka i strefy jako jawne tryby z taktyki.
- Testy: obrońca bliżej toru podania częściej przechwytuje; z dwóch zawodników jednakowo oddalonych szybszy pierwszy przy piłce;
  mocne podanie zza pleców daje więcej nieudanych przyjęć niż podanie do nogi; partner bez piłki przesuwa się z piłką zgodnie
  z siatką taktyki; obrońca strefowy nie opuszcza swojego obszaru.

**M4: bramkarz.**
- Pomysł: ustawienie na prostej bramka i piłka, głębokość zależna od odległości piłki, dalsze wyjście przy sam na sam; zasięg rzutu
  z atrybutów minus kara za szybkość piłki i czas reakcji; jakościowe wyniki obrony.
- U nas lepiej: ustawienie na dwusiecznej kąta między słupkami widzianymi z piłki, głębokość z kompromisu "zakryty kąt kontra
  ryzyko lobu"; zasięg euklidesowy, czas reakcji jako jawny parametr; kierunek odbicia przy obronie (do boku, przed siebie, nad
  poprzeczkę) jako wynik, bo z niego biorą się dobitki i rożne.
- Testy: bramkarz ustawia się na dwusiecznej kąta (odchylenie najwyżej kilka stopni); przy strzale z ostrego kąta bliższy słupek
  jest zakryty; mocny strzał w róg z bliska broniony rzadziej niż słaby w środek; REF 18 broni częściej niż REF 8 przy tym samym
  strzale; przy sam na sam bramkarz wychodzi dalej niż przy strzale z 25 m.

**M5: 2 na 2 z bramkarzem.**
- Pomysł: gol jako skutek toru piłki i fizycznego dotarcia bramkarza, nie liczba; obrona może zostawić wolną piłkę w polu karnym.
- U nas lepiej: punkt celowania w bramce z jawnego rozkładu zależnego od techniki i presji; strzał jako tor z rozrzutem kierunku
  i siły; wynik obrony z kierunkiem odbicia; dobitka jako zwykły przechwyt wolnej piłki.
- Testy: odsetek goli według odległości i kąta mieści się w tabeli kalibracji; strzał tuż poza zasięgiem bramkarza częściej
  kończy się muśnięciem niż golem; po odbiciu przed siebie bliższy napastnik częściej dobija; to samo ziarno daje ten sam przebieg.

### S2.10. Czego nie ustalono (sesja 2)

1. Wnętrza `LP_MATCH_PLAYER_decide_on_ball` (00bc8000): wybór podanie, strzał, prowadzenie; punkt w bramce; rozrzut strzału.
   Dekompilacja przekracza czas; trzeba czytać kod maszynowy fragmentami albo zwiększyć limit czasu dekompilatora.
2. Pełnej logiki krycia człowieka kontra strefy i pościgu z odcięciem drogi (00bd6660 obcięte).
3. Częstotliwości dotknięć piłki przy prowadzeniu (case prowadzenia w 00b60e70, plik `ball_at_feet_offsets.mdt`).
4. Miejsca porównania wyników rywalizacji kilku zawodników przy jednej piłce (prawdopodobnie pętla 00b37800).
5. Logiki wybicia i wyrzutu bramkarza.
6. Nazw pól atrybutów (mapa w 00b50050 jest po indeksach).

### Nowe nazwy w Ghidrze (sesja 2)

| Adres | Nowa nazwa | Co robi (skrót) |
|---|---|---|
| 00b726f0 | `LP_MATCH_BALL_kick_plot_flight` | kopnięcie: tor lotu, odbicia, podkręcenie |
| 00b6fc80 | `LP_MATCH_BALL_get_pos_at_tick` | pozycja piłki w kroku t |
| 00b41a90 | `LP_MATCH_PLAYER_get_path_pos_at_tick` | pozycja zawodnika z planu w kroku t |
| 00b86d30 | `LP_MATCH_PLAYER_dist_to_ball_at_tick` | odległość stopy od piłki w kroku t |
| 00b423b0 | `LP_MATCH_PLAYER_dist_from_feet` | odległość od stopy do punktu |
| 00b47380 | `LP_MATCH_PLAYER_time_to_reach` | czas dotarcia (plan "na sucho") |
| 00b44cf0 | `LP_MATCH_PLAYER_plan_run_path_from_end` | dopisanie planu biegu na końcu obecnego |
| 00b422a0 | `LP_MATCH_PLAYER_get_sprint_speed` | prędkość sprintu |
| 00b42320 | `LP_MATCH_PLAYER_get_jog_speed` | prędkość truchtu |
| 00b46880 | `LP_MATCH_PLAYER_get_mid_speed` | prędkość pośrednia |
| 00b42370 | `LP_MATCH_PLAYER_get_walk_speed` | prędkość chodu |
| 00b42920 | `LP_rand_between_speeds` | losowanie wartości między dwiema |
| 00b50050 | `LP_MATCH_PLAYER_setup_match_attributes` | atrybuty meczowe, szybkość obrotu, pogoda |
| 00b4e760 | `LP_MATCH_PLAYER_get_effective_attribute` | atrybut z poprawkami i transformacją |
| 00bb3740 | `LP_MATCH_PLAYER_find_intercept_point` | punkt przechwytu na torze piłki |
| 00b76900 | `LP_MATCH_PLAYER_is_team_ball_chaser` | czy to gracz drużyny wyznaczony do piłki |
| 00b9fab0 | `LP_MATCH_TEAM_nearest_to_point_at_tick` | najbliższy punktowi zawodnik drużyny |
| 00b53ac0 | `LP_MATCH_PLAYER_resolve_ball_contact` | rozstrzygnięcie kontaktu z piłką |
| 00b598a0 | `LP_MATCH_PLAYER_gk_resolve_save` | zasięg i rodzaj obrony bramkarza |
| 00b77730 | `LP_MATCH_PLAYER_jump_reach_height` | zasięg wysokości w skoku |
| 00b77750 | `LP_MATCH_PLAYER_gk_reach_height` | zasięg rąk bramkarza |
| 00bc0670 | `LP_MATCH_PLAYER_gk_decide` | decyzje bramkarza, skracanie kąta |
| 00bd6660 | `LP_MATCH_PLAYER_decide_off_ball` | wybór zachowania bez piłki |
| 00bc8000 | `LP_MATCH_PLAYER_decide_on_ball` | wybór akcji z piłką (interpretacja) |
| 00ba8810 | `LP_MATCH_PLAYER_build_kick_plan` | plan podania lub strzału z rozrzutem |
| 00b2aa40 | `LP_MATCH_evaluate_kick_plan_trial_flight` | próbny lot i ocena ryzyka planu |
| 00b4f8f0 | `LP_MATCH_PLAYER_execute_kick_plan` | wykonanie podania |
| 00b5ac00 | `LP_MATCH_PLAYER_get_tactic_anchor_pos` | punkt z siatki taktyki według piłki |
| 00b5b5e0 | `LP_MATCH_PLAYER_calc_tactical_position` | korekty pozycji taktycznej |
| 00b482a0 | `LP_MATCH_TEAM_check_offside` | linia spalonego przy podaniu (interpretacja) |
| 00b866b0 | `LP_MATCH_PLAYER_calc_foul_propensity` | skłonność do faulu |
| 00b8a2b0 | `LP_MATCH_PLAYER_choose_foul_type` | rodzaj faulu |
| 00be74e0 | `LP_MATCH_REFEREE_judge_challenge` | ocena starcia przez sędziego, kartka |
| 00b44e50 | `LP_MATCH_OFFICIAL_assess_incident` | ocena zdarzenia przez drugiego arbitra |
| 00b4b490 | `LP_MATCH_PLAYER_react_after_foul` | reakcja po faulu (kopnięcie piłki, dyskusja) |
| 00ba4080 | `LP_MATCH_TEAM_goal_celebration` | ruch drużyny przy celebracji gola |
| 00b6dfd0 | `LP_MATCH_PLAYER_prepare_set_piece_taker` | podejście do stałego fragmentu |
