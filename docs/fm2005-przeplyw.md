# FM2005: przepływ decyzji zawodnika (sesja 4, Dec 11, 2026)

Źródło: `test manager.exe` (FM2005) w Ghidrze, tylko odczyt (nic nie zmieniono w projekcie Ghidry).
Zasady: opis mechanizmów własnymi słowami, bez kodu z dekompilacji, bez pseudokodu, bez stałych liczbowych z FM2005.
Adresy Ghidry podane do powrotu. Nazwy funkcji w projekcie to `FUN_*`; w nawiasach podaję nazwy `LP_*` z notatek
`docs/fm2005-analiza.md` i `docs/fm2005-pozycjonowanie.md`, jeśli istniały. Nazwy akcji `ME_*` pochodzą z napisów
w pliku gry (funkcja 00b798d0).
Oznaczenia: **[SPRAWDZONE]** widziane w kodzie pod podanym adresem; **[INTERPRETACJA]** mój wniosek do potwierdzenia.

## 1. Krótko

1. W każdym kroku gry silnik robi trzy rzeczy po kolei: najpierw **każdy** zawodnik zapisuje swoją decyzję
   ("rekord decyzji": cel, prędkość, sposób patrzenia, kod akcji, punktacja sporu), potem silnik **rozstrzyga spory**
   (kilku zawodników chce tej samej piłki), a dopiero potem **każdy** zawodnik wykonuje swoją akcję.
2. Decyzję kieruje jedna funkcja rozdzielająca: z piłką, odbiór podania, bramkarz, stały fragment, gra bez piłki.
3. Decyzja z piłką to jedna ogromna funkcja (około 49 KB kodu, około 940 wywołań, około 260 miejsc losowania).
   Na jej początku zawodnik "rzuca" paczkę losowań z kilku atrybutów naraz i te same rzuty decydują potem o wielu opcjach.
4. Nie ma jawnego porównania wszystkich opcji (podanie kontra strzał kontra prowadzenie) jedną miarą. Jest kaskada warunków;
   wybór "najlepszego kandydata" występuje tylko wewnątrz jednej rodziny (kierunek wybicia, wolne miejsce, punkt przechwytu).
5. Umiejętność zagrania jest losowana z atrybutu dobranego do rodzaju zagrania (podanie, dośrodkowanie, główka, rożny,
   wyrzut, strzał z blisko lub z daleka). Czasem losowanie dotyczy tylko górnej połowy zakresu ("dobry moment").
6. Czas następnej decyzji: przy ruchu bez piłki to wcześniejsze z dwóch: dotarcie do celu albo krótki stały horyzont;
   z piłką zawodnik może "czekać na decyzję", ale każdy krok czekania obniża jakość jego posiadania.

## 2. Przepływ w krokach (z adresami)

Kolejność w jednym kroku gry (żywa gra). Każdy punkt ma: **widzi** (wejścia), **decyduje**, **losowania** (liczba miejsc,
bez wartości), **atrybuty**.

### Krok 0. Przygotowanie stanu zawodnika (raz na mecz i okresowo)

- Funkcje: `LP_MATCH_PLAYER_setup_match_attributes` 00b50050, `LP_MATCH_PLAYER_get_effective_attribute` 00b4e760,
  `LP_MATCH_PLAYER_roll_mental_state` 00b52130, `LP_MATCH_PLAYER_calc_match_mood_modifier` 00b7b1e0.
- Widzi: atrybuty bazowe, kondycję, zmęczenie chwilowe, nastrój, presję, pogodę, przywództwo lidera. [SPRAWDZONE, sesja 2]
- Decyduje: wartości "meczowe" atrybutów, z których korzystają wszystkie kolejne kroki. [SPRAWDZONE, sesja 2]
- Losowania: cechy psychiczne losowane na nowo co pewien czas (00b52130). [SPRAWDZONE, sesja 1]
- Wniosek dla przepływu: wszystkie późniejsze losowania "z atrybutu" biorą te wartości meczowe, więc zmęczenie i nastrój
  wchodzą pośrednio, jako górna granica losowań. [INTERPRETACJA: zgodne z budową 00b4e760]

### Krok 1. Pętla kroku gry: decyzja wszystkich, spory, wykonanie wszystkich

- Funkcja: `LP_MATCH_play_to_time_tick` 00b37800, fragment od 00b3bb49 do 00b3bbf3.
- Przebieg: pętla po wszystkich zawodnikach woła router decyzji 00be5640; potem jedno wywołanie rozstrzygania sporów
  00b21200; potem druga pętla po wszystkich zawodnikach woła wykonanie akcji 00b60e70. [SPRAWDZONE: 00b3bb6e, 00b3bbc2,
  00b3bbdf]. Rozstrzyganie sporów ma tylko to jedno miejsce wywołania, więc to jest pętla żywej gry. [SPRAWDZONE: odwołania do 00b21200]
- Inne miejsca: wznowienia gry mają osobną pętlę, w której router jest wołany dla zawodników innych niż wykonawca
  (00b3bdd1); seria rzutów karnych ma własną ścieżkę (00b37e79). [SPRAWDZONE]
- Losowania: brak w samej pętli w tym fragmencie. [SPRAWDZONE]

### Krok 2. Router decyzji (kto jakiego rodzaju decyzję podejmuje)

- Funkcja: 00be5640 (brak nazwy `LP_`; proponowana nazwa robocza "decide_dispatch").
- Na wejściu:
  - wyrejestrowanie zawodnika z licznika "ilu naszych zajmuje się tym rywalem" (00b75800 i 00b75770); [SPRAWDZONE]
  - wyliczenie flagi "zawodnik jest zaangażowany w akcję" (00b4ce30): zależy od tego, czy jego drużyna ma piłkę, czy piłka
    leci do partnera, od zgłoszonego przechwytującego, od odległości do piłki i od losowania z jednej cechy (jedno losowanie).
    [SPRAWDZONE: 00b4ce30]; która to cecha (najpewniej przewidywanie albo koncentracja) [INTERPRETACJA].
- Gałęzie w kolejności [SPRAWDZONE: 00be5640]:
  1. **Zawodnik przy piłce:** jeśli czas jego decyzji jeszcze nie minął i nie ma flagi "decyzja miękka", dostaje akcję
     `ME_WAITING_TO_MAKE_ON_BALL_DECISION`, a jego "jakość posiadania" spada o stałą wartość za każdy krok czekania;
     w przeciwnym razie idzie do decyzji z piłką (00bc8000).
  2. **Porzucenie krycia:** jeśli zawodnik kryje rywala, sprawdzane jest, czy dalej go kryć (dwa losowania: jedno z sumy cech
     trzech zawodników, drugie z jednej cechy; plus odległość od rywala, odległość od piłki, czy rywal jest w polu karnym).
     Wynik może wyczyścić przydział krycia.
  3. **Stały fragment:** osobna funkcja 00bb4aa0 (nie czytana).
  4. **Piłka leci do mnie albo jestem pierwszy przy wolnej piłce:** decyzja odbiorcy `LP_MATCH_PLAYER_decide_receive_pass` 00bc6260.
     Warunki: zgłoszony odbiorca podania, zgłoszony przechwytujący, "kto z drużyny goni piłkę" (00b76900), odległość
     punktu lądowania piłki od zawodnika.
  5. **Bramkarz:** `LP_MATCH_PLAYER_gk_decide` 00bc0670, a w części sytuacji zwykła decyzja bez piłki.
  6. **Wszyscy pozostali:** `LP_MATCH_PLAYER_decide_off_ball` 00bd6660.
- Na wyjściu: ponowna rejestracja w liczniku zaangażowania przy rywalu (pierwszy zaangażowany jest zapamiętany). [SPRAWDZONE]
- Losowania: kilka (gałąź porzucenia krycia, flaga zaangażowania). [SPRAWDZONE]

### Krok 3. Co zawodnik "widzi" (percepcja)

Nie ma osobnej funkcji percepcji. Decyzje pytają o gotowe wielkości, część z pamięcią na jeden krok:

| Wielkość | Funkcja | Status |
|---|---|---|
| Presja rywali (jedna liczba) oraz dwie flagi pochodne: "zamknięty przez rywala" i "brak miejsca z przodu" | `LP_MATCH_PLAYER_calc_pressure` 00b4d3e0, odczyty 00b1fcf0, 00b4f820, 00b4f840 | [SPRAWDZONE]; sens flag [INTERPRETACJA] |
| Przewidywany punkt piłki i flaga "nasza piłka" | `LP_MATCH_PLAYER_get_tactical_target_cached` 00b6ec10 | [SPRAWDZONE, sesja 3] |
| Pozycja piłki w przyszłym kroku | `LP_MATCH_BALL_get_pos_at_tick` 00b6fc80 | [SPRAWDZONE, sesja 2] |
| Czas dotarcia (plan "na sucho") | `LP_MATCH_PLAYER_time_to_reach` 00b47380 | [SPRAWDZONE, sesja 2] |
| Linie drużyny, kolejka do piłki, przedostatni rywal | `LP_MATCH_TEAM_update_lines` 00b9d7f0 | [SPRAWDZONE, sesja 3] |
| Rejestr "kto pierwszy do piłki" | pola obiektu `MATCH`, ustawiane w 00b60e70 | [SPRAWDZONE, sesja 2] |
| Sam na sam (droga na bramkę wolna względem ostatniego obrońcy, szybkość, presja) | 00b590e0 i 00b52ed0 | [SPRAWDZONE] |
| "Jestem w opałach, trzeba się pozbyć piłki" | 00b52560 | [SPRAWDZONE: struktura]; nazwa [INTERPRETACJA] |
| Instrukcje gracza i preferowane zagrania jako bity | 00b4a9e0, 00b4a9f0, 00ba8000, 00b73c40 (instrukcje); 00b7af20 (drugi zestaw bitów) | [SPRAWDZONE: odczyt bitów]; że drugi zestaw to preferowane zagrania [INTERPRETACJA] |
| Własny stan: kondycja, zmęczenie, nastrój | przez atrybuty meczowe (krok 0) | [SPRAWDZONE, sesja 2] |

- Zawodnik zna dokładne położenia wszystkich i dokładny przyszły tor piłki. Błąd oceny pojawia się tylko jako losowanie
  z atrybutu (np. przy wyborze punktu przechwytu, sesja 2). Nie znalazłem ograniczenia pola widzenia ustawieniem ciała.
  [INTERPRETACJA: nie znaleziono filtra widoczności w przeczytanych funkcjach]

### Krok 4. Decyzja bez piłki

- Funkcja: `LP_MATCH_PLAYER_decide_off_ball` 00bd6660 (dekompilator obcina drugą część).
- Widzi: kroki 3, pozycję taktyczną (00b5b5e0), przydział krycia (00bc5fc0, 00bb2880), punkt przechwytu (00bb3740),
  czas dotarcia, kolejkę do piłki, czy piłka wyjdzie poza boisko, czy bramkarz zdąży. [SPRAWDZONE: wywołania w 00bd6660]
- Decyduje (kolejność gałęzi w przeczytanej części, pierwsza spełniona kończy decyzję) [SPRAWDZONE: przypisania kodów]:
  1. `ME_LET_BALL_RUN_OUT` (puść na aut), `ME_LEAVE_BALL_FOR_KEEPER` (zostaw bramkarzowi);
  2. `ME_PUSH_UP` (wyjście linią po wybiciu);
  3. kontynuacja biegu po podanie zwrotne (`ME_CONTINUE_MOVE_FOR_RETURN_PASS`);
  4. dobitka (`ME_MOVE_TO_REBOUND` i kontynuacja);
  5. krycie przy wybiciu od bramki (`ME_MARK_OPPOSITE_AT_GOAL_KICK`);
  6. do pozycji taktycznej (`ME_MOVE_TO_TACTIC_POS`) w części sytuacji;
  7. przechwyt (`ME_MOVE_TO_INTERCEPT_BALL`, `ME_MOVE_TO_INTERCEPT_HIGH_BALL`) i kontynuacja;
  8. wyjście ze spalonego (`ME_MOVE_ONSIDE`), dalsze przyjęcie wyrzutu z autu;
  9. do piłki (`ME_MOVE_TO_BALL` i kontynuacja), odbicie piłki;
  10. w dalszej części: do pozycji taktycznej, odmowy `ME_CANT_BE_ARSED` i `ME_TOO_TIRED`, doskok
      `ME_MOVE_TO_CLOSE_DOWN_BALL_PLAYER`.
  Gałęzie krycia, trzymania dystansu, asekuracji, wbiegu w kanał, zakładki i wbiegu w wolne pole są w obciętej części
  [nie ustalono kolejności].
- Zapis: każda gałąź wypełnia rekord decyzji (cel, prędkość, sposób patrzenia, kod, punktacja sporu). Prędkość wybiera
  według odległości do celu: chód, trucht, pośrednia albo sprint (00b42370, 00b42320, 00b46880, 00b422a0).
  W kilku gałęziach czas decyzji ustawiany jest na bieżący krok, czyli zawodnik może zmienić decyzję w następnym kroku.
  [SPRAWDZONE: 00bd6660]
- Losowania: w przeczytanej części kilkanaście miejsc bezpośrednich i trzy przez funkcję losującą z jednej cechy (00b1fe00).
  [SPRAWDZONE]; reszta funkcji nieprzeczytana.
- Atrybuty: instrukcja doskoku, pracowitość, kondycja, przewidywanie (szczegóły w `fm2005-pozycjonowanie.md`, rozdz. 5).
  [INTERPRETACJA: nazwy]

### Krok 5. Odbiór podania i pierwszy kontakt

- Funkcje: `LP_MATCH_PLAYER_decide_receive_pass` 00bc6260, `LP_MATCH_PLAYER_find_intercept_point` 00bb3740,
  `LP_MATCH_PLAYER_resolve_ball_contact` 00b53ac0, `LP_MATCH_PLAYER_on_gain_possession` 00b5ef60.
- Widzi: tor piłki, swój czas dotarcia, kąt piłki względem ustawienia ciała, rywali obok, presję. [SPRAWDZONE, sesje 2 i 3]
- Decyduje: biec po piłkę albo puścić na aut; podejść lekko z boku, by przyjąć przodem do gry; po przejęciu
  `ME_CREATE_SPACE_ON_RECEIVING_BALL` albo `ME_MOVE_WITH_MOMENTUM_ON_RECEIVING_BALL`. [SPRAWDZONE, sesje 1 do 3]
- Losowania: trudność kontaktu łagodzona losowaniem z atrybutu; wybór sposobu przyjęcia z porównania kilku losowań
  (bazowe, presja, nastrój). [SPRAWDZONE, sesja 1 i 2]
- Atrybuty: pierwszy kontakt albo prowadzenie, siła, równowaga, morale meczowe. [INTERPRETACJA: nazwy]

### Krok 6. Decyzja z piłką

- Funkcja: `LP_MATCH_PLAYER_decide_on_ball` 00bc8000 (nie dekompiluje się; czytane z listy wywołań i trzech okien
  kodu maszynowego: 00bc8000, 00bd0605, 00bd52ba).
- **6a. Paczka losowań na starcie.** Zanim padnie jakakolwiek decyzja, funkcja losuje po jednej wartości z kilku cech
  naraz (około ośmiu losowań) i trzyma wyniki do końca. Wśród nich: cecha szybkości, główka, prowadzenie piłki, cecha
  "techniczna" używana też przy dryblingu (00b1fe00), cecha decyzji lub przewidywania (00b7ab60) i cecha zależna od strony
  boiska zawodnika (00b1fdb0). [SPRAWDZONE: 00bc80db do 00bc8181]; nazwy cech [INTERPRETACJA].
- **6b. Stały fragment.** Jeśli to wznowienie i czas decyzji nie minął, zawodnik buduje plan kopnięcia (00ba8810)
  albo czeka (`ME_WAIT_TO_FIND_SET_PIECE_ACTION`). [SPRAWDZONE: 00bc82af do 00bc835f]
- **6c. Sam na sam.** 00b590e0 liczy przewagę nad ostatnim obrońcą (szybkość, odległość, presja) i ustawia dwie flagi
  "sam na sam"; drużyna zlicza takie sytuacje. [SPRAWDZONE: 00bc8362 i 00b590e0]
- **6d. "W opałach".** 00b52560 zwraca "tak", gdy presja przekracza próg zależny od kilku cech, od preferowanych zagrań
  (jedna z nich podnosi próg), od odległości do bramek i od pozycji względem własnej linii obrony. [SPRAWDZONE: 00b52560];
  że wynik kieruje do szybkiego pozbycia się piłki [INTERPRETACJA].
- **6e. Prowadzenie piłki (kilka kierunków).** Cztery bardzo podobne bloki kodu sprawdzają kolejne warianty prowadzenia
  (00bcaa78 do 00bcb27d). Każdy blok: czy kierunek jest wygodny dla lepszej nogi (00b77830), "chęć prowadzenia"
  (00b53960: iloczyn trzech losowań z cech, mnożony przy instrukcji "prowadź częściej", plus presja; zmniejszany, gdy
  zawodnik jest za ostatnim obrońcą swojej drużyny), czy droga jest wolna (00b531d0: punkt w boisku, żaden rywal nie
  odetnie drogi biorąc pod uwagę jego odległość, kąt i szybkość; wynik: wolna, poza boiskiem albo odcięta).
  [SPRAWDZONE: 00b53960, 00b531d0, 00b77830]
- **6f. Wolne miejsce.** Wielokrotne wywołania `LP_MATCH_PLAYER_find_best_space` 00b56880 (co najmniej osiem) z różnymi
  ustawieniami, przeplatane sprawdzaniem bitów instrukcji (00b4a9e0, 00ba8000) i testem, czy punkt leży w strefie
  zagrożenia pod bramką rywala (00b76600). [SPRAWDZONE: lista wywołań 00bc9633 do 00bca012]
- **6g. Strzał.** Umiejętność strzału zależy od odległości: blisko jedna cecha, daleko druga, pomiędzy płynne mieszanie
  obu; główka, rzut karny i rzut wolny mają własne cechy (00b77220, wołana wiele razy w części od 00bd1b50).
  Bardzo gęsta seria losowań przeplatanych testami preferowanych zagrań (00b7af20) i jednej cechy (00b4a840) leży
  w 00bd1cbb do 00bd2bb8 [SPRAWDZONE: lista wywołań]; że to wybór rodzaju strzału [INTERPRETACJA]. Na końcu plan strzału
  ma przycinane podkręcenie i siłę, z inną granicą dla rzutu wolnego i strzału podkręconego. [SPRAWDZONE: 00bd52ba do 00bd5400]
- **6h. Podanie, dośrodkowanie, wybicie.** `LP_MATCH_PLAYER_build_kick_plan` 00ba8810 jest wołana w wielu miejscach
  z różnymi rodzajami zagrania [SPRAWDZONE: lista wywołań]. Umiejętność zagrania wybiera 00b77350 według rodzaju:
  podanie, dośrodkowanie, zagrania głową, rożny, wyrzut z autu, wyrzut bramkarza, a wybicia mają stałą niską wartość.
  Losowanie umiejętności ma dwa tryby: losowanie z całego zakresu albo tylko z górnej połowy; o trybie decyduje
  osobne losowanie porównane z cechą zawodnika. [SPRAWDZONE: 00b77350]; nazwy cech [INTERPRETACJA, mocna: rodzaje zagrań
  jednoznacznie przypisane do pól].
- **6i. Wybicie.** 00bbefd0 przegląda kierunki w łuku przed zawodnikiem krokiem kątowym, dla każdego liczy punkt lądowania
  i ocenę (dalej od własnej bramki, w stronę linii bocznej), sprawdza próbnym lotem (`LP_MATCH_evaluate_kick_plan_trial_flight`
  00b2aa40) i bierze najlepszy dopuszczalny; gdy nic nie przechodzi, poszerza łuk i łagodzi wymagania. Siła, wysokość
  i podkręcenie są losowane; kopnięcie słabszą nogą obniża jakość posiadania kwadratowo względem siły słabszej nogi.
  [SPRAWDZONE: 00bbefd0]
- **6j. Zapis decyzji.** Rekord decyzji dostaje: cel "piłka" (pusty), tryb patrzenia, kod akcji z planu kopnięcia
  zapisanego w `MATCH` i punktację sporu równą jakości posiadania z dodatkiem. [SPRAWDZONE: 00bd0671 do 00bd06a6]
- **Losowania w 6:** około dwustu sześćdziesięciu miejsc bezpośredniego losowania w funkcji (około dwustu czternastu
  "od zera do n", około czterdziestu dwóch "z przedziału", trzy "między prędkościami"), do tego kilkadziesiąt wywołań funkcji,
  które losują w środku (00b7ab60, 00b1fe00, 00b4a840, 00b4a670, 00ba7fd0, 00ba7fe0, 00b53960, 00b77220, 00b77350).
  W jednej decyzji wykonuje się tylko część z nich. [SPRAWDZONE: lista wywołań 00bc8000; liczby policzone ręcznie, możliwy
  błąd o kilka]
- **Atrybuty w 6** (nazwy [INTERPRETACJA] na podstawie użycia): szybkość, prowadzenie piłki, podania, dośrodkowania,
  główki, rzuty rożne, wyrzuty z autu, wykończenie, strzały z dystansu, rzuty karne, rzuty wolne, lepsza i słabsza noga,
  cecha "techniczna" (najpewniej technika albo flair), decyzje lub przewidywanie, opanowanie (próg presji w 00b52560).

### Krok 7. Rozstrzygnięcie sporów o piłkę

- Funkcja: 00b21200 (proponowana nazwa robocza "resolve_contests").
- Widzi: kody akcji i punktacje sporu wszystkich zawodników po decyzjach z kroku 2.
- Decyduje: gdy dwóch zawodników ma w tym samym kroku akcje dotyczące piłki (zagranie, przyjęcie, przechwyt, odbiór,
  wślizg, blok, wejście barkiem, obrona bramkarza), wygrywa wyższa punktacja. Przegrany dostaje kod
  `ME_LOSE_OUT_IN_CHALLENGE`, `ME_FAIL_TO_WIN_TACKLE` albo `ME_LOSE_SHOULDER_CHARGE`; punktacja przegranego z innej drużyny
  jest obniżana o punktację zwycięzcy; zapisywane jest, kogo minięto (do statystyki dryblingów). [SPRAWDZONE: 00b21200]
- Losowania: brak; losowość weszła wcześniej do punktacji (np. odbiór w 00b53ac0, jakość posiadania). [SPRAWDZONE]
- Uwaga: pętla zatrzymuje porównania dla zawodnika, gdy już przegrał, więc wynik może zależeć od kolejności zawodników
  w tablicy. [INTERPRETACJA]
- To zamyka pytanie 4 z sesji 2 ("gdzie porównywane są wyniki kilku zawodników przy jednej piłce").

### Krok 8. Wykonanie akcji

- Funkcja: `LP_MATCH_PLAYER_action` 00b60e70 (obcięta w dekompilacji).
- Na starcie: losowanie urazu po starciu (00b75dd0), ocena przez sędziego (`LP_MATCH_REFEREE_judge_challenge` 00be74e0,
  który może zamienić kod akcji na faul) i drugiego arbitra (00b44e50). [SPRAWDZONE, sesja 1 i 2]
- Potem przełącznik po kodzie akcji z rekordu decyzji; po wykonaniu rekord jest kopiowany do rekordu "bieżącego". [SPRAWDZONE]
- **Ruch bez piłki** (wbieg w wolne pole, w kanał, zakładka, bieg po podanie zwrotne): przy celu wymagającym biegu blisko
  sprintu jest losowanie z jednej cechy (najpewniej pracowitość) i ustawienia meczu, które może dać odmowę; potem koszt
  wysiłku, plan biegu (00b42ed0) i czas decyzji. [SPRAWDZONE: fragment od 00b67124]
- **Podanie:** zmiana kondycji, `LP_MATCH_PLAYER_execute_kick_plan` 00b4f8f0, statystyki i punkty oceny; potem "podaj i biegnij":
  losowanie z cechy gry bez piłki, szukanie miejsca przed sobą (00b56880) i natychmiastowa akcja `ME_MOVE_FOR_RETURN_PASS`
  wykonana w tym samym kroku (akcja woła samą siebie). Bez tego zawodnik może od razu podjąć decyzję bez piłki
  (00bd6660) i znów wykonać akcję w tym samym kroku. [SPRAWDZONE: fragment po case podania]
- Losowania: w przeczytanej części ponad sto miejsc bezpośrednich (urazy, komentarz, ruch, odmowy). [SPRAWDZONE]

### Krok 9. Ruch (przyspieszenie, skręt, prędkość według odległości, ustawienie ciała)

- Funkcje: `LP_MATCH_PLAYER_plan_run_path` 00b42ed0 i prędkości 00b42370, 00b42320, 00b46880, 00b422a0. Rekord decyzji
  niesie tryb patrzenia (na piłkę, na bramkę, na rywala, pomiędzy), który plan biegu zamienia na kąt ciała i karę prędkości
  przy biegu bokiem lub tyłem. [SPRAWDZONE, sesja 2]
- Prędkość jest często losowana między dwoma poziomami (00b42920). [SPRAWDZONE, sesja 2]

### Krok 10. Podanie lub dośrodkowanie od planu do przyjęcia

1. Plan: rodzaj, cel, wysokość, siła, podkręcenie, rozrzut celu zależny od cechy i presji (00ba8810). [SPRAWDZONE, sesja 2]
2. Umiejętność zagrania według rodzaju (00b77350), z trybem "górna połowa". [SPRAWDZONE]
3. Próbny lot i ocena ryzyka przechwytu oraz presji w punkcie odbioru (00b2aa40); plan zbyt ryzykowny jest odrzucany. [SPRAWDZONE, sesja 2]
4. Zapis kodu w rekordzie decyzji, spór (krok 7), wykonanie (00b4f8f0), lot (00b726f0). [SPRAWDZONE]
5. Odbiorca: krok 5. Trudność przyjęcia rośnie z szybkością piłki, wysokością, odległością i kątem "zza pleców". [SPRAWDZONE, sesja 2]

### Krok 11. Czas następnej decyzji

- `LP_MATCH_PLAYER_set_next_decision_time` 00b8a230 dodaje do bieżącego kroku podaną liczbę kroków i zeruje flagę
  "decyzja miękka"; zawodnika, do którego leci piłka, chroni przed skróceniem, gdy przejęcie jest tuż tuż. [SPRAWDZONE]
- Ruch bez piłki: czas decyzji = wcześniejsze z dwóch: koniec planu biegu albo krótki stały horyzont; flaga "decyzja miękka"
  jest ustawiona. [SPRAWDZONE: 00b60e70, case wbiegu w wolne pole]
- Po podaniu: krótszy czas, gdy iloczyn jednej cechy i losowania z drugiej jest mały. [SPRAWDZONE: case podania]
- Z piłką: czekanie (`ME_WAITING_TO_MAKE_ON_BALL_DECISION`) do czasu decyzji, z utratą jakości posiadania co krok. [SPRAWDZONE: 00be5640]
- Odmowa i zmęczenie: krótkie albo dłuższe przerwy zależnie od tego, czy zawodnik "nie chce", czy "nie może". [SPRAWDZONE: 00b60e70, case odmów]
- Bez piłki część gałęzi ustawia czas decyzji na bieżący krok (decyzja ponowna w następnym kroku). [SPRAWDZONE: 00bd6660]

## 3. Gdzie wchodzi losowość i atrybuty (zbiorczo)

| Miejsce | Losowania (liczba miejsc) | Atrybuty |
|---|---|---|
| 00be5640 router | kilka | cecha zaangażowania, cechy przy porzuceniu krycia [INTERPRETACJA] |
| 00bd6660 bez piłki | kilkanaście w przeczytanej części | doskok, pracowitość, kondycja, przewidywanie [INTERPRETACJA] |
| 00bc8000 z piłką | około 260 bezpośrednio + kilkadziesiąt przez pomocnicze | lista w 6 [INTERPRETACJA] |
| 00b53960 chęć prowadzenia | sześć, w tym iloczyn trzech | prowadzenie, cecha boczna, cecha techniczna [INTERPRETACJA] |
| 00b77350 umiejętność zagrania | do trzech | zależnie od rodzaju zagrania |
| 00b77220 umiejętność strzału | do trzech | wykończenie, strzał z dystansu, główka, karne, wolne |
| 00bbefd0 wybicie | kilkanaście | główka, podania, jakość posiadania, słabsza noga |
| 00b60e70 wykonanie | ponad sto w przeczytanej części | wiele |
| 00b21200 spory | zero | pośrednio przez punktację |

## 4. Słabości przepływu FM2005 (czego unikać)

1. **Paczka losowań na starcie decyzji z piłką.** Te same rzuty wpływają na wiele opcji naraz, więc opcje są ze sobą
   skorelowane w sposób niewidoczny w kodzie. [SPRAWDZONE: 6a]
2. **Setki miejsc losowania w jednej funkcji.** Kolejność wywołań decyduje o tym, który rzut trafi do której opcji; każda
   zmiana przesuwa cały strumień losowy meczu. [SPRAWDZONE: lista wywołań 00bc8000]
3. **Brak jednej miary użyteczności.** Typy akcji nie są porównywane wspólną oceną; wygrywa pierwsza spełniona gałąź
   kaskady. "Najlepszy kandydat" istnieje tylko wewnątrz jednej rodziny (kierunek wybicia, wolne miejsce, punkt przechwytu).
   [INTERPRETACJA: z budowy 00bd6660, 00bc8000, 00bbefd0]
4. **Iloczyny losowań.** Chęć prowadzenia to iloczyn trzech losowań; rozkład jest bardzo skośny, a wpływ atrybutu nieliniowy
   i trudny do wyczucia. [SPRAWDZONE: 00b53960]
5. **Dwutrybowe losowanie umiejętności.** "Cały zakres albo górna połowa" daje rozkład z dwoma garbami; jedna cecha zmienia
   nie średnią, ale szansę na "dobry moment". Trudne do kalibracji. [SPRAWDZONE: 00b77350, 00b77220]
6. **Spór rozstrzygany jedną liczbą i kolejnością w tablicy.** Wynik może zależeć od tego, kto jest wcześniej na liście
   zawodników. [INTERPRETACJA: 00b21200]
7. **Akcja woła decyzję i siebie w tym samym kroku.** Utrudnia śledzenie i testy, grozi niezamierzonymi pętlami. [SPRAWDZONE: 00b60e70]
8. **Wspólny rekord decyzji nadpisywany przez wiele miejsc** (decyzja, spór, sędzia, uraz). Trudno ustalić, kto ostatni
   zmienił kod akcji. [SPRAWDZONE: 00b21200, 00b60e70]
9. **Percepcja bez błędu.** Zawodnik zna dokładny przyszły tor piłki i położenie wszystkich; błąd to tylko losowanie
   z atrybutu w kilku miejscach. Brak pola widzenia zależnego od ustawienia ciała. [INTERPRETACJA]
10. **Instrukcje i preferowane zagrania jako bity sprawdzane w dziesiątkach miejsc.** Wpływ instrukcji jest rozproszony,
    nie ma jednego miejsca, gdzie zmienia wagi opcji. [SPRAWDZONE: liczne wywołania 00b4a9e0, 00ba8000, 00b7af20]
11. **Kary kwadratowe i twarde progi** (słabsza noga, czekanie z piłką, progi presji). Efekty skokowe. [SPRAWDZONE: 00bbefd0, 00be5640, 00b52560]
12. **Czas decyzji bez piłki stały lub "do dotarcia".** Nie zależy jawnie od atrybutu reakcji czy przewidywania;
    część gałęzi decyduje co krok. [SPRAWDZONE: 00b60e70; INTERPRETACJA co do braku atrybutu]
13. **Gałęzie zależne od wersji silnika** w każdej przeczytanej funkcji. [SPRAWDZONE]
14. **Funkcje nie do przeczytania.** Decyzja z piłką przekracza czas dekompilatora, decyzja bez piłki i wykonanie są obcięte;
    sam autor miałby kłopot z przeglądem. [SPRAWDZONE]

Co z tego wynika dla lepszego projektu (krótko): jedna funkcja percepcji z jawnym błędem; lista opcji z oceną
użyteczności w jednej skali i wybór przez softmax z "temperaturą" z decyzji i opanowania; jedno losowanie na wybór,
osobne strumienie losowe dla decyzji, rozstrzygnięć i komentarza; spory rozstrzygane symetrycznie (bez zależności od
kolejności); rozkłady kalibrowane testami zamiast iloczynów; czas reakcji z atrybutu; instrukcje jako wagi w jednym miejscu.

## 5. Czego nie przeczytałem (do następnej sesji)

1. Środek decyzji z piłką 00bc8000: punktacja adresatów podania (okolice 00bc8e1f do 00bc91a8 i 00bcd7a3), dokładna kolejność
   strzał, podanie, prowadzenie, wybór rodzaju strzału (00bd1cbb do 00bd2bb8) i obszar bez wywołań 00bd2bb8 do 00bd51b9.
2. Druga połowa 00bd6660 (krycie, trzymanie dystansu, asekuracja, kanał, zakładka, wbieg w wolne pole).
3. Druga część 00b60e70 (prowadzenie piłki, dotknięcia, obrót z piłką, przytrzymanie).
4. Stałe fragmenty 00bb4aa0.
5. Funkcje pomocnicze z decyzji z piłką: 00b42a20, 00b4acd0, 00b762e0, 00b763f0, 00b88e90, 00b28150, 00b26650, 00b273d0,
   00b46820, 00b4a720, 00b4a7d0, 00b4a880, 00b8a440, 00b8e820, 00b74b70, 00b7cba0, 00b27d30, 00b4d0e0, 00b771a0, 00b86420,
   00b6f260, 00b73d50; predykaty roli i strefy 00b7cdb0, 00b7cdc0, 00b7ce10, 00b7ce90, 00b7cef0, 00b7cf20, 00b7cf50,
   00b7cf80; odczyty 00b1fd10, 00b1fd30, 00b1fd50; flagi lub losowania 00ba7f50, 00ba7f60, 00ba7fa0, 00ba8010, 00ba8020,
   00ba8030, 00ba8040.
6. Mapowanie pól atrybutów na nazwy (00b50050 po indeksach); tu nazwy cech są tylko wnioskiem z użycia.
7. Dokładny warunek, kiedy gracz bez piłki podejmuje nową decyzję w żywej grze (router jest wołany co krok; filtr wewnątrz
   00bd6660 nie został znaleziony).

## 6. Przeczytane w tej sesji (adresy)

00b37800 (fragmenty), 00be5640, 00b21200, 00b8a230, 00b95e10, 00b60e70 (część), 00bd6660 (część), 00b798d0, 00bc8000
(lista wywołań i trzy okna kodu), 00b4ce30, 00b75800, 00b52560, 00b590e0, 00b52ed0, 00b53960, 00b531d0, 00b77830,
00b77220, 00b77350, 00bbefd0, 00b76600, 00b4a9e0, 00b4a9f0, 00b73c40, 00ba8000, 00b4f820, 00b4f840, 00b1fe00, 00b1fdb0,
00b7ab60, 00b4a840, 00b4a670, 00ba7fd0, 00ba7fe0, 00ba7f30, 00b7af20. Razem 36 funkcji, plus odwołania do funkcji opisanych
w sesjach 1 do 3.

Proponowane nazwy robocze (nie nadane w Ghidrze, projekt tylko do odczytu): 00be5640 "decide_dispatch", 00b21200
"resolve_contests", 00b4ce30 "update_involved_flag", 00b52560 "in_trouble_must_release", 00b590e0 "check_one_on_one",
00b53960 "roll_dribble_desire", 00b531d0 "dribble_lane_check", 00b77830 "dir_suits_foot", 00b77220 "shot_skill_for_distance",
00b77350 "kick_skill_for_type", 00bbefd0 "plan_clearance", 00b76600 "point_in_danger_zone", 00b7af20 "has_trait_bits".
