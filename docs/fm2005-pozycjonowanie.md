# FM2005: ustawienie zespołu i gra bez piłki (sesja 3, Dec 8, 2026)

Źródło: `test manager.exe` (FM2005) w Ghidrze. Tylko opis mechanizmów własnymi słowami, bez kodu i bez liczb z FM2005.
Oznaczenia: [SPRAWDZONE] przeczytane w dekompilacji pod podanym adresem; [INTERPRETACJA] wniosek z kontekstu;
[nie ustalono] nie znaleziono albo funkcja obcięta; [SZAC] nasza szacowana liczba do kalibracji (nie z FM2005).
Uzupełnia `docs/fm2005-analiza.md` (S2.4 do S2.7) i jest wejściem etapu C z `docs/plan-mecz-wiernosc.md`.

## 1. Krótko

Każdy zawodnik ma w taktyce dwie małe siatki punktów kotwicznych: jedną na grę z piłką, drugą na grę bez piłki.
Silnik bierze punkt odniesienia piłki (często przewidywany: tam, gdzie piłka zostanie opanowana), odczytuje z siatki
punkt metodą interpolacji dwuliniowej i dopiero ten punkt poprawia: ściąga go do środka boiska, uśrednia z linią
obrony, bramką i linią środkową według roli, pilnuje odległości od piłki, krycia i spalonego, a na końcu dodaje mały
losowy błąd malejący z umiejętnościami. Raz na krok drużyna liczy wspólne linie: głębokość linii obrony, przedostatniego
zawodnika (do spalonego), najdalej wysuniętego zawodnika i kolejność zawodników według odległości od piłki. Krycie jest
mieszane: indywidualne z instrukcji albo strefowe, wybierane punktacją rywali w promieniu wokół "swojej" pozycji,
z pamięcią wyboru. Pressing nie jest decyzją zespołu: każdy zawodnik sam rozważa doskok na podstawie swojej instrukcji
doskoku, miejsca w kolejce najbliższych piłce, zmęczenia i chęci do pracy. Gra bez piłki to zestaw nazwanych akcji
(do pozycji taktycznej, do krycia, doskok, wyjście ze spalonego, wbieg w wolne pole, zakładka, bieg po podanie zwrotne),
każda z celem i prędkością dobraną do odległości.

## 2. Kształt zespołu: kotwice taktyki i położenie piłki

- **Dwie siatki kotwic na zawodnika.** `LP_MATCH_PLAYER_get_tactic_anchor_pos` (00b5ac00) czyta jeden z dwóch zestawów
  punktów (z piłką, bez piłki) i interpoluje dwuliniowo według położenia piłki zamienionego na współrzędne siatki
  (kilka kolumn w poprzek boiska, kilka rzędów wzdłuż). Wynik jest przeskalowany do wymiarów boiska; przy grze w drugą
  stronę wejście i wyjście są odbijane. [SPRAWDZONE: 00b5ac00]
- **Mentalność przesuwa punkt odniesienia piłki, nie zawodnika.** Przed odczytem siatki punkt piłki jest przesuwany
  wzdłuż boiska zależnie od mentalności (`LP_MATCH_PLAYER_get_mentality`, 00b78860), a przesunięcie jest ograniczone
  pasmem wokół wartości wyjściowej. Tryb "wszystko do ataku" i tryb "bronimy wyniku" nadpisują mentalność wartościami
  skrajnymi. Efekt: cała drużyna stoi tak, jakby piłka była wyżej albo niżej. [SPRAWDZONE: 00b5ac00, 00b78860];
  że tryby to decyzje trenera i reakcja na wynik i minutę (`LP_MATCH_PLAYER_team_in_attack_mode`, 00b779b0, porównuje
  bramki i czas) [SPRAWDZONE: odczyt wyniku i czasu w 00b779b0], dokładne znaczenie flagi trybu obrony
  (`LP_MATCH_PLAYER_team_in_defend_mode`, 00b77b10) [INTERPRETACJA].
- **Szerokość dla skrzydłowych.** Przy piłce zawodnik z odpowiednimi flagami roli i instrukcji dostaje stałe przesunięcie
  boczne od środka zależnie od strony (lewa, środek, prawa), zamiast wartości z siatki. [SPRAWDZONE: końcówka 00b5ac00];
  że to instrukcja "trzymaj szerokość" [INTERPRETACJA].
- **Punkt odniesienia piłki jest przewidywany.** `LP_MATCH_PLAYER_get_tactical_target_cached` (00b6ec10) wybiera, dla jakiej
  piłki liczyć ustawienie: przy podaniu lub wybiciu bierze pozycję piłki w kroku przejęcia przez zgłoszonego
  odbiorcę albo przechwytującego, w innych przypadkach pozycję piłki kilka kroków naprzód. W tej samej funkcji ustala
  flagę "nasza drużyna przy piłce" także wtedy, gdy piłka jeszcze leci do naszego zawodnika. Wynik jest zapamiętywany
  do końca kroku. [SPRAWDZONE: 00b6ec10]
- **Bramkarz z piłką.** Gdy piłkę trzyma bramkarz, punkt odniesienia zastępuje punkt umowny (środek szerokości i linia
  końcowa albo punkt pośredni między piłką a linią). [SPRAWDZONE: 00b6ec10]; w którą stronę rozstawia to drużynę
  [INTERPRETACJA: rozstawienie do wybicia lub cofnięcie].
- **Linie drużyny co krok.** `LP_MATCH_TEAM_update_lines` (00b9d7f0) liczy dla drużyny:
  głębokość linii obrony jako średnią głębokości najgłębiej stojących obrońców znajdujących się w strefie obronnej,
  z ograniczeniem wpływu jednego obrońcy, który odstaje od reszty; gdy brak obrońców, linię wyznacza przedostatni zawodnik.
  Zapisuje też przedostatniego zawodnika (bramkarz liczony, więc to zawodnik od spalonego), najdalej wysuniętego zawodnika,
  liczbę zawodników w tercji ataku i listę zawodników posortowaną według pola odległości, z miejscem w kolejce
  dla każdego. [SPRAWDZONE: 00b9d7f0]; że sortowane pole to odległość od piłki [INTERPRETACJA: porównania w 00bd6660,
  00bc6260].
- **Rozpoczęcie gry bez teleportu po golu.** `LP_MATCH_TEAM_place_kickoff_positions` (00b9de60) stawia zawodników
  w punktach z siatki dla piłki na środku, ściśniętych w stronę linii środkowej, we własnej połowie i poza kołem,
  z drobnym losowym rozrzutem. Wersja po golu `LP_MATCH_TEAM_walk_to_kickoff_positions` (00b9e8e0) liczy te same punkty,
  ale zawodnicy idą do nich zaplanowanym biegiem w tempie chodu. Wykonawców rozpoczęcia wybiera priorytet roli.
  [SPRAWDZONE: 00b9de60, 00b9e8e0]

## 3. Jak zawodnik wybiera pozycję bez piłki (wzór słowami)

`LP_MATCH_PLAYER_calc_tactical_position` (00b5b5e0), wołana przez 00b6ec10 i z decyzji 00bd6660. [SPRAWDZONE: cała funkcja,
gałęzie zależne od wersji silnika pominięte w opisie]

1. **Punkt z siatki** dla punktu odniesienia piłki i fazy (z piłką albo bez piłki).
2. **Poprzecznie:** punkt z siatki lekko ściągany do środka szerokości boiska (zawężenie bloku). W pewnych fazach
   (np. piłka blisko naszej bramki) ściąganie do środka jest mocniejsze. [SPRAWDZONE]
3. **Wzdłuż boiska:** średnia ważona kilku wartości: głębokość z siatki, własna linia bramkowa, linia środkowa
   i, dla obrońców, wspólna linia obrony drużyny. Wagi zależą od roli (obrońca, defensywny pomocnik, pomocnik,
   napastnik) i od fazy. Obrońcy w fazie bez piłki praktycznie przejmują wspólną linię obrony. [SPRAWDZONE: 00b5b5e0,
   także 00bd6660 przypisuje obrońcom głębokość równą linii obrony]
4. **Pasmo wokół piłki:** głębokość jest przycinana tak, by zawodnik nie był dalej od punktu piłki niż ustalony odstęp.
   [SPRAWDZONE]
5. **Obrońcy a najdalej wysunięty rywal:** linia obrońcy jest przycinana względem najdalej wysuniętego rywala (zostań
   po stronie bramki z zapasem) i względem wspólnej linii obrony; dodatkowo zmiana głębokości obrońcy jest ograniczona
   względem jego obecnej pozycji. [SPRAWDZONE]
6. **Krycie w pozycji:** gdy zawodnik ma przydzielonego rywala blisko, punkt poprzeczny staje się średnią punktu z siatki
   i pozycji rywala, a głębokość średnią z głębokością "po stronie bramki" względem rywala. [SPRAWDZONE]
7. **Mentalność dla obrońców:** poza trybem obrony do głębokości obrońców dochodzi składnik zależny od mentalności.
   [SPRAWDZONE]
8. **Faza z piłką:** zawodnicy atakujący nie wychodzą poza linię obrony rywala (spalony), boczni obrońcy i skrzydłowi
   mogą pójść wyżej, gdy pozwalają na to flagi instrukcji. [SPRAWDZONE: warunki na flagach]; które flagi to "wbiegi do
   przodu" [INTERPRETACJA].
9. **Błąd pozycji:** na końcu dodawane jest losowe przesunięcie w obu osiach, którego zasięg maleje z parametrem
   zawodnika (`LP_MATCH_PLAYER_add_position_noise`, 00b768b0). [SPRAWDZONE]; że parametr to ustawianie się lub decyzje
   [INTERPRETACJA].
10. **Prędkość dojścia:** decyzja "do pozycji taktycznej" wybiera chód, trucht albo sprint według odległości do celu
    (daleko sprint, blisko chód). [SPRAWDZONE: fragmenty 00bd6660]

Wzór słowami: cel = szum(przytnij(średnia_ważona_roli(kotwica(piłka_przewidywana + przesunięcie_mentalności),
linia_obrony, bramka, środek), pasmo_od_piłki, linia_spalonego, rywal_kryty)).

**Słownik akcji bez piłki** (nazwy z `LP_MATCH_PLAYER_action_code_to_name`, 00b798d0) [SPRAWDZONE]: do pozycji
taktycznej, wyjście ze spalonego, wbieg w wolne pole, ruch po odbiór podania, krycie zawodnika, trzymanie dystansu
(od zawodnika z piłką, od zawodnika, od odbiorcy), krycie odbiorcy, asekuracja przeciwnika i odbiorcy, krycie zawodnika
z piłką, asekuracja przeciwnika i zawodnika z piłką, za linię piłki, doskok do zawodnika z piłką, wyjście linią
(po wybiciu), bieg do odbitej piłki, wbieg w kanał, zakładka, bieg po podanie zwrotne, asekuracja bramkarza,
"puść na aut", "zostaw bramkarzowi". Są też odmowy: "nie chce mu się" i "zbyt zmęczony".

## 4. Krycie: strefowe i indywidualne

- **Kolejność wyboru kogo kryć** (`LP_MATCH_PLAYER_choose_mark_target`, 00bc5fc0) [SPRAWDZONE]:
  1. w trybie "wszystko do ataku", przy naszej piłce, zawodnik niebędący bocznym obrońcą nie kryje nikogo;
  2. zostaje przy dotychczasowym rywalu, jeśli wybór jest świeży, rywal jest blisko i trwa odpowiednia faza gry;
  3. jeśli ma instrukcję krycia konkretnego rywala, kryje jego;
  4. jeśli ma krycie indywidualne (`LP_MATCH_PLAYER_has_man_marking`, 00b77cb0) i przydzielony rywal jest w zasięgu,
     kryje przydzielonego;
  5. w przeciwnym razie wybór strefowy.
- **Wybór strefowy** (`LP_MATCH_PLAYER_pick_zonal_mark_target`, 00bb2880) [SPRAWDZONE: struktura punktacji]:
  punkt odniesienia to połowa drogi między obecną pozycją zawodnika a jego pozycją taktyczną, więc zawodnik kryje
  "w swojej strefie". Promień poszukiwań zależy od krycia ścisłego (`LP_MATCH_PLAYER_has_tight_marking`, 00b77c50),
  jest większy przy stałych fragmentach i mniejszy dla pomocników i napastników, gdy strefa jest daleko od piłki.
  Dla każdego rywala (bez bramkarza) liczony jest koszt: odległość od punktu odniesienia plus kary i premie:
  rywal już kryty przez partnerów (licznik kryjących na rywalu) jest droższy, rywal blisko naszej bramki tańszy,
  obecny cel tańszy (pamięć wyboru), obrońcy dostają mniejszą karę za rywali w strefie obronnej i przy linii obrony,
  pozostali większą, a presja wokół rywala zmienia koszt. Wygrywa najtańszy w promieniu; czas wyboru jest zapisywany
  i wybór jest trzymany przez krótki czas. [INTERPRETACJA: sens poszczególnych kar]
- **Krycie w ruchu.** Kryty rywal przesuwa pozycję taktyczną (pkt 6 w rozdz. 3); osobne akcje "krycie", "trzymanie
  dystansu" i "asekuracja" określają, czy stanąć przy rywalu, czy między nim a bramką lub piłką. [SPRAWDZONE: nazwy
  i odwołania w 00bd6660]; warunki wyboru między nimi [nie ustalono: 00bd6660 obcięta].
- **Interfejs.** W grze istnieją napisy "Marking Style: Mixed / Zonal / Man" (00dd7bf4 i dalej). [SPRAWDZONE: łańcuchy];
  związek z flagami krycia w silniku [INTERPRETACJA].

## 5. Pressing (doskok)

- **Decyzja indywidualna.** Doskok (akcja "doskok do zawodnika z piłką") wybiera każdy zawodnik w `LP_MATCH_PLAYER_decide_off_ball`
  (00bd6660); w przeczytanych miejscach nie ma osobnej decyzji zespołu "teraz pressujemy". [SPRAWDZONE: fragmenty
  00bd6660]; brak takiej funkcji w całym silniku [nie ustalono].
- **Składniki warunku** [SPRAWDZONE: fragmenty 00bd6660]:
  - poziom doskoku z instrukcji zawodnika powyżej małego progu;
  - zawodnik jest w kilku pierwszych miejscach kolejki drużyny według odległości od piłki (z `LP_MATCH_TEAM_update_lines`);
  - odległość do zawodnika z piłką mała w porównaniu z jego odległością;
  - zawodnik daleko od piłki z zerowym doskokiem może odmówić ("nie chce mu się"), gdy doskok i druga cecha
    (najpewniej pracowitość) są poniżej progu; próg jest łagodniejszy w trybach ataku i obrony;
  - losowanie zależne od kondycji może dać odmowę "zbyt zmęczony".
- **Cel doskoku:** punkt obok zawodnika z piłką po stronie naszej bramki; czasem, po losowaniu z cech, punkt
  przesunięty w kierunku jego biegu (odcięcie). Głębokość celu jest ograniczona, żeby doskakujący nie przebiegł rywala.
  [SPRAWDZONE]
- **Prędkość:** sprint z prawdopodobieństwem rosnącym z poziomem doskoku, inaczej trucht. Trwający doskok do tego samego
  rywala jest kontynuowany. [SPRAWDZONE]
- **Strefa:** gałąź doskoku jest brana pod uwagę m.in. gdy piłka rywala jest w naszej tercji ataku. [SPRAWDZONE: warunek
  `LP_MATCH_PLAYER_point_in_attacking_third`, 00b761f0]; pełne warunki strefowe [nie ustalono].
- **Wolna piłka:** do piłki biegnie jeden zawodnik drużyny wskazany przez `LP_MATCH_PLAYER_is_team_ball_chaser` (00b76900).
  [SPRAWDZONE: sesja 2]
- **Wyjście linią.** Gdy piłka wybita z naszego pola karnego leci od bramki daleko, obrońcy z pola karnego sprintem
  wychodzą do pozycji taktycznej liczonej dla miejsca lądowania piłki (akcja "wyjście linią"). [SPRAWDZONE: 00bd6660]

## 6. Wsparcie i wybór adresata podania

- **Wolne miejsce.** `LP_MATCH_PLAYER_find_best_space` (00b56880, opis w analizie sesji 1) jest wołana z decyzji bez piłki,
  z akcji po podaniu (bieg po podanie zwrotne), przy przejęciu piłki, z decyzji z piłką i z budowy planu kopnięcia
  (podanie w wolne pole). [SPRAWDZONE: wywołania]
- **Odbiorca podania** (`LP_MATCH_PLAYER_decide_receive_pass`, 00bc6260) [SPRAWDZONE]: liczy punkt przejęcia, porównuje
  swój czas dotarcia z czasem piłki, wybiera "biegnij po podanie" albo "puść na aut" (gdy piłka wychodzi, a sytuacja
  pozwala), podchodzi do piłki lekko z boku, żeby przyjąć przodem do gry (sprawdza kąt między kierunkiem do piłki
  a kierunkiem gry), a pod presją wychodzi do piłki zamiast czekać.
- **Kto jest "na pozycji".** `LP_MATCH_TEAM_nearest_by_tactical_pos` (00b9fb80) wybiera zawodnika, którego pozycja
  taktyczna jest najbliżej punktu (wołana z pętli meczu i ze stałych fragmentów). [SPRAWDZONE: wywołania];
  użycie przy wznowieniach [INTERPRETACJA].
- **Wybór adresata.** Odbywa się w `LP_MATCH_PLAYER_decide_on_ball` (00bc8000, nie dekompiluje się); plany są oceniane
  próbnym lotem (sesja 2, S2.7). [nie ustalono: punktacja adresatów]
- **Wbiegi.** Akcje "wbieg w kanał" i "zakładka" istnieją. [SPRAWDZONE: nazwy]; ich warunki [nie ustalono: obcięta 00bd6660].

## 7. Linia spalonego

- **Przedostatni zawodnik** każdej drużyny jest liczony co krok w `LP_MATCH_TEAM_update_lines` (bramkarz wliczony).
  [SPRAWDZONE: 00b9d7f0]
- **Ocena spalonego** (`LP_MATCH_TEAM_check_offside`, 00b482a0): linia to dalsza z dwóch: piłka albo przedostatni
  rywal, plus losowy zapas. Dla sędziego liniowego błąd oceny rośnie z jego odległością od linii spalonego i od piłki
  i jest ograniczony. Funkcja zwraca zawodnika na spalonym, biorąc pod uwagę m.in. zamierzonego odbiorcę
  i odległość od bramki. [SPRAWDZONE: 00b482a0]; które wywołania to sędzia, a które "myśl" zawodnika [INTERPRETACJA].
- **Zachowanie:** napastnicy w fazie z piłką są przycinani do linii obrony rywala (rozdz. 3 pkt 8), a gdy są na spalonym,
  mają akcję "wyjście ze spalonego". Obrońcy trzymają wspólną linię (rozdz. 2). [SPRAWDZONE]

## 8. Czego nadal nie wiemy

- Druga połowa `LP_MATCH_PLAYER_decide_off_ball` (00bd6660) jest obcięta przez dekompilator: warunki wbiegu w kanał,
  zakładki, wbiegu w wolne pole, asekuracji i wyboru "krycie" kontra "trzymanie dystansu".
- Punktacja adresatów podania w `LP_MATCH_PLAYER_decide_on_ball` (00bc8000, nie dekompiluje się).
- Dokładne znaczenie kilku pól: parametru zmniejszającego błąd pozycji, flag instrukcji (wbiegi, szerokość),
  pola sortowania kolejki (najpewniej odległość od piłki).
- Kierunek punktu umownego, gdy piłkę trzyma bramkarz.
- Duża funkcja stałych fragmentów (00bb4aa0) używa tych samych kotwic i pozycji taktycznych; nie czytaliśmy jej.

## 9. Co bierzemy jako pomysł i jak zrobić lepiej

Bierzemy (pomysł, własna implementacja w `src/engine/match2d/`):
1. **Kotwice roli w dwóch fazach i interpolacja po piłce.** U nas: siatka kotwic na rolę i fazę, ale zamiast przełączania
   zestawów w chwili zmiany posiadania płynne mieszanie faz (waga przejścia narasta w czasie [SZAC] 1 do 2 s), żeby nie
   było skoku celu całej drużyny.
2. **Przewidywana piłka jako punkt odniesienia.** U nas: punkt odniesienia wygładzony w czasie (filtr dolnoprzepustowy),
   żeby kształt nie drgał przy każdym dotknięciu piłki.
3. **Wspólne linie liczone raz na krok** (linia obrony, przedostatni, najdalej wysunięty, kolejka do piłki). U nas
   dodatkowo histereza i ograniczenie prędkości zmiany linii obrony, a linia jako jeden parametr, którego pilnuje cała
   czwórka.
4. **Średnia ważona roli z bramką, środkiem i linią obrony** jako sposób na zwartość. U nas jawne cele: długość
   i szerokość bloku w fazie obrony i ataku oraz korekta, gdy blok jest za długi lub za szeroki.
5. **Krycie strefowe z kosztami i pamięcią wyboru.** U nas: przydział całą drużyną naraz (koszt na parę zawodnik-rywal,
   zachłannie albo metodą przydziału), z karą za zmianę przydziału, żeby dwóch nie kryło jednego i nikt nie zmieniał
   rywala co klatkę.
6. **Doskok jako decyzja zawodnika z kolejką najbliższych.** U nas: wyzwalacz zespołowy (strefa, sygnał: tyłem do gry,
   złe przyjęcie, podanie do boku) plus zasada "jeden doskakuje, drugi asekuruje", a kolejka według czasu dotarcia,
   nie odległości.
7. **Błąd pozycji malejący z umiejętnościami.** U nas jako wolnozmienne przesunięcie zapamiętane dla zawodnika
   (zmieniane łagodnie), a nie nowe losowanie przy każdej decyzji, co usuwa drgania.
8. **Prędkość dobrana do odległości celu** i **powrót na rozpoczęcie marszem**. U nas ciągła zależność prędkości od
   odległości i pilności, nigdy teleport.

Lepiej niż FM2005, żeby ruch był płynny i bez nakładania:
- Cel taktyczny przechodzi przez sprężynę krytycznie tłumioną albo filtr, a ruch zawodnika przez sterowanie
  z dojazdem (zwalnianie przed celem), z limitem przyspieszenia i skrętu z modelu ruchu M1.
- Siła odpychania od partnerów w promieniu minimalnego odstępu (cel i tor), poza walką o piłkę; kotwice dwóch
  zawodników nie mogą wypaść bliżej niż minimalny odstęp.
- Decyzje co stały okres z losowym przesunięciem fazy dla każdego zawodnika, żeby drużyna nie reagowała w jednej klatce.
- Kształt zmienia się z piłką ciągle (interpolacja), a nie skokami między strefami.

## 10. Twierdzenia do sprawdzenia w wyniku meczu (`tools/mecz2d-mecz.json`)

1. Gdy piłka jest w naszej połowie i rywal ją ma, głębokość każdego obrońcy różni się od średniej linii obrony
   najwyżej o [SZAC] 3 do 5 m przez większość klatek ([SZAC] co najmniej 80%).
2. Środek ciężkości drużyny wzdłuż boiska podąża za piłką: korelacja z położeniem piłki wysoka ([SZAC] powyżej 0,8),
   a blok przesuwa się w bok w stronę piłki.
3. Blok jest krótszy w obronie niż w ataku: odległość od ostatniego obrońcy do najwyżej stojącego pomocnika
   w obronie [SZAC] 25 do 35 m, w ataku [SZAC] 35 do 50 m.
4. Brak teleportów: prędkość żadnego zawodnika nie przekracza [SZAC] 10 m/s, przyspieszenie [SZAC] 6 m/s^2,
   także po golu i przy wznowieniach.
5. Brak nakładania: dwóch partnerów bliżej niż [SZAC] 2 m poza walką o piłkę w mniej niż [SZAC] 2% klatek.
6. Pressing: po stracie piłki w ciągu [SZAC] 1 do 2 s do zawodnika z piłką biegnie co najmniej jeden rywal,
   a więcej niż dwóch rzadko ([SZAC] poniżej 10% sytuacji).
7. Krycie: gdy rywal ma piłkę w naszej tercji obronnej, każdy jego zawodnik w naszym polu karnym ma obrońcę bliżej
   niż [SZAC] 3 m; ten sam rywal kryty przez dwóch rzadko.
8. Spalony: w chwili podania napastnicy rzadko są za przedostatnim rywalem; spalonych na mecz [SZAC] 1 do 5.
9. Cel ruchu jest stabilny: bez zmiany sytuacji (piłka i posiadanie) punkt docelowy zawodnika zmienia się między
   decyzjami o mniej niż [SZAC] 2 m.
10. Po zmianie posiadania drużyna przechodzi do kształtu nowej fazy płynnie: w ciągu [SZAC] 3 s średnia odległość
    zawodników od ich kotwic spada poniżej [SZAC] 5 m, bez pojedynczych skoków.

## 11. Nowe nazwy w Ghidrze (sesja 3)

| Adres | Nazwa | Rola |
|---|---|---|
| 00b6ec10 | `LP_MATCH_PLAYER_get_tactical_target_cached` | punkt odniesienia piłki, flaga posiadania, pozycja taktyczna z pamięcią na krok |
| 00b7b120 | `LP_MATCH_PLAYER_calc_tactical_position_own_phase` | pozycja taktyczna dla bieżącej flagi posiadania |
| 00b768b0 | `LP_MATCH_PLAYER_add_position_noise` | losowy błąd pozycji malejący z parametrem zawodnika |
| 00b779b0 | `LP_MATCH_PLAYER_team_in_attack_mode` | tryb "wszystko do ataku" (także z wyniku i czasu) |
| 00b77b10 | `LP_MATCH_PLAYER_team_in_defend_mode` | flaga trybu obrony drużyny (interpretacja) |
| 00b78860 | `LP_MATCH_PLAYER_get_mentality` | mentalność z nadpisaniem przez tryby |
| 00b9d7f0 | `LP_MATCH_TEAM_update_lines` | linia obrony, przedostatni, najdalej wysunięty, kolejka do piłki |
| 00b9de60 | `LP_MATCH_TEAM_place_kickoff_positions` | ustawienie do rozpoczęcia gry |
| 00b9e8e0 | `LP_MATCH_TEAM_walk_to_kickoff_positions` | powrót na rozpoczęcie marszem |
| 00b9fb80 | `LP_MATCH_TEAM_nearest_by_tactical_pos` | zawodnik z pozycją taktyczną najbliżej punktu |
| 00bc5fc0 | `LP_MATCH_PLAYER_choose_mark_target` | kogo kryć: instrukcja, przydział, strefa |
| 00bb2880 | `LP_MATCH_PLAYER_pick_zonal_mark_target` | punktacja rywali w strefie zawodnika |
| 00bc6260 | `LP_MATCH_PLAYER_decide_receive_pass` | decyzja odbiorcy podania |
| 00b77c50 | `LP_MATCH_PLAYER_has_tight_marking` | flaga krycia ścisłego (interpretacja) |
| 00b77cb0 | `LP_MATCH_PLAYER_has_man_marking` | flaga krycia indywidualnego (interpretacja) |
| 00b761f0 | `LP_MATCH_PLAYER_point_in_attacking_third` | punkt w tercji ataku |
| 00b761c0 | `LP_MATCH_PLAYER_point_in_defensive_third` | punkt w tercji obrony |
| 00b76000 | `LP_MATCH_PLAYER_point_in_penalty_area` | punkt w polu karnym |
| 00b7d040 | `LP_MATCH_PLAYER_dist_to_own_goal` | odległość zawodnika od własnej bramki |
