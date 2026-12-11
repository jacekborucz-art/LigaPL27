# FM2005: silnik meczu, dokumentacja (sesja 5, 11 grudnia 2026)

Źródło: `test manager.exe` (FM2005) w Ghidrze, wyłącznie odczyt. Nic nie zmieniono w projekcie Ghidry, nic nie zapisano
w repozytorium. Opis mechanizmów własnymi słowami, bez kodu z dekompilacji i bez stałych liczbowych z FM2005.
Kontynuacja pliku `fm2005-przeplyw.md` (sesja 4). Nazwy akcji `ME_*` pochodzą z napisów w pliku gry (00b798d0).
Oznaczenia: **[SPRAWDZONE]** widziane w kodzie pod podanym adresem; **[INTERPRETACJA]** mój wniosek do potwierdzenia.

Ważna uwaga techniczna: dekompilator nie daje rady funkcjom 00bc8000 (decyzja z piłką), 00bd6660 (decyzja bez piłki),
00ba8810 (plan kopnięcia) i 00bb4aa0 (stałe fragmenty). W tej sesji czytałem pełną listę instrukcji maszynowych 00bc8000
i 00bd6660 (zapisaną do plików roboczych) oraz obcięte dekompilacje 00ba8810, 00bd6660 i 00bb4aa0 we fragmentach.

---

## A. Przegląd w 10 zdaniach

1. Każdy krok gry ma trzy fazy: wszyscy zawodnicy decydują, potem silnik rozstrzyga spory o piłkę, potem wszyscy wykonują
   akcje; decyzja to wpis do wspólnego rekordu (cel, prędkość, patrzenie, kod akcji, punktacja sporu). [SPRAWDZONE, sesja 4]
2. Zawodnik z piłką przechodzi przez długą kaskadę warunków (00bc8000), w której kilka razy woła jeden wielki planista
   kopnięcia (00ba8810) z różnymi trybami i akceptuje plan, gdy jego ocena przekracza próg. [SPRAWDZONE]
3. Planista kopnięcia przegląda wszystkich partnerów po kolei i dla każdego próbuje kilku rodzajów zagrania (podanie,
   prostopadłe w wolne pole, długa piłka pod pole karne, dośrodkowanie do zawodnika, wrzutka w pole, podanie w kanał,
   główką), każdy wariant sprawdza próbnym lotem piłki i zachowuje wariant o najwyższej ocenie. [SPRAWDZONE: 00ba8810]
4. Ocena adresata podania to suma premii i kar: ryzyko przechwytu z próbnego lotu, czy adresat właśnie wbiega w wolne pole
   lub w kanał, czy podanie idzie do tyłu, czy to oddanie piłki temu, kto ją właśnie podał, nacisk rywali na adresata,
   instrukcje drużyny i kilka losowań. [SPRAWDZONE: struktura w 00ba8810; wagi nie są tu podawane]
5. Rodzaj strzału jest wybierany kaskadą: karny, rzut wolny, główka w padzie, przewrotka, "pewny" strzał z bliska, potem
   lob, podkręcony, siłowy albo plasowany; w wyborze biorą udział preferowane zagrania zawodnika i porównania losowań.
   [SPRAWDZONE: 00bd1ccc do 00bd2bc4]
6. Wykonanie kopnięcia dokłada błąd kierunku i długości zależny od wylosowanej umiejętności zagrania, po czym piłka dostaje
   pełny, z góry policzony tor (odbicia, wiatr, podkręcenie, słupek, poprzeczka, linia bramkowa). [SPRAWDZONE: 00bcfb70 do
   00bd06a6, 00b726f0, 00b70bd0]
7. Bramkarz broni, gdy jego zasięg (losowany z cech i osłabiany przez zły kierunek ruchu, szybkość piłki, wysokość i krótki
   czas reakcji) pokrywa odległość do piłki; jakość obrony decyduje między złapaniem, odbiciem, piąstkowaniem a muśnięciem.
   [SPRAWDZONE: 00b598a0]
8. Gra bez piłki to druga kaskada (00bd6660): puść na aut, wyjście linią, dobitka, przechwyt, wyjście ze spalonego, piłka,
   doskok, zakładka, wbieg w kanał, wbieg w wolne pole, krycie, trzymanie dystansu, asekuracja bramkarza, pozycja
   taktyczna. [SPRAWDZONE: kolejność zapisów kodów akcji w 00bd6660]
9. Krycie łączy trzy źródła: ręczne przypisanie z taktyki, parę "krycie indywidualne" i wybór strefowy, w którym zawodnik
   ocenia rywali w promieniu od swojego punktu taktycznego z premią za zagrożenie i karą, gdy rywala kryje już ktoś inny.
   [SPRAWDZONE: 00bc5fc0, 00bb2880]
10. Ruch to plan ścieżki na wiele kroków naprzód z przyspieszeniem z cechy, ograniczonym tempem skrętu ciała, karą prędkości
    przy biegu bokiem lub tyłem i kosztem zmęczenia zależnym od wiatru; plan jest liczony raz i odtwarzany krok po kroku.
    [SPRAWDZONE: 00b42ed0]

---

## B. Przepływ decyzji zawodnika (kroki z adresami)

Każdy krok ma: **widzi**, **decyduje**, **cechy**, **losowania** (tylko liczba miejsc).

### B1. Router decyzji: 00be5640 (sesja 4)
- Widzi: kto ma piłkę, do kogo leci, czy jest stały fragment, czy zawodnik kryje rywala.
- Decyduje: rodzaj decyzji (z piłką, odbiór, bramkarz, stały fragment, bez piłki). Zawodnik z piłką czeka do swojego czasu
  decyzji i traci przy tym jakość posiadania. [SPRAWDZONE, sesja 4]
- Losowania: kilka.

### B2. Decyzja z piłką: kaskada 00bc8000
Kolejność bloków według adresów (każdy blok kończy decyzję, jeśli jego warunek przejdzie) [SPRAWDZONE: zapisy kodu akcji
pod +0x904 i skoki do wspólnego punktu zatwierdzenia planu 00bcfb70]:

1. **Paczka losowań startowych** (00bc80db do 00bc8181): kilka losowań z różnych cech, trzymanych do końca. [SPRAWDZONE, sesja 4]
2. **"W opałach"** 00b52560 (00bc822e). [SPRAWDZONE, sesja 4]
3. **Stały fragment**: plan kopnięcia albo `ME_WAIT_TO_FIND_SET_PIECE_ACTION` (00bc8346). [SPRAWDZONE]
4. **Sam na sam** 00b590e0 (00bc8362). [SPRAWDZONE]
5. **Wybicie na aut z powodu urazu** `ME_PUT_BALL_OUT_FOR_INJURY` (00bc8dbd): zawodnik kopie piłkę za linię boczną.
   [SPRAWDZONE]
6. **Bramkarz z piłką w rękach** (00bc8dcd do 00bc8f0c): najpierw planista w trybie "wyrzut lub wykop bramkarza"; jeśli plan
   jest dobry, zatwierdza; w trybie gry na czas sprawdza, czy ocena planu przekracza próg zależny od instrukcji; inaczej
   `ME_GK_USE_SIX_SECONDS` (00bc9098). Funkcja 00b779b0 daje flagę "tryb na czas albo pogoń za wynikiem" z minuty i
   różnicy bramek. [SPRAWDZONE; znaczenie flagi INTERPRETACJA]
7. **Zawodnik w opałach przy własnej bramce** (00bc9129 do 00bc91ea): planista w trybie "szybkie zagranie"; gdy brak planu
   i instrukcja każe wybijać, wybicie 00bbefd0; inaczej zwykłe podanie albo wybicie. [SPRAWDZONE]
8. **Prowadzenie dalej** `ME_CONTINUE_RUN_WITH_BALL` (00bc93bc), gdy droga z poprzedniego kroku jest wolna (00b531d0).
   [SPRAWDZONE]
9. **Szukanie wolnego miejsca do prowadzenia** (00bc9633 do 00bca012, dziewięć wywołań 00b56880) i **cztery warianty
   kierunku prowadzenia** (00bcaa78 do 00bcb27d: chęć prowadzenia 00b53960, wygoda nogi 00b77830, wolna droga 00b531d0).
   [SPRAWDZONE, sesja 4]
10. **Chęć strzału** (00bcb90c do 00bcc22b): suma umiejętności strzału dla odległości (00b77220), minus losowanie z jednej
    cechy, minus nacisk, plus cechy charakteru i morale, plus premia, gdy drużyna musi gonić wynik albo gra z kontry;
    porównana z progiem zależnym od odległości do bramki. Preferowane zagranie z grupy "strzały z dystansu" i instrukcja
    strzelania zmieniają warunek. [SPRAWDZONE: struktura; nazwy INTERPRETACJA]
11. **Obrót z piłką** `ME_TURN_ON_BALL` (00bcd754, 00bd0ccd, 00bd0dc2, 00bd16db, 00bd177b, 00bd19ec), punktacja sporu
    jako suma kilku losowań. [SPRAWDZONE: kody; warunki nieprzeczytane w całości]
12. **Główny planista podania** (00bcd7a3 i 00bce184): wynik planu i jego ocena są zapamiętane, potem porównywane z progami
    "dobre podanie" i z flagami chęci strzału i prowadzenia. [SPRAWDZONE: odczyt oceny planu z +0x190 i porównanie z progiem]
13. **Symulowanie faulu** `ME_TAKE_A_DIVE` (00bcef66, 00bcf119, 00bcf178). [SPRAWDZONE: kod]
14. **Przytrzymanie piłki** `ME_HOLD_UP_BALL` (00bcf741, 00bd0c20), **bramkarz upuszcza piłkę do rozegrania**
    `ME_GK_DROP_BALL_FOR_DISTRIBUTION` (00bcf76e, 00bd0c43), **minięcie bramkarza** `ME_ATTEMPT_TO_ROUND_KEEPER` (00bcf81d),
    **wypuszczenie piłki i bieg za nią** `ME_PLAY_BALL_AHEAD_AND_RUN_ONTO` (00bcf97f, z trzema sprawdzeniami wolnej drogi
    00b531d0). [SPRAWDZONE: kody]
15. **Zatwierdzenie kopnięcia** (00bcfb70 do 00bd06a6): opis w D2. Kod akcji = rodzaj z planu. [SPRAWDZONE]
16. **Strzał** (00bd0b15 i 00bd1b50 do 00bd65f7): wybór rodzaju (D3), celowanie (blok nieprzeczytany, H), zapis kodu
    = rodzaj strzału, punktacja sporu = jakość posiadania z dodatkiem. [SPRAWDZONE]

- **Widzi**: dokładne położenia wszystkich, przewidywany tor piłki, nacisk, bramkarza rywala (00b76bd0 zwraca obiekt
  z tablicy meczu po stronie drużyny, najpewniej bramkarza rywala [INTERPRETACJA]), minutę i wynik.
- **Cechy** (nazwy [INTERPRETACJA]): wykończenie, strzały z dystansu, główki, karne, rzuty wolne, podania, dośrodkowania,
  prowadzenie, technika lub flair, decyzje, opanowanie, lepsza i słabsza noga, szybkość.
- **Losowania**: około dwustu sześćdziesięciu miejsc bezpośrednich w funkcji (sesja 4); w jednej decyzji wykonuje się
  tylko część.

### B3. Wybór adresata i rodzaju zagrania: 00ba8810
- Wejście: tryb (zwykły, szybki, bramkarz, stały fragment). Wyjście: plan kopnięcia (rodzaj, punkt celu, wysokość celu,
  odległość, kąt uniesienia, siła, podkręcenie, flaga, ocena, adresat) i adresat. [SPRAWDZONE: kopiowanie rekordu planu]
- **Gałęzie wstępne** [SPRAWDZONE]: wyrzut z autu (trzy warianty: normalny, wzdłuż linii, na bliższy słupek), rzut wolny
  lub rożny, wrzutka w pole, podanie w pole, wybicie od bramki, rzut wolny w kierunku pola, główka w pole, podanie w kanał,
  główka w kanał, wybicie w kanał, długa piłka pod pole karne.
- **Pętla po partnerach** (od miejsca 00bac397 w dekompilacji): pomija partnerów nieaktywnych, samego siebie, zbyt bliskich
  i zbyt dalekich, partnerów na spalonym, a przy zagraniach bramkarza zbyt odległych. [SPRAWDZONE]
- **Dla każdego partnera**:
  - limit siły podania zależny od odległości, od cechy podającego i od tego, czy podanie idzie "na dobrą nogę";
  - czy piłka dotrze, zanim dojdzie do niej rywal (00b46820); jeśli nie, partner odpada;
  - **ryzyko** z próbnego lotu (00b2aa40); wartość = jakość pozycji adresata do kwadratu minus ryzyko do kwadratu;
    słabsza noga zmniejsza wartość; [SPRAWDZONE: struktura]
  - premie: adresat wbiega w wolne pole, w kanał albo robi zakładkę (premia dzielona przez nacisk na adresata, większa
    w strefach bliżej bramki rywala); adresat jest wyznaczonym "rozgrywającym lub celem" drużyny; instrukcje drużyny
    dotyczące stylu podań; [SPRAWDZONE]
  - kary: podanie do tyłu (rośnie z długością i przy bezpośrednim stylu gry), oddanie piłki temu, kto ją podał (chyba że to
    "jeden-dwa"), podanie do partnera w opałach; [SPRAWDZONE]
  - **podanie w wolne pole przed partnerem**: wywołanie 00b56880 wokół partnera; punkt jest przyjęty, gdy jest dość daleko
    od podającego, a ocena wolnego miejsca rośnie z kwadratem odległości; [SPRAWDZONE: 00baf6xx w dekompilacji]
  - losowania: kilka na partnera (z cech podającego, z cechy "decyzji", z cechy adresata). [SPRAWDZONE: liczba miejsc
    widoczna w każdej gałęzi]
- **Wybór**: zostaje plan z najwyższą oceną; przy remisie decyduje kolejność partnerów w tablicy. [SPRAWDZONE: porównanie
  "większe niż dotychczasowe" w kilkunastu miejscach]
- **Rodzaj końcowy**: zwykłe podanie, dośrodkowanie do zawodnika (gdy adresat jest w polu karnym i podający na skrzydle),
  wyrzut bramkarza. Siła i kąt uniesienia są losowane między dwiema granicami, podkręcenie losowane, ze znakiem zależnym
  od nogi, i osłabione przy słabszej nodze. [SPRAWDZONE: koniec 00ba8810]

### B4. Decyzja bez piłki: 00bd6660 (kolejność zapisów kodu akcji)
[SPRAWDZONE: adresy zapisów pod +0x904]
1. puść na aut (00bd69e8), zostaw bramkarzowi (00bd6a43), wyjście linią (00bd6c7a);
2. bieg po podanie zwrotne (kontynuacja), dobitka i kontynuacja (00bd714b, 00bd7266);
3. krycie przy wybiciu od bramki (00bd77d6), pozycja taktyczna (00bd7889), do piłki (00bd7a4a);
4. przechwyt niskiej i wysokiej piłki (00bd7b76, 00bd7b82), wyjście ze spalonego (00bd7c4a), dalej przyjęcie wyrzutu
   (00bd7c92);
5. odbicie lub przyjęcie piłki w biegu, kod `ME_DEFLECT_BALL` (00bd7ef9 i dalej), kontynuacja przechwytu, kontynuacja biegu
   do piłki;
6. odmowy: "nie chce mi się" i "za zmęczony" (00bdd51e, 00bdb6c0), brak akcji;
7. **doskok** `ME_MOVE_TO_CLOSE_DOWN_BALL_PLAYER` (00bdd895, 00bddb12), opis w B5;
8. **zakładka** kontynuacja i nowa (00bde7af, 00bdef5a), **wbieg w kanał** (00bdebeb), **wbieg w wolne pole** (00bdf539,
   00bdf5c6, 00bdf7e4), opis w B6;
9. **krycie zawodnika z piłką** (00be1a62), **trzymanie dystansu do odbierającego** (00be2585), **krycie zawodnika**
   (00be2d72, 00be3e21), **trzymanie dystansu do zawodnika** (00be3325, 00be4482, 00be44ad), opis w B7;
10. **asekuracja bramkarza** `ME_MOVE_TO_COVER_KEEPER` (00be46ef), pozycja taktyczna (00be48da, 00be515d, 00be558e),
    wyjście ze spalonego (00be5428).

### B5. Doskok (pressing): fragment 00bdb6d3 do 00bddb12
- **Kto**: zawodnik, który jest pierwszy w kolejce do piłki, albo ten, który kryje posiadacza, albo ktoś w zasięgu doskoku,
  gdy przy posiadaczu jest mniej partnerów zaangażowanych, niż pozwala limit (licznik zaangażowania z sesji 4). [SPRAWDZONE]
- **Zasięg doskoku**: wartość z instrukcji "doskok" zawodnika, skalowana według roli (ostrzej dla wyznaczonego kryjącego),
  powiększona, gdy drużyna gra z kontry albo goni wynik, plus składnik z sumy kilku cech (najpewniej pracowitość, agresja,
  determinacja [INTERPRETACJA]). Doskok startuje, gdy posiadacz jest bliżej niż ten zasięg. [SPRAWDZONE: struktura]
- **Cel**: przewidywany punkt przyjęcia lub punkt posiadacza za chwilę, przesunięty po stronie własnej bramki, ale tylko
  wtedy, gdy losowanie z iloczynu trzech cech przegra z wartością osobowości; inaczej zawodnik biegnie wprost na piłkę.
  Prędkość: sprint albo bieg, wybierany losowaniem porównanym z "pilnością". Doskok do bramkarza z piłką ma osobną gałąź.
  [SPRAWDZONE]
- **Odbiór od razu**: gdy zawodnik jest bardzo blisko posiadacza, decyzja od razu woła rozstrzygnięcie kontaktu (00b53ac0),
  czyli próbę odbioru. [SPRAWDZONE: 00bdbec8]
- Losowania: kilka (iloczyn trzech cech, dwa losowania wyboru celu, jedno na prędkość).

### B6. Wbiegi wspierające: 00bde572 do 00bdfad9
- **Zakładka**: dla bocznego obrońcy (bity roli: obrońca plus strona, 00b4a720) albo skrzydłowego (00b1fd50); wymaga, by
  pas wzdłuż skrzydła przed nim był pusty: siatka zajętości boiska (00b75a80) liczy zawodników w komórkach wzdłuż promienia
  przed zawodnikiem; kontynuacja zakładki trwa, dopóki warunki są aktualne. [SPRAWDZONE]
- **Wbieg w kanał**: warunki: instrukcja zawodnika, strona boiska względem piłki (00b4f7f0), liczba partnerów, którzy już
  wbiegają za linię (00b86ab0, limit jednoczesnych wbiegów), losowanie z cechy gry bez piłki (00b1fda0), losowanie
  z cechy "technicznej" (00b1fe00), preferowane zagrania. [SPRAWDZONE]
- **Wbieg w wolne pole**: szukanie wolnego miejsca (00b56880) w kilku wariantach; po wybraniu punktu sprawdzenie spalonego
  z błędem percepcji (00ba83f0). [SPRAWDZONE]
- **Unikanie spalonego**: 00ba83f0 liczy, o ile zawodnik jest za przedostatnim obrońcą względem piłki; dodaje błąd losowany
  tym mniejszy, im wyższa cecha gry bez piłki lub przewidywania [INTERPRETACJA: nazwa], oraz błąd, gdy obrońca jest daleko
  od piłki; wynik decyduje, czy biec dalej, czy wrócić `ME_MOVE_ONSIDE`. [SPRAWDZONE]
- Losowania: kilkanaście miejsc w tej części.

### B7. Krycie: 00bc5fc0 i 00bb2880
- **Kolejność źródeł** [SPRAWDZONE: 00bc5fc0]:
  1. w końcówce stałego fragmentu: dotychczasowy cel, jeśli jest blisko;
  2. ręczne przypisanie z taktyki (indeks rywala zapisany u zawodnika);
  3. para "krycie indywidualne" (instrukcja 00b77cb0); gdy cel jest za daleko, przechodzi do wyboru strefowego;
  4. wybór strefowy 00bb2880.
- **Wybór strefowy** 00bb2880 [SPRAWDZONE]:
  - punkt odniesienia: połowa drogi między zawodnikiem a jego punktem taktycznym; promień większy w tercji obronnej,
    zmniejszany przy ofensywnym nastawieniu i u zawodników nieobronnych;
  - dla każdego rywala: odległość od punktu odniesienia, premia za rywala w strefie zagrożenia i za rywala, który jest
    adresatem podania, kara, gdy rywala kryje już ktoś inny (licznik kryjących przy rywalu), premia za zachowanie
    dotychczasowego celu (histereza), korekty według roli (obrońca patrzy na rywali głębiej od siebie);
  - kilka losowań z cechy ustawiania się [INTERPRETACJA: nazwa], które mieszają ocenę, czyli błąd wyboru;
  - ponowny wybór najwcześniej po kilku krokach od poprzedniego (znacznik czasu przy zawodniku).
- **Ciasne krycie albo dystans**: gałęzie `ME_MOVE_TO_MARK_PLAYER` i `ME_MOVE_TO_STAND_OFF_PLAYER` (00be2d72, 00be3325);
  wybór zależy od instrukcji "ciasne krycie" (00b77d10) i od odległości do piłki. [SPRAWDZONE: kody i wywołania;
  dokładny warunek INTERPRETACJA]
- Losowania: do kilku na każdego ocenianego rywala.

### B8. Bramkarz: 00bc0670 (sesja 3) i obrona 00b598a0 (D4)

### B9. Rozstrzygnięcie sporów 00b21200 i wykonanie 00b60e70 (sesja 4)

---

## C. Model ruchu (00b42ed0)

[SPRAWDZONE: 00b42ed0, chyba że zaznaczono]
1. **Plan na wiele kroków**: funkcja liczy całą ścieżkę z góry i zapisuje ją do bufora zawodnika krok po kroku (pozycja,
   kierunek ciała, prędkość, koszt wysiłku). Zwraca krok dotarcia. Wykonanie potem tylko odtwarza bufor.
2. **Przyspieszenie**: przyrost prędkości na krok zależy od jednej cechy (najpewniej przyspieszenie [INTERPRETACJA]);
   prędkość rośnie do zadanej maksymalnej.
3. **Skręt**: zdolność skrętu zależy od sumy dwóch cech (najpewniej zwinność i równowaga [INTERPRETACJA]). Gdy nowy kierunek
   różni się od bieżącego, bieżąca prędkość jest obcinana proporcjonalnie do kąta, a przyspieszenie jest słabsze, dopóki
   ciało się nie obróci. Ciało obraca się o ograniczony kąt na krok.
4. **Patrzenie**: tryb z rekordu decyzji wyznacza, gdzie ma patrzeć ciało: na piłkę, na bramkę rywala, na własną bramkę,
   na rywala, na kierunek pośredni między piłką a celem, albo tak jak teraz. Gdy patrzenie różni się od kierunku biegu,
   prędkość maksymalna jest mnożona przez czynnik malejący z kątem (bieg bokiem i tyłem są wolniejsze, lepsza zwinność
   łagodzi karę).
5. **Z piłką**: przy prowadzeniu kierunek obrotu zależy od lepszej nogi, a słabsza noga zawęża dozwolony obrót.
6. **Zmęczenie**: koszt kroku rośnie z prędkością i z wiatrem w twarz (kąt do kierunku wiatru, siła wiatru); zapas sił
   zawodnika jest zmniejszany. [SPRAWDZONE: składnik wiatru w 00b42ed0]
7. **Prędkość według odległości**: chód, trucht, pośrednia albo sprint (00b42370, 00b42320, 00b46880, 00b422a0), często
   losowana między dwoma poziomami (00b42920). [SPRAWDZONE, sesja 2 i 4]
8. **Kierunek ciała przy doskoku i przechwycie**: osobna funkcja 00b86d30 liczy kąt do przewidywanego położenia piłki.

---

## D. Wykonanie i wynik

### D1. Podanie, dośrodkowanie, wybicie: plan
- Plan powstaje w 00ba8810 (B3) albo w 00bbefd0 (wybicie, sesja 4). Zawiera rodzaj, punkt celu, wysokość celu, odległość,
  kąt uniesienia, siłę, podkręcenie, ocenę i adresata. [SPRAWDZONE]
- Siła i kąt uniesienia: losowane między granicami zależnymi od rodzaju i odległości. Podkręcenie: losowane, ze znakiem
  według nogi, osłabiane przy słabszej nodze. [SPRAWDZONE]

### D2. Zatwierdzenie kopnięcia i błąd wykonania (00bcfb70 do 00bd06a6)
- Losowanie umiejętności zagrania dla rodzaju (00b77350, kilka wywołań), sprawdzenie nogi (00b77830), losowanie decyzji
  (00b7ab60). [SPRAWDZONE]
- Błąd: losowy błąd kierunku i losowy błąd długości, ograniczone tym mocniej, im wyższa wylosowana umiejętność; potem
  punkt celu jest liczony od nowa z kąta i długości; wysokość celu losowana. [SPRAWDZONE: struktura; wielkości pominięte]
- Zapis: kod akcji = rodzaj z planu; punktacja sporu = jakość posiadania plus dodatek. [SPRAWDZONE]

### D3. Wybór rodzaju strzału (00bd1ccc do 00bd2bc4)
Kaskada, pierwszy spełniony warunek wygrywa [SPRAWDZONE: zapisy rodzaju do pola planu]:
1. rzut karny: losowanie z cechy kontra małe losowanie; przy wygranej losowo jeden z trzech: siłowy, plasowany,
   "w drugą stronę"; przy przegranej karny domyślny;
2. rzut wolny bezpośredni;
3. zawodnik właśnie rzuca się do główki: główka w padzie;
4. zawodnik ustawiony do przewrotki: przewrotka;
5. główka z bardzo bliska albo przy pustej bramce: główka "na pewno";
6. strzał nogą bardzo blisko bramki lub w sytuacji sam na sam: strzał "na pewno";
7. główka: plasowana albo siłowa (porównanie losowań z cech);
8. lob: gdy bramkarz rywala jest wysunięty (kilka odczytów jego pozycji), z udziałem preferowanego zagrania "lob";
9. strzał podkręcony: przy preferowanym zagraniu "podkręca piłkę";
10. siłowy albo plasowany: kilka par losowań z cechy technicznej i z cechy strzału; preferowane zagranie z grupy "siła lub
    plasowanie" przesuwa wybór.
- Losowania: kilkadziesiąt miejsc w tej części; w jednej decyzji wykonuje się kilka.

### D4. Celowanie strzału
- Po wyborze rodzaju silnik skacze przez tablicę rozgałęzień (jeden wpis na rodzaj strzału) do bloków celowania. **Bloki nie zostały
  rozpoznane jako kod przez Ghidrę** (00bd2bf6 do 00bd4c61), więc ich treści nie przeczytałem. [SPRAWDZONE: tablica
  skoków pod 00bd6608 wskazuje na ten obszar]
- Po celowaniu: przycięcie podkręcenia i siły; osobne reguły dla strzału podkręconego i rzutu wolnego zależne od lepszej
  nogi i słabszej nogi (00bd50c9 do 00bd5400). [SPRAWDZONE]
- Dalej: kąt do bramki z tablicy kątów (00b22de0), wiele losowań z umiejętności strzału (00b77220) i z jednej cechy,
  przeliczenie punktu celu z kąta i długości (00bd5efd do 00bd63f0). Na końcu zapis pozycji bramkarza rywala do planu
  strzału. [SPRAWDZONE: lista wywołań]; że to rozrzut strzału [INTERPRETACJA, mocna].

### D5. Wykonanie kopnięcia: 00b4f8f0
- Kopiuje plan do "bieżącego kopnięcia", zapisuje statystyki i komentarz, zaznacza adresata, sprawdza spalonego w chwili
  zagrania (00b482a0), zdejmuje flagę "ostatni kontakt" itd., a potem wystrzeliwuje piłkę (00b726f0). Tu nie ma nowego
  błędu. [SPRAWDZONE]

### D6. Lot piłki: 00b726f0 i 00b70bd0
- 00b726f0 dzieli lot na odcinki między odbiciami; czas lotu z odległości i siły; podkręcenie daje boczne odchylenie
  rosnące z długością; po każdym odbiciu piłka traci energię zależnie od stanu murawy. Jedno losowanie zapamiętane przy
  piłce. [SPRAWDZONE]
- 00b70bd0 (nazwa w napisie błędu: `MATCH_BALL::plot_bounce`) liczy tor krok po kroku do wypełnienia bufora; dokłada
  dryf od wiatru; wykrywa przecięcie linii bramkowej między słupkami pod poprzeczką (bramka, zapis drużyny i kroku),
  trafienie w słupek lub poprzeczkę (losowy kąt odbicia z pętli losowań, aż kąt będzie sensowny), wyjście poza boisko.
  [SPRAWDZONE]
- Wniosek: wynik "gol czy nie" jest geometryczny na z góry policzonym torze; losowość weszła wcześniej (błąd kopnięcia),
  a potem tylko w odbiciu od słupka i w obronie bramkarza. [SPRAWDZONE]

### D7. Obrona bramkarza: 00b598a0
[SPRAWDZONE: 00b598a0; nazwy cech INTERPRETACJA]
1. Bramkarz bierze przewidywane położenie piłki w najbliższych krokach.
2. **Zasięg**: składnik bazowy (00b4ef80) plus losowania z dwóch cech (najpewniej refleks i skoczność lub wzrost),
   pomnożone przez czynnik meczu; obniżany, gdy bramkarz biegnie w innym kierunku niż piłka.
3. **Kary**: piłka wysoko ponad zasięg rąk; szybka piłka (kara rośnie szybko powyżej pewnej szybkości); bardzo krótki czas
   od strzału (krzywa reakcji z tablicy); losowanie z cechy zmniejsza karę.
4. Jeśli suma odległości i kar przekracza zasięg: brak obrony (`ME_NOT_SAVED`) albo próba w następnym kroku.
5. **Jakość obrony**: zasięg minus kary, plus kilka losowań z cechy chwytania, minus kwadrat odległości do piłki, minus
   składnik pogody (deszcz, śnieg, wiatr: każdy rodzaj ma inną karę), minus składnik szybkiej piłki z daleka.
6. **Wynik**: złapanie (`ME_CATCH_BALL` albo `ME_SAVE_HELD`), złapanie nisko, piąstkowanie (wysokie piłki po dośrodkowaniu),
   odbicie przed siebie (`ME_SAVE_NOT_HELD`), muśnięcie (`ME_SAVE_SLIGHTEST_TOUCH`), "rozrzucenie" piłki; wybór przez progi
   jakości i jedno losowanie. Wynik wchodzi do sporu (00b21200) jak każda akcja z piłką.
- Losowania: kilkanaście miejsc.

### D8. Drybling i odbiór
- Wybór dryblingu: chęć prowadzenia (00b53960), wolna droga (00b531d0), wolne miejsce (00b56880). [SPRAWDZONE, sesja 4]
- Rozstrzygnięcie: spór w 00b21200 po punktacji; odbiór i kontakt w 00b53ac0. [SPRAWDZONE, sesje 2 i 4]
- Wykonanie prowadzenia w drugiej części 00b60e70: nieprzeczytane (H).

---

## E. Stałe fragmenty (wysoki poziom)

[SPRAWDZONE: 00b6dfd0, początek 00bb4aa0; reszta 00bb4aa0 obcięta]
1. **Wykonawca** (00b6dfd0): najpierw rozstawienie wszystkich (00bb4aa0); potem ustawienie piłki; potem czas startu
   wykonania: teraz plus opóźnienie losowe, dłuższe przy grze na czas i wolniejszym tempie drużyny; wykonawca dostaje
   piłkę z jakością posiadania; cofa się od piłki o losowy rozbieg wzdłuż kierunku zagrania, przesunięty według lepszej nogi,
   z akcją `ME_STEP_BACK_TO_TAKE_SET_PIECE`. Rozpoczęcie gry: od razu podanie do partnera `ME_KICK_OFF_PASS` przez
   wywołanie decyzji z piłką i wykonania. Rzut karny: jakość posiadania z iloczynu trzech losowań jednej cechy.
2. **Ilu zostaje z tyłu** (00bb4aa0, początek): liczba z funkcji drużyny (00b8dc50), zwiększana przy kontrze, zmniejszana,
   gdy drużyna goni wynik. [SPRAWDZONE]
3. **Bramkarz w polu karnym rywala**: w końcówce, przy przegranej i przy odpowiedniej instrukcji, bramkarz idzie na rożny;
   decyduje minuta, różnica bramek i losowanie. [SPRAWDZONE: struktura]
4. **Role**: każdy zawodnik ma bity ról stałych fragmentów skopiowane z taktyki (00b86420). Funkcja 00bb4aa0 zamienia bity
   na kody akcji: rożny w ataku (bliższy słupek, dalszy słupek, przedłużenie na bliższym, stań na dalszym, atak z linii pola,
   przeszkadzaj bramkarzowi, czekaj przed polem, krótko, kryj wysuniętego, z tyłu, pozycja taktyczna), rożny w obronie (kryj
   bliższy słupek, dalszy słupek, wysokiego, niskiego, zawodnika, doskok, z przodu, z tyłu), rzuty wolne (mur, stań przy
   wykonawcy, przebiegnij nad piłką, stań przed bramkarzem, rozbij mur, krycie), wyrzuty z autu z dwóch stron (krótko, czekaj
   przed polem, bliższy słupek, z tyłu, do przodu, krycie). [SPRAWDZONE: kody w 00bb4aa0 i nazwy z 00b798d0]
5. **Wybór zagrania wykonawcy**: przez planistę 00ba8810 w trybie stałego fragmentu (gałęzie wyrzutu, rożnego, rzutu
   wolnego, wybicia od bramki). [SPRAWDZONE]

---

## F. Słabości projektu FM2005

1. **Ocena podania i ocena strzału w różnych skalach.** Planista daje liczbę dla najlepszego podania; strzał i drybling mają
   własne "chęci" i progi. Wybór między nimi to kaskada progów, a nie porównanie jedną miarą. [SPRAWDZONE: 00bc8000]
2. **Jeden planista robi wszystko.** 00ba8810 wybiera rodzaj, adresata, punkt, siłę, uniesienie i ocenę w jednej funkcji
   bardzo dużego rozmiaru, z gałęziami zależnymi od wersji silnika. Każda zmiana wag grozi niechcianym skutkiem gdzie indziej.
   [SPRAWDZONE]
3. **Remisy rozstrzyga kolejność w tablicy** (adresat podania, spór o piłkę). [SPRAWDZONE: porównania "większe niż"]
4. **Premie i kary jako twarde skoki** (wielkie stałe dodawane do oceny przy jednym bicie instrukcji). Zachowanie zmienia się
   skokowo, trudno je stroić. [SPRAWDZONE]
5. **Iloczyny losowań** (doskok, karny, chęć prowadzenia): rozkłady mocno skośne, wpływ cech nieczytelny. [SPRAWDZONE]
6. **Doskonała percepcja z błędem doklejonym w kilku miejscach** (spalony, wybór krycia, punkt przechwytu). Brak jednego
   modelu "co zawodnik widzi". [SPRAWDZONE]
7. **Tor piłki liczony z góry do końca**: każda zmiana (rykoszet, dotknięcie) wymaga liczenia od nowa; łatwo o niespójność
   między planem a fizyką. [SPRAWDZONE: 00b726f0, 00b70bd0]
8. **Losowy kąt odbicia od słupka w pętli "losuj, aż pasuje"**: niedeterministyczna liczba losowań przesuwa strumień losowy
   całego meczu. [SPRAWDZONE: 00b70bd0]
9. **Decyzja bez piłki co krok z "kontynuacjami"**: zamiast jednego mechanizmu histerezy każdy rodzaj ruchu ma własną
   kontynuację z własnymi warunkami; łatwo o migotanie decyzji albo o zbyt długie trzymanie się starego planu. [SPRAWDZONE]
10. **Kod nieczytelny dla narzędzi** (funkcje zbyt duże, tablica skoków strzałów nierozpoznana). Sam autor miałby kłopot
    z przeglądem i testami. [SPRAWDZONE]
11. **Wspólny rekord planu kopnięcia w obiekcie meczu** zapisywany przez wielu zawodników w jednym kroku. Ryzyko, że plan
    jednego zawodnika zostanie nadpisany przed wykonaniem. [SPRAWDZONE: plan pod +0x160 obiektu meczu; INTERPRETACJA co do
    ryzyka]
12. **Pogoda i wiatr w wielu miejscach osobno** (ruch, lot, bramkarz), każda z własną formułą. [SPRAWDZONE]

---

## G. Co wziąć do LigaPL27, a czego nie kopiować

Pomysły (własnymi słowami, bez liczb FM2005):
1. **Lista opcji z jedną skalą użyteczności**: podanie do każdego partnera, podanie w wolne pole, strzał, drybling, wybicie,
   przytrzymanie. Każda opcja ma szansę powodzenia i wartość wyniku; wybór przez softmax z "temperaturą" z cechy decyzji.
2. **Próbny lot jako wspólny test ryzyka** (dobry pomysł FM2005): przed wyborem podania sprawdzić, kto dojdzie pierwszy do
   piłki. Warto to robić tańszą, analityczną metodą (czas dotarcia do punktu na torze).
3. **Wartość pozycji adresata** jako jedna mapa zagrożenia boiska (zamiast rozproszonych premii za strefy i role).
4. **Limit jednoczesnych wbiegów i siatka zajętości** (dobre pomysły FM2005): drużyna nie powinna wysyłać wszystkich
   w ten sam kanał. Siatkę warto liczyć raz na krok dla całego meczu.
5. **Krycie strefowe z histerezą i licznikiem kryjących** (dobry pomysł): ocena rywala według zagrożenia i odległości,
   premia za dotychczasowy cel, kara za podwójne krycie, ale w jednej ciągłej formule.
6. **Pressing jako decyzja drużyny**: wyznaczyć jednego naciskającego i jednego asekurującego na podstawie czasu dotarcia,
   a cechy (pracowitość, agresja) niech zmieniają próg i intensywność.
7. **Błąd wykonania z umiejętności**: rozrzut kierunku i siły z rozkładu o średniej zero i szerokości malejącej z cechą
   i rosnącej z naciskiem, słabszą nogą i trudnością piłki. Jedno losowanie na wymiar.
8. **Obrona bramkarza jako zasięg kontra wymagany ruch**: dobry, czytelny model; dodać czas reakcji jako jawny parametr.
9. **Plan ruchu z przyspieszeniem i ograniczonym skrętem**: wziąć ideę, ale liczyć krótszy horyzont i odświeżać, zamiast
   zapisywać długi bufor.
10. **Rodzaj strzału jako wynik oceny**, nie kaskady: każdy rodzaj (siła, plasowanie, lob, podkręcenie) ma szansę trafienia
    i szansę gola przy danej pozycji bramkarza; wybór jak w punkcie 1, preferowane zagrania jako wagi.
11. **Osobne strumienie losowe** dla decyzji, wykonania, bramkarza i fizyki piłki; brak pętli "losuj, aż pasuje".
12. **Instrukcje i preferowane zagrania jako wagi w jednym miejscu**, z testami, które sprawdzają ich wpływ na statystyki.

Czego nie kopiować:
- żadnych stałych, progów ani wag z FM2005;
- jednej wielkiej funkcji decyzji i jednego wielkiego planisty;
- iloczynów losowań i dwutrybowych losowań "cały zakres albo górna połowa";
- rozstrzygania remisów kolejnością w tablicy;
- wspólnego rekordu planu w obiekcie meczu;
- gałęzi zależnych od wersji silnika;
- pętli "losuj, aż pasuje" przy odbiciach.

---

## H. Czego nie przeczytałem

1. **Bloki celowania strzału** (00bd2bf6 do 00bd4c61): Ghidra nie rozpoznała ich jako kodu (tylko tablica skoków 00bd6608).
   Bez ręcznego rozkodowania bajtów nie da się ich przeczytać w trybie tylko do odczytu.
2. **00bb4aa0 w całości**: dekompilacja obcięta; brak szczegółów muru, rozstawienia przy rzucie wolnym pośrednim i części
   wyrzutów z autu.
3. **Środkowa część 00bd6660** między 00be1a62 a 00be46ef: przeczytałem tylko funkcje pomocnicze i kody, bez pełnych warunków
   wyboru między ciasnym kryciem a trzymaniem dystansu.
4. **Druga część 00b60e70**: wykonanie prowadzenia, obrotu, przytrzymania i dotknięć.
5. **Warunki gałęzi** obrotu z piłką, przytrzymania, minięcia bramkarza, symulowania faulu i "wypuść i biegnij" w 00bc8000
   (znam adresy i kody, nie znam pełnych warunków).
6. **Mapowanie pól cech na nazwy** (00b50050): wszystkie nazwy cech w tym dokumencie to wnioski z użycia.
7. Funkcje pomocnicze nieczytane: 00b84f10 (za 00b88e90), 00b77c50, 00b73e00, 00b7d040, 00b7d000, 00b7d110, 00b7d140,
   00b7d180, 00b4ef80 (zasięg bramkarza), 00b77750 (wysokość zasięgu bramkarza), 00b8dc50 (ilu zostaje z tyłu), 00b9d110,
   00b7e740, 00b4a9b0, 00b4a9d0, 00b86b90, 00b4f7c0, 00b4a6a0, 00b4a6d0, 00b4a680.
8. Dokładny sposób, w jaki ocena najlepszego podania jest porównywana z chęcią strzału i prowadzenia w drugiej połowie
   kaskady (00bce1aa do 00bcf9ff): widzę porównania z progami, nie znam pełnej logiki.

---

## Czas następnej decyzji (pytanie 5)

[SPRAWDZONE, chyba że zaznaczono]
1. Router woła decyzję każdego zawodnika w każdym kroku (sesja 4).
2. **Z piłką**: zawodnik czeka do swojego czasu decyzji (`ME_WAITING_TO_MAKE_ON_BALL_DECISION`), tracąc jakość posiadania.
   Czas ustawia m.in. obsługa przyjęcia i bramkarz z piłką (zapisy pola czasu decyzji w 00bc90af, 00bcfc32, 00bd099b).
3. **Bez piłki**: decyzja jest liczona co krok, ale gałęzie "kontynuacji" (`CONTINUE_*`) sprawdzają poprzednią akcję
   i jej czas decyzji; dopóki czas nie minął i warunki są aktualne, zawodnik zostaje przy starym planie bez przeliczania
   (przykład: dobitka 00bd6fa2 do 00bd715d). Kilka gałęzi ustawia czas na następny krok, czyli wymusza ponowną decyzję.
4. **Czas po ruchu**: wykonanie akcji ustawia czas decyzji na wcześniejszy z dwóch: koniec planu biegu albo krótki stały
   horyzont (sesja 4). Plan biegu (00b42ed0) zwraca krok dotarcia.
5. **Rozłożenie w czasie**: brak jawnego rozkładania decyzji między zawodników. Rozłożenie powstaje samo, bo plany biegu
   mają różne długości. [INTERPRETACJA: brak osobnego mechanizmu w przeczytanych funkcjach]
6. Atrybut reakcji nie wpływa jawnie na czas decyzji bez piłki w przeczytanych miejscach. [INTERPRETACJA]
7. **Doskok** ustawia czas decyzji na następny krok, więc naciskający poprawia cel co krok. [SPRAWDZONE: 00bdd895]

---

## Funkcje przeczytane w tej sesji (jedna linia na funkcję)

| Adres | Co robi |
|---|---|
| 00bc8000 | Decyzja z piłką; pełna lista instrukcji maszynowych przeczytana oknami; kaskada opcji opisana w B2. |
| 00bd6660 | Decyzja bez piłki; pełna lista instrukcji i obcięta dekompilacja; kolejność gałęzi w B4, doskok w B5, wbiegi w B6. |
| 00ba8810 | Planista kopnięcia: gałęzie stałych fragmentów i pętla po partnerach z oceną; wybór najlepszego planu. |
| 00b798d0 | Zamiana kodu akcji na nazwę `ME_*` (użyte do odczytu kodów). |
| 00b23200 | Odległość między dwoma punktami (przez 00b230f0). |
| 00b27320 | Różnica dwóch kątów w zakresie półobrotu. |
| 00b28150 | Sprawdzenie bitów roli zawodnika (rola obronna lub podobna) [INTERPRETACJA: dokładne znaczenie]. |
| 00b88e90 | Flaga liczona raz i zapamiętana w obiekcie zawodnika (przez 00b84f10) [INTERPRETACJA: znaczenie]. |
| 00b8e820 | Liczba bazowa plus podwojona różnica liczby zawodników na boisku między drużynami. |
| 00b86420 | Kopiowanie instrukcji z taktyki do zawodnika: bity roli, instrukcje indywidualne, role stałych fragmentów, doskok, tempo. |
| 00b779b0 | Flaga trybu gry z minuty i różnicy bramek (gra na czas albo pogoń za wynikiem) [INTERPRETACJA]. |
| 00b77b10 | Odczyt flagi drużyny (najpewniej gra z kontry) [INTERPRETACJA]. |
| 00b78860 | Wartość stylu podań lub bezpośredniości drużyny z nadpisaniem w trybach specjalnych [INTERPRETACJA]. |
| 00b22de0 | Kąt między punktami z tablicy kątów, z wariantem dla przesunięcia o pół komórki. |
| 00b22c60 | Kąt między punktami z tablicy kątów. |
| 00b76bd0 | Odczyt obiektu z tablicy meczu po stronie drużyny (najpewniej bramkarz rywala) [INTERPRETACJA]. |
| 00b86d30 | Kąt ciała w stronę przewidywanego położenia piłki. |
| 00b704c0 | Bieżący krok gry. |
| 00b77cb0 | Bit instrukcji zawodnika lub drużyny (najpewniej krycie indywidualne) [INTERPRETACJA]. |
| 00b77d10 | Bit instrukcji zawodnika lub drużyny (najpewniej ciasne krycie) [INTERPRETACJA]. |
| 00ba83f0 | Margines spalonego względem przedostatniego obrońcy z losowym błędem percepcji. |
| 00b1fd50 | Rola: zawodnik boczny w linii pomocy lub ataku (bity roli i strony). |
| 00b4a720 | Rola: boczny obrońca (bity obrońcy i strony). |
| 00b4a9c0 | Bit instrukcji zawodnika (dotyczy wbiegów) [INTERPRETACJA: która instrukcja]. |
| 00b75a80 | Siatka zajętości: suma zawodników w komórkach boiska wzdłuż promienia przed zawodnikiem. |
| 00b86ab0 | Liczba partnerów, którzy już wbiegają za wyznaczoną linię (limit jednoczesnych wbiegów). |
| 00b4f7f0 | Czy zawodnik jest po drugiej stronie boiska niż jego punkt odniesienia (porównanie współrzędnej). |
| 00b1fda0 | Losowanie z jednej cechy (gra bez piłki lub przewidywanie) [INTERPRETACJA: nazwa]. |
| 00b4cc30 | Czy dany rywal to przypisany cel krycia indywidualnego. |
| 00b764a0 | Czy punkt leży poza własnym polem karnym (po stronie drużyny). |
| 00bc5fc0 | Wybór celu krycia: kolejność źródeł (stały fragment, przypisanie, para indywidualna, strefa). |
| 00bb2880 | Wybór strefowy rywala do krycia z oceną, histerezą, licznikiem kryjących i losowaniami. |
| 00b4f8f0 | Wykonanie planu kopnięcia: statystyki, spalony w chwili zagrania, wystrzał piłki. |
| 00b598a0 | Obrona bramkarza: zasięg kontra wymagany ruch, jakość obrony, rodzaj obrony. |
| 00b70bd0 | `MATCH_BALL::plot_bounce`: tor piłki krok po kroku, wiatr, bramka, słupek, poprzeczka, aut. |
| 00b726f0 | Wystrzał piłki: odcinki lotu między odbiciami, podkręcenie, utrata energii na murawie. |
| 00b6dfd0 | Przygotowanie wykonawcy stałego fragmentu: opóźnienie, rozbieg, rozpoczęcie gry, karny. |
| 00bb4aa0 | Rozstawienie przy stałych fragmentach: ilu zostaje z tyłu, bramkarz na rożnym, role z bitów taktyki (obcięte). |
| 00b42ed0 | Plan biegu: przyspieszenie, skręt, patrzenie, kara za bieg bokiem, zmęczenie z wiatrem, bufor ścieżki. |

Razem 39 funkcji (w tym trzy bardzo duże czytane z listy instrukcji lub fragmentami).

Proponowane nazwy robocze (nie nadane w Ghidrze): 00ba83f0 "offside_margin_perceived", 00b75a80 "lane_occupancy",
00b86ab0 "count_runners_beyond", 00bb2880 "pick_zonal_mark", 00bc5fc0 "resolve_mark_target", 00b598a0 "resolve_save",
00b70bd0 "plot_bounce" (nazwa z napisu), 00b726f0 "launch_ball", 00b6dfd0 "prepare_set_piece_taker",
00bb4aa0 "set_piece_positions", 00b779b0 "game_state_mode".
