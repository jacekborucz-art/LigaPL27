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
