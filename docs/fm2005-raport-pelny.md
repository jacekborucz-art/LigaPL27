# FM2005: pełny raport o silniku meczu (zbiorczo ze wszystkich sesji)

Data: 16 grudnia 2026. Dokument zbiorczy dla LigaPL27.

Źródła (wszystkie przeczytane w całości przed napisaniem raportu):
- w repozytorium (gałąź `silnik-2d`): `docs/fm2005-analiza.md` (sesje 1 i 2), `docs/fm2005-pozycjonowanie.md` (sesja 3),
  `docs/fm2005-przeplyw.md` (sesja 4), `docs/fm2005-silnik-dokumentacja.md` (sesja 5);
- notatki robocze spoza repozytorium (te same zasady, nie były dotąd w repozytorium): `fm2005-uzupelnienie.md`
  (sesja 6, celowanie strzału, krycie, drybling, mapa cech), `fm2005-taktyki.md` (taktyka i ustawienia),
  `fm2005-bramkarz-rozny.md` (bramkarz przy rzucie rożnym), `fm2005-cieszynki.md` (radość po golu),
  `fm2005-wolny-ustawienie.md` (ustawienie przy rzucie wolnym).

Zasady raportu: opis własnymi słowami; bez kodu, bez pseudokodu, bez położeń pól w obiektach i bez stałych liczbowych
z FM2005. Adresy z Ghidry (plik `test manager.exe`) są tylko wskazówką, gdzie wrócić. Do tego raportu nie robiłem nowej
analizy wstecznej; jedyny nowy odczyt z Ghidry to rozmiary funkcji do tabeli w rozdziale P.
Oznaczenia: **[SPRAWDZONE]** to coś widziane w kodzie pod podanym adresem w którejś sesji; **[INTERPRETACJA]** to wniosek,
nazwa albo sens, który kod mówi tylko pośrednio. Słowo "cecha" oznacza atrybut zawodnika; nazwy cech prawie zawsze są
wnioskiem z użycia, bo plik gry nie ma nazw pól (rozdział C1).

---

## A. Streszczenie (10 zdań)

1. Mecz w FM2005 to licznik kroków czasu (kilka na sekundę gry), a w każdym kroku silnik robi trzy rzeczy po kolei:
   wszyscy zawodnicy decydują, potem silnik rozstrzyga spory o piłkę, potem wszyscy wykonują swoje akcje. [SPRAWDZONE: 00b37800]
2. Decyzja to wpis do rekordu zawodnika (cel, prędkość, sposób patrzenia, kod akcji, punktacja sporu); kody akcji mają
   nazwy `ME_*` zapisane w pliku gry, co pozwala czytać zachowania jak słownik. [SPRAWDZONE: 00be5640, 00b798d0]
3. Zawodnik z piłką przechodzi długą kaskadę warunków (00bc8000), a nie porównanie wszystkich opcji jedną miarą;
   "najlepszy kandydat" jest wybierany tylko wewnątrz jednej rodziny (adresat podania, kierunek wybicia, wolne miejsce). [SPRAWDZONE]
4. Podanie wybiera jeden ogromny planista (00ba8810): przegląda partnerów, dla każdego kilka rodzajów zagrania, sprawdza
   każdy wariant próbnym lotem piłki i zostawia wariant z najwyższą oceną. [SPRAWDZONE]
5. Gol nie jest liczbą z tabeli: wynika z toru piłki liczonego z góry (odbicia, wiatr, podkręcenie, słupek) i z tego, czy
   bramkarz fizycznie sięgnie piłki (zasięg z cech kontra wymagany ruch). [SPRAWDZONE: 00b70bd0, 00b598a0]
6. Strzał ma rodzaj wybierany kaskadą (karny, wolny, główka w padzie, przewrotka, "na pewno", lob, podkręcony, siła albo
   plasowanie) i celowanie, które szuka strony z większą luką względem bramkarza. [SPRAWDZONE: 00bd1ccc do 00bd50c9]
7. Gra bez piłki to druga kaskada (00bd6660) z kilkudziesięcioma nazwanymi zachowaniami: przechwyt, doskok, krycie,
   trzymanie dystansu, zakładka, wbieg w kanał, wbieg w wolne pole, asekuracja bramkarza, pozycja taktyczna. [SPRAWDZONE]
8. Kształt drużyny pochodzi z siatki punktów kotwicznych generowanej z kodów pozycji i dwóch suwaków (szerokość, długość
   zespołu), odczytywanej według przewidywanego położenia piłki i przesuwanej mentalnością. [SPRAWDZONE: 00b0e8d0, 00b5ac00]
9. Całe losowanie meczu idzie z jednego generatora (Mersenne Twister) z ziarnem meczu, a licznik losowań służy jako suma
   kontrolna; przy niezgodności gra liczy mecz od nowa. [SPRAWDZONE: 0082e6a0, 005cab80, 005a01a0]
10. Największe słabości to ogromne, nieczytelne funkcje, setki miejsc losowania w jednej decyzji, iloczyny losowań, twarde
    progi, gałęzie zależne od wersji silnika i jeden wspólny strumień losowy; dla LigaPL27 to lista rzeczy do zrobienia lepiej. [SPRAWDZONE]

---

## B. Jak silnik działa w całości

### B1. Krok czasu i pętla meczu
- Mecz to licznik kroków w obiekcie meczu. Funkcja kroku (00b37800) przetwarza jeden krok i zwiększa licznik; nadrzędna
  pętla (005cae70) woła ją aż do zadanego czasu. [SPRAWDZONE]
- Rozdzielczość: kilka kroków na sekundę gry; niektóre czynności (np. dźwięk tłumu) dzieją się co stałą liczbę kroków.
  [SPRAWDZONE: 00b37800]
- Pętla ma twardy górny limit kroków z zapasem na dogrywkę; po nim mecz jest zamykany. [SPRAWDZONE]
- **Trzy fazy w jednym kroku żywej gry** [SPRAWDZONE: 00b3bb49 do 00b3bbf3]:
  1. pętla po wszystkich zawodnikach woła rozdzielnik decyzji 00be5640;
  2. jedno wywołanie rozstrzygania sporów 00b21200 (to jego jedyne miejsce wywołania);
  3. druga pętla po wszystkich woła wykonanie akcji 00b60e70.
- Wznowienia mają osobną pętlę, w której rozdzielnik jest wołany dla zawodników innych niż wykonawca (00b3bdd1); seria
  rzutów karnych ma własną ścieżkę (00b37e79). [SPRAWDZONE]
- Po każdym kroku pętla pyta piłkę, czy wyszła z gry (00b701c0); kod wyjścia mówi, czy to aut, róg, wybicie czy gol.
  [SPRAWDZONE]
- Przygotowanie meczu (00b2c4e0): zerowanie stanu, ustawienie generatora z dwóch zapisanych ziaren, budowa zgrubnej
  siatki stref boiska, losowanie drużyny rozpoczynającej i losowanie kątów (najpewniej kierunek wiatru). [SPRAWDZONE;
  "wiatr" INTERPRETACJA]

### B2. Fazy meczu i przerwy
- Pole flag w obiekcie meczu koduje część meczu (czas podstawowy albo dogrywka, pierwsza albo druga połowa). Na końcu
  każdej części wołana jest inna funkcja zamknięcia (00b32b30, 00b32f60, 00b33c00, 00b341d0). [SPRAWDZONE: rozgałęzienie
  w 00b37800]; przypisanie funkcji do połowy [INTERPRETACJA]. Treści tych funkcji nie czytano.
- Gwizdek na koniec połowy czeka, aż skończy się radość po golu (porównanie czasu z końcem cieszynki w miejscach 00b382b0
  i 00b38020, wewnątrz 00b37800). [SPRAWDZONE: porównanie; że to gwizdek końca połowy INTERPRETACJA]
- Rozpoczęcie: ustawienie z siatki dla piłki na środku, ściśnięte do linii środkowej, poza kołem, z małym rozrzutem
  (00b9de60); po golu ci sami zawodnicy idą na te punkty marszem zamiast teleportu (00b9e8e0). [SPRAWDZONE]
- Przerwy w grze w sensie "martwa piłka" (stały fragment w przygotowaniu) rozpoznaje 00b273d0; wtedy rozdzielnik kieruje
  wszystkich do rozstawienia 00bb4aa0 (rozdział H). [SPRAWDZONE]
- Przerwy między połowami (co dzieje się z kondycją, zmiany taktyki w przerwie): **nie ustalono** (rozdział O).

### B3. Doliczony czas
- Każde wyjście piłki z gry dodaje losową porcję do licznika doliczonego czasu (także gol, bo dzieje się to przed
  rozpoznaniem gola). [SPRAWDZONE: 00b3888b do 00b388c3]
- Inne przerwy (zmiany, urazy) też dopisują czas. Przy końcu połowy dochodzi losowa część, w drugiej połowie czasu
  podstawowego dodatkowe losowanie (warunek w 00b20210); wynik jest zaokrąglany do pełnych minut, przycinany od góry,
  w nowszej wersji silnika górna część jest jeszcze losowana; doliczony czas jest ogłaszany zdarzeniem. [SPRAWDZONE: 00b37800]
- Przy golu ustawiany jest dodatkowo krótki minimalny odstęp do wznowienia. [SPRAWDZONE: 00b389e6 do 00b389f5]

### B4. Losowość i determinizm (skrót; pełny opis w rozdziale L)
- Jeden generator meczu, ziarno meczu, licznik losowań jako suma kontrolna. [SPRAWDZONE]
- Symulacja zawsze liczy każdy krok; tryb skrótów wybiera tylko, co pokazać (tablica "ciekawości" na każdy krok, uzupełniana
  przez zdarzenia, np. zmianę posiadania w 00b5ef60). [SPRAWDZONE: 00b2c4e0, 00b5ef60, 00b37800]; próg wyboru skrótu
  [INTERPRETACJA]
- Brak sterowania wynikiem w przejrzanych funkcjach: brak sufitu goli, brak wyniku liczonego z góry. [INTERPRETACJA:
  przejrzano tylko część kodu]

### B5. Wersje silnika w jednym pliku
- W prawie każdej przeczytanej funkcji zachowanie zależy od numeru wersji zapisanego w obiekcie meczu (stare i nowe
  wzory obok siebie). [SPRAWDZONE: np. 00b42ed0, 00b4d3e0, 00b52130, 00b7b1e0, 00b50050, 00bc0670]; cel (odtwarzanie
  starych zapisów) [INTERPRETACJA]. W opisach poniżej pomijam różnice między wersjami, chyba że są ważne.

---

## C. Zawodnik

### C1. Stan zawodnika: cechy meczowe, kondycja, nastrój, morale
- **Cechy meczowe** (00b50050 przez 00b4e760): przy starcie meczu i okresowo każda cecha dostaje wartość "meczową":
  bazowa plus poprawki z kondycji, zmęczenia chwilowego, nastroju i presji, potem jedna z kilku nieliniowych przemian
  wybranych flagą. Wszystkie późniejsze losowania "z cechy" biorą te wartości, więc zmęczenie i nastrój działają jako
  górna granica losowań. [SPRAWDZONE; wniosek o górnej granicy INTERPRETACJA zgodna z budową]
- **Kapitan**: pięć cech charakteru zawodnika jest mieszanych z cechami lidera drużyny z wagą z jego przywództwa.
  [SPRAWDZONE: mieszanie w 00b50050; nazwy cech INTERPRETACJA]
- **Pogoda**: deszcz lub śnieg obniżają szybkość, przyspieszenie i zwinność (chyba że zawodnik ma wysoką siłę);
  upał obniża naturalną sprawność. [SPRAWDZONE: struktura; nazwy INTERPRETACJA, słaba]
- **Cechy psychiczne "dnia"** (00b52130): co jakiś czas losowane na nowo z bazowych, z częstością zależną od innej cechy
  (najpewniej konsekwencji) i nastroju; w nowszej wersji także od wyniku i rangi meczu. [SPRAWDZONE: mechanizm;
  które cechy INTERPRETACJA]
- **Nastrój i motywacja** (00b7b1e0): modyfikator w obie strony z ukrytych cech (odporność na presję, ważne mecze,
  profesjonalizm), różnicy reputacji drużyn, bieżącej różnicy bramek, derbów i rangi, sytuacji zawodnika (np. powrót do
  byłego klubu); przycinany. [SPRAWDZONE: mechanizm; znaczenie pól INTERPRETACJA]
- **Morale w meczu** (00b88bf0): duże zdarzenia wpisują punkty do oceny i losowo podnoszą lub obniżają morale.
  [SPRAWDZONE]
- **Kondycja** (00b44d20): spadek o koszt wysiłku przeskalowany ustawieniem meczu, łagodzony wytrzymałością; zawodnik ma
  bufor wysiłku z ostatnich kroków (zmęczenie chwilowe, np. po serii sprintów) i sumę całkowitą. [SPRAWDZONE;
  nazwa cechy INTERPRETACJA]
- **Skłonność do błędu przy kontroli**: osobna wartość rosnąca ze zmęczeniem; im wyższa, tym częściej zawodnik traci piłkę
  przy dużej prędkości (rozdział F5). [INTERPRETACJA, z użycia w 00b62d88]
- **Mapa cech na nazwy** (wnioski z użycia, sesja 6) [INTERPRETACJA, mocna tam, gdzie zaznaczono w źródle]: podania,
  dośrodkowania, gra głową, rzuty rożne, wyrzuty z autu, wykop i wyrzut bramkarza, wykończenie, strzały z dystansu, rzuty
  wolne, rzuty karne, lewa i prawa noga oraz "słabsza noga" (mniejsza z dwóch) są przypisane mocno; drybling, technika,
  technika podkręcenia, kontrola piłki, gra bez piłki, wytrzymałość są średnio pewne; flair, siła, szybkość, przyspieszenie,
  zwinność, naturalna sprawność i cechy bramkarza są słabo pewne. Uwaga: losowanie 00b7ab60 wcześniej nazwane "decyzje"
  okazało się raczej techniką (sesja 6 poprawia sesję 4).

### C2. Ruch: przyspieszanie, skręt, chód, trucht, bieg
- **Plan na wiele kroków** (00b42ed0): przy decyzji silnik liczy całą ścieżkę z góry i zapisuje ją do bufora (pozycja,
  kierunek ciała, prędkość, koszt wysiłku na każdy krok); wykonanie potem tylko odtwarza bufor. Funkcja zwraca krok dotarcia.
  [SPRAWDZONE]
- **Tryb "na sucho"**: ta sama funkcja bez zapisu do bufora zwraca tylko krok dotarcia; tak działa "czas dotarcia"
  (00b47380), używany do przechwytów i "czy zdążę". [SPRAWDZONE]
- **Dopisanie planu na końcu obecnego** (00b44cf0). [SPRAWDZONE]
- **Przyspieszenie**: przyrost prędkości na krok z jednej cechy (najpewniej przyspieszenie), mniejszy, dopóki ciało się nie
  obróci; jest dolna granica prędkości. [SPRAWDZONE; nazwa INTERPRETACJA]
- **Skręt**: kierunek zmienia się co krok najwyżej o "szybkość obrotu" liczoną przy starcie meczu z cech (najpewniej
  zwinność i równowaga); prędkość na starcie planu jest obcinana tym mocniej, im większy kąt skrętu. Z piłką szybkość
  obrotu jest skalowana cechą prowadzenia, a słabsza noga zawęża dozwolony obrót. [SPRAWDZONE; nazwy INTERPRETACJA]
- **Bieg bokiem i tyłem**: rekord decyzji niesie tryb patrzenia (na piłkę, na bramkę rywala, na własną bramkę, na rywala,
  na kierunek pośredni, bez zmiany). Gdy patrzenie różni się od kierunku biegu, prędkość maksymalna spada z kątem (lepsza
  zwinność łagodzi). Osobny tryb dodaje krok odstawny w bok, czyli cofanie się obrońcy z twarzą do rywala. [SPRAWDZONE]
- **Łuk i obrót w miejscu**: przy dłuższym biegu pierwszy kierunek jest średnią kierunku do celu i do następnego punktu,
  więc tor się lekko wygina; na końcu zawodnik obraca się w miejscu do żądanego ustawienia. [SPRAWDZONE]
- **Prędkości robocze**: chód (00b42370), trucht (00b42320), pośrednia (00b46880), sprint (00b422a0); wszystkie zależą
  od szybkości i spadają, gdy suma wysiłku z ostatnich kroków przekroczy próg. Często prędkość jest losowana między dwoma
  poziomami (00b42920). Decyzje wybierają prędkość według odległości do celu: daleko sprint, blisko chód. [SPRAWDZONE]
- **Zmęczenie z wiatrem**: koszt kroku rośnie z prędkością i z wiatrem w twarz. [SPRAWDZONE: składnik wiatru w 00b42ed0]
- **Piłka przy nodze i "od stopy"**: odległości są liczone od stopy (przesunięcie zależne od ustawienia ciała, 00b423b0).
  [SPRAWDZONE]
- **Liczby całkowite i tabele kątów**: pozycje ze stałym przecinkiem, sinus i cosinus z tabel w plikach `tables/*.mdt`.
  [SPRAWDZONE]

### C3. Ustawienie względem taktyki
- **Punkt kotwicy** (00b5ac00): każdy zawodnik ma dwie małe siatki punktów (faza z piłką i bez piłki); punkt jest
  interpolowany dwuliniowo według położenia piłki. Przed odczytem punkt piłki jest przesuwany wzdłuż boiska mentalnością,
  ale tylko w ograniczonym paśmie. Boczni z odpowiednią instrukcją dostają przesunięcie do linii bocznej. [SPRAWDZONE]
- **Piłka przewidywana** (00b6ec10): przy podaniu lub wybiciu punkt odniesienia to miejsce, gdzie piłkę przejmie zgłoszony
  odbiorca albo przechwytujący; inaczej piłka kilka kroków naprzód. Ta sama funkcja ustala flagę "nasza piłka" także, gdy
  piłka dopiero leci do naszego zawodnika. Wynik jest pamiętany do końca kroku. Gdy piłkę trzyma bramkarz, zamiast niej
  działa punkt umowny. [SPRAWDZONE]
- **Korekty pozycji taktycznej** (00b5b5e0), w kolejności [SPRAWDZONE]:
  1. punkt z siatki dla piłki i fazy;
  2. w poprzek: lekkie ściągnięcie do środka (mocniejsze w pewnych fazach);
  3. wzdłuż: średnia ważona głębokości z siatki, własnej linii bramkowej, linii środkowej i (dla obrońców) wspólnej linii
     obrony; wagi zależą od roli i fazy; obrońcy bez piłki praktycznie przejmują wspólną linię;
  4. pasmo wokół piłki: zawodnik nie odchodzi od piłki dalej niż ustalony odstęp;
  5. obrońcy: przycięcie względem najdalej wysuniętego rywala i wspólnej linii, ograniczona zmiana głębokości na raz;
  6. krycie w pozycji: gdy zawodnik ma bliskiego przydzielonego rywala, punkt jest średnią z pozycją rywala, a głębokość
     "po stronie bramki";
  7. mentalność dla obrońców (poza trybem obrony);
  8. faza z piłką: napastnicy nie wychodzą za linię obrony rywala, boczni mogą pójść wyżej przy odpowiednich flagach;
  9. mały losowy błąd pozycji malejący z cechą zawodnika (00b768b0); bramkarz go nie dostaje.
- **Bramkarz** ma w 00b5b5e0 osobną gałąź: stały punkt z siatki plus przesunięcie w stronę piłki o mały ułamek **jego**
  odległości od piłki (rozdział K). [SPRAWDZONE]

---

## D. Decyzja z piłką

### D1. Kiedy zawodnik myśli
- Rozdzielnik (00be5640) jest wołany co krok dla każdego zawodnika. [SPRAWDZONE]
- **Z piłką**: dopóki nie minął jego czas decyzji, zawodnik dostaje akcję "czekam na decyzję z piłką", a jego jakość
  posiadania spada za każdy krok czekania; potem idzie do decyzji 00bc8000. Czas decyzji ustawia m.in. obsługa przyjęcia
  i bramkarz z piłką. [SPRAWDZONE: 00be5640, zapisy czasu w 00bc90af, 00bcfc32, 00bd099b]
- Funkcja czasu decyzji (00b8a230) dodaje do bieżącego kroku liczbę kroków i zeruje flagę "decyzja miękka"; zawodnika,
  do którego zaraz dojdzie piłka, chroni przed skróceniem. [SPRAWDZONE]
- Po podaniu czas następnej decyzji jest krótszy, gdy iloczyn jednej cechy i losowania z drugiej jest mały. [SPRAWDZONE]
- Atrybut reakcji nie wpływa jawnie na czas decyzji w przeczytanych miejscach. [INTERPRETACJA]

### D2. Co zawodnik widzi (percepcja)
- Nie ma osobnej funkcji percepcji. Decyzje pytają o gotowe wielkości: presję (00b4d3e0, z pamięcią na krok) i dwie flagi
  pochodne ("zamknięty przez rywala", "brak miejsca z przodu"), przewidywaną piłkę (00b6ec10), pozycję piłki w przyszłym
  kroku (00b6fc80), czas dotarcia (00b47380), linie drużyny i kolejkę do piłki (00b9d7f0), sam na sam (00b590e0, 00b52ed0),
  "jestem w opałach" (00b52560), bity instrukcji i preferowanych zagrań (00b4a9e0, 00b4a9f0, 00ba8000, 00b73c40, 00b7af20).
  [SPRAWDZONE; sens flag presji i "preferowane zagrania" INTERPRETACJA]
- **Presja** (00b4d3e0): suma wkładów rywali w zasięgu (bliżej więcej), dodatkowo za rywali przed zawodnikiem i za
  doskakujących, potem losowe zmniejszenie z cech psychicznych (opanowanie pomaga "nie czuć" presji). [SPRAWDZONE]
- Zawodnik zna dokładne położenia wszystkich i dokładny przyszły tor piłki; błąd oceny pojawia się tylko w kilku miejscach
  jako losowanie z cechy. Pola widzenia zależnego od ustawienia ciała nie znaleziono. [INTERPRETACJA]

### D3. Kaskada decyzji z piłką (00bc8000)
Funkcja nie dekompiluje się (przekroczenie czasu); czytano pełną listę instrukcji maszynowych oknami. Kolejność bloków
według adresów; każdy blok kończy decyzję, gdy jego warunek przejdzie. [SPRAWDZONE: zapisy kodu akcji i skoki do wspólnego
punktu zatwierdzenia 00bcfb70]
1. **Paczka losowań na start**: kilka losowań z różnych cech naraz (szybkość, główka, prowadzenie, cecha techniczna,
   cecha zależna od strony boiska i inne), trzymanych do końca decyzji; te same rzuty wpływają na wiele opcji.
   [SPRAWDZONE: 00bc80db do 00bc8181; nazwy INTERPRETACJA]
2. **"W opałach"** (00b52560): tak, gdy presja przekracza próg zależny od kilku cech (najpewniej opanowanie), od
   preferowanych zagrań, odległości do bramek i pozycji względem własnej linii obrony. [SPRAWDZONE]; że wynik kieruje do
   szybkiego pozbycia się piłki [INTERPRETACJA]
3. **Stały fragment**: plan kopnięcia przez planistę albo "czekam na wybór akcji przy stałym fragmencie". [SPRAWDZONE: 00bc8346]
4. **Sam na sam** (00b590e0): przewaga nad ostatnim obrońcą (szybkość, odległość, presja), dwie flagi, licznik drużyny.
   [SPRAWDZONE]
5. **Wybicie na aut z powodu urazu** (00bc8dbd). [SPRAWDZONE]
6. **Bramkarz z piłką w rękach** (00bc8dcd do 00bc9098): planista w trybie wyrzutu lub wykopu; w trybie gry na czas ocena
   planu musi przekroczyć próg zależny od instrukcji; inaczej "wykorzystaj czas z piłką". Flaga trybu gry (na czas albo pogoń
   za wynikiem) z minuty i różnicy bramek: 00b779b0. [SPRAWDZONE; znaczenie flagi INTERPRETACJA]
7. **W opałach przy własnej bramce** (00bc9129 do 00bc91ea): planista w trybie "szybkie zagranie"; brak planu i instrukcja
   "wybijaj" dają wybicie 00bbefd0; inaczej zwykłe podanie albo wybicie. [SPRAWDZONE]
8. **Prowadzenie dalej**, gdy droga z poprzedniego kroku nadal wolna (00b531d0). [SPRAWDZONE: 00bc93bc]
9. **Szukanie wolnego miejsca do prowadzenia** (00bc9633 do 00bca012, kilka wywołań 00b56880) i **cztery warianty kierunku
   prowadzenia** (00bcaa78 do 00bcb27d). Każdy wariant: wygoda dla lepszej nogi (00b77830), chęć prowadzenia (00b53960:
   iloczyn trzech losowań z cech, mnożony instrukcją "prowadź częściej", plus presja, mniejsza za ostatnim obrońcą swojej
   drużyny), wolna droga (00b531d0: żaden rywal nie odetnie drogi przy swojej odległości, kącie i szybkości). [SPRAWDZONE]
10. **Chęć strzału** (00bcb90c do 00bcc22b): suma umiejętności strzału dla odległości minus losowanie z jednej cechy minus
    nacisk plus charakter i morale plus premia, gdy drużyna goni wynik albo gra z kontry; porównana z progiem zależnym od
    odległości. Preferowane zagranie "strzały z dystansu" i instrukcja strzelania zmieniają warunek. [SPRAWDZONE: struktura;
    nazwy INTERPRETACJA]
11. **Obrót z piłką** (kilka miejsc od 00bcd754): punktacja sporu jako suma kilku losowań. [SPRAWDZONE: kody; warunki
    niepełne]
12. **Główny planista podania** (00bcd7a3, 00bce184): plan i jego ocena są zapamiętane, potem porównywane z progami
    "dobre podanie" i z flagami chęci strzału i prowadzenia. [SPRAWDZONE: odczyt oceny i porównanie z progiem]
13. **Symulowanie faulu** (00bcef66 i dalej). [SPRAWDZONE: kod]
14. **Przytrzymanie piłki**, **bramkarz upuszcza piłkę do rozegrania**, **minięcie bramkarza** (00bcf81d), **wypuszczenie
    piłki i bieg za nią** (00bcf97f, z trzema sprawdzeniami wolnej drogi). [SPRAWDZONE: kody; warunki niepełne]
15. **Zatwierdzenie kopnięcia** (00bcfb70 do 00bd06a6): rozdział F1. [SPRAWDZONE]
16. **Strzał** (00bd0b15, 00bd1b50 do 00bd65f7): rodzaj (D5), celowanie (F3). [SPRAWDZONE]
- Losowania: około dwustu sześćdziesięciu miejsc losowania bezpośrednio w funkcji plus kilkadziesiąt wywołań funkcji, które
  losują w środku; w jednej decyzji wykonuje się tylko część. [SPRAWDZONE: policzone ręcznie, możliwy błąd o kilka]
- Komunikat diagnostyczny "No decision found" istnieje dla przypadku, gdy żadna gałąź nie wybrała akcji. [SPRAWDZONE: napis
  00ef2bc0]

### D4. Wybór adresata i rodzaju podania (planista 00ba8810)
- Wejście: tryb (zwykły, szybki, bramkarz, stały fragment). Wyjście: plan (rodzaj, punkt celu, wysokość celu, odległość,
  uniesienie, siła, podkręcenie, flaga, ocena, adresat). [SPRAWDZONE]
- **Gałęzie wstępne**: wyrzut z autu (normalny, wzdłuż linii, na bliższy słupek), rzut wolny lub rożny, wrzutka w pole,
  podanie w pole, wybicie od bramki, rzut wolny w stronę pola, główka w pole, podanie i główka w kanał, wybicie w kanał,
  długa piłka pod pole karne. [SPRAWDZONE]
- **Pętla po partnerach**: pomija nieaktywnych, siebie, zbyt bliskich i zbyt dalekich, partnerów na spalonym, a przy
  zagraniach bramkarza zbyt odległych. [SPRAWDZONE]
- **Dla każdego partnera** [SPRAWDZONE: struktura; wagi pominięte]:
  - limit siły podania z odległości, cechy podającego i tego, czy podanie idzie "na dobrą nogę";
  - czy piłka dotrze, zanim dojdzie do niej rywal (00b46820); jeśli nie, partner odpada;
  - ryzyko z próbnego lotu (00b2aa40); wartość to jakość pozycji adresata do kwadratu minus ryzyko do kwadratu; słabsza
    noga zmniejsza wartość;
  - premie: adresat wbiega w wolne pole, w kanał albo robi zakładkę (premia dzielona przez nacisk na adresata, większa bliżej
    bramki rywala); adresat jest wyznaczonym rozgrywającym lub "celem" drużyny; instrukcje stylu podań;
  - kary: podanie do tyłu (rośnie z długością i przy bezpośrednim stylu), oddanie piłki temu, kto ją podał (chyba że to
    "jeden-dwa"), podanie do partnera w opałach;
  - podanie w wolne pole przed partnerem: szukanie wolnego miejsca wokół partnera; punkt przyjęty, gdy dość daleko od
    podającego;
  - kilka losowań na partnera (z cech podającego, z cechy decyzji, z cechy adresata).
- **Wybór**: zostaje plan z najwyższą oceną; przy remisie wygrywa wcześniejszy partner w tablicy. [SPRAWDZONE]
- **Rodzaj końcowy**: zwykłe podanie, dośrodkowanie do zawodnika (adresat w polu karnym, podający na skrzydle), wyrzut
  bramkarza; siła i uniesienie losowane między dwiema granicami, podkręcenie losowane ze znakiem według nogi i osłabione
  przy słabszej nodze. [SPRAWDZONE]
- **Wybicie** (00bbefd0): przegląd kierunków w łuku przed zawodnikiem, dla każdego punkt lądowania i ocena (dalej od własnej
  bramki, w stronę linii bocznej), próbny lot, najlepszy dopuszczalny; gdy nic nie przechodzi, łuk się poszerza i wymagania
  łagodnieją; kopnięcie słabszą nogą obniża jakość posiadania kwadratowo. [SPRAWDZONE]

### D5. Rodzaj strzału
Kaskada 00bd1ccc do 00bd2bc4, pierwszy spełniony warunek wygrywa [SPRAWDZONE]:
1. rzut karny (losowanie z cechy kontra małe losowanie; przy wygranej losowo siłowy, plasowany albo "w drugą stronę",
   przy przegranej karny domyślny);
2. rzut wolny bezpośredni;
3. zawodnik już rzuca się do główki: główka w padzie;
4. zawodnik ustawiony do przewrotki: przewrotka;
5. główka z bardzo bliska albo przy pustej bramce: główka "na pewno";
6. strzał nogą bardzo blisko lub w sytuacji sam na sam: strzał "na pewno";
7. główka plasowana albo siłowa (porównanie losowań);
8. lob, gdy bramkarz rywala jest wysunięty (z udziałem preferowanego zagrania "lob");
9. strzał podkręcony przy preferowanym zagraniu "podkręca piłkę";
10. siłowy albo plasowany: kilka par losowań z cechy technicznej i z cechy strzału; preferowane zagranie przesuwa wybór.
- Sens piłkarski kolejności: przepisy, potem możliwości ciała, potem pewność, potem styl. [INTERPRETACJA]
- **Umiejętność strzału** (00b77220): blisko jedna cecha (wykończenie), daleko druga (strzały z dystansu), pomiędzy płynne
  mieszanie; główka, karny i wolny mają własne cechy. **Umiejętność zagrania** (00b77350) dobiera cechę do rodzaju (podanie,
  dośrodkowanie, główka, rożny, wyrzut z autu, wyrzut bramkarza; wybicia mają stałą niską wartość). Oba losowania mają dwa
  tryby: z całego zakresu albo tylko z górnej połowy, o trybie decyduje osobne losowanie porównane z cechą. [SPRAWDZONE]

---

## E. Decyzja bez piłki

### E1. Rozdzielnik i kolejność (00be5640, 00bd6660)
- Rozdzielnik [SPRAWDZONE: 00be5640]: na wejściu wyrejestrowuje zawodnika z licznika "ilu naszych zajmuje się tym rywalem"
  (00b75800, 00b75770) i liczy flagę "zaangażowany w akcję" (00b4ce30: posiadanie, piłka do partnera, zgłoszony
  przechwytujący, odległość, jedno losowanie z cechy). Gałęzie: zawodnik przy piłce; porzucenie krycia (dwa losowania,
  odległości, czy rywal w polu karnym); martwa piłka (rozstawienie 00bb4aa0); piłka leci do mnie albo jestem pierwszy przy
  wolnej piłce (00bc6260); bramkarz (00bc0670); reszta (00bd6660). Na wyjściu ponowna rejestracja w liczniku.
- **Kaskada bez piłki** (00bd6660), kolejność zapisów kodów akcji [SPRAWDZONE: adresy zapisów]:
  1. puść na aut, zostaw bramkarzowi, wyjście linią po wybiciu;
  2. bieg po podanie zwrotne (kontynuacja), dobitka i jej kontynuacja;
  3. krycie przy wybiciu od bramki, pozycja taktyczna (część sytuacji), do piłki;
  4. przechwyt niskiej i wysokiej piłki, wyjście ze spalonego, przyjęcie wyrzutu z autu;
  5. odbicie lub przyjęcie piłki w biegu, kontynuacje przechwytu i biegu do piłki;
  6. odmowy "nie chce mi się" i "za zmęczony";
  7. doskok do zawodnika z piłką;
  8. zakładka (kontynuacja i nowa), wbieg w kanał, wbieg w wolne pole;
  9. krycie zawodnika z piłką, trzymanie dystansu do odbierającego, krycie zawodnika, trzymanie dystansu do zawodnika;
  10. asekuracja bramkarza, pozycja taktyczna (kilka miejsc), brak akcji, wyjście ze spalonego.
- Każda gałąź wypełnia rekord decyzji (cel, prędkość według odległości, patrzenie, kod, punktacja sporu). [SPRAWDZONE]
- **Kontynuacje**: decyzja liczona co krok, ale gałęzie `CONTINUE_*` sprawdzają poprzednią akcję i jej czas; dopóki czas nie
  minął i warunki są aktualne, zawodnik zostaje przy starym planie (przykład: dobitka 00bd6fa2 do 00bd715d). Kilka gałęzi
  ustawia czas na następny krok, czyli wymusza nową decyzję. [SPRAWDZONE]
- **Rozłożenie decyzji w czasie** między zawodników nie istnieje jako osobny mechanizm; powstaje samo z różnych długości
  planów biegu. [INTERPRETACJA]

### E2. Pressing (doskok)
- **Decyzja indywidualna**: nie ma decyzji drużyny "teraz pressujemy". [SPRAWDZONE w przeczytanych miejscach; brak w całym
  silniku INTERPRETACJA]
- **Kto doskakuje** (00bdb6d3 do 00bddb12): pierwszy w kolejce do piłki, albo ten, kto kryje posiadacza, albo ktoś w zasięgu
  doskoku, gdy przy posiadaczu jest mniej zaangażowanych partnerów, niż pozwala limit. [SPRAWDZONE]
- **Zasięg doskoku**: z instrukcji "doskok" zawodnika, skalowany według roli (ostrzej dla wyznaczonego kryjącego),
  powiększony przy kontrze albo pogoni za wynikiem, plus składnik z sumy kilku cech (najpewniej pracowitość, agresja,
  determinacja). Doskok startuje, gdy posiadacz jest bliżej niż ten zasięg. [SPRAWDZONE: struktura; nazwy INTERPRETACJA]
- **Cel**: przewidywany punkt przyjęcia lub punkt posiadacza za chwilę, przesunięty na stronę własnej bramki, ale tylko gdy
  losowanie z iloczynu trzech cech przegra z wartością osobowości; inaczej prosto na piłkę. Głębokość celu jest ograniczona,
  żeby nie przebiec rywala. Osobna gałąź dla doskoku do bramkarza z piłką. [SPRAWDZONE]
- **Prędkość**: sprint albo bieg z losowania porównanego z "pilnością" (rośnie z poziomem doskoku). Doskok ustawia czas
  decyzji na następny krok, więc naciskający poprawia cel co krok. [SPRAWDZONE: 00bdd895]
- **Odbiór od razu**: bardzo blisko posiadacza decyzja od razu woła rozstrzygnięcie kontaktu (00b53ac0). [SPRAWDZONE: 00bdbec8]
- **Odmowy**: daleki zawodnik z zerowym doskokiem może odmówić ("nie chce mi się"), gdy doskok i pracowitość są poniżej
  progu (łagodniej w trybach ataku i obrony); losowanie z kondycji może dać "za zmęczony". [SPRAWDZONE]
- **Wolna piłka**: do piłki biegnie jeden zawodnik drużyny wskazany przez 00b76900 (najbliższy według planowanych pozycji,
  tylko odległość, 00b9fab0). [SPRAWDZONE]

### E3. Krycie
- **Kolejność źródeł** (00bc5fc0) [SPRAWDZONE]: w trybie "wszystko do ataku" przy naszej piłce zawodnik niebędący bocznym
  obrońcą nie kryje nikogo; w końcówce stałego fragmentu dotychczasowy cel, jeśli blisko; ręczne przypisanie z taktyki;
  para "krycie indywidualne" (gdy cel za daleko, przechodzi do strefy); wybór strefowy.
- **Wybór strefowy** (00bb2880) [SPRAWDZONE]: punkt odniesienia w połowie drogi między zawodnikiem a jego punktem
  taktycznym; promień większy w tercji obronnej i przy stałych fragmentach, mniejszy przy ofensywnej mentalności i u
  zawodników nieobronnych daleko od piłki; krycie ścisłe zmienia promień. Dla każdego rywala (bez bramkarza): odległość,
  premia za rywala w strefie zagrożenia i za adresata podania, kara, gdy rywala kryje już ktoś inny, premia za dotychczasowy
  cel (histereza), korekty według roli, presja wokół rywala; kilka losowań z cechy ustawiania się (błąd wyboru); nowy wybór
  najwcześniej po kilku krokach.
- **Ciasno czy z dystansem** (00be2d0b do 00be2d72) [SPRAWDZONE]: kto w poprzednim kroku trzymał dystans, trzyma dalej;
  inaczej ciasne krycie, gdy rywal stoi w pasie przed własną bramką albo gdy nie działa inny warunek (najpewniej "rywal jest
  adresatem podania" [INTERPRETACJA]); w pozostałych razach dystans.
- **Gdzie stanąć** (00be2e9d do 00be3070) [SPRAWDZONE]: punkt na odcinku między rywalem a punktem odniesienia. "Udział
  rywala" maleje, gdy przy rywalu jest już kilku kryjących, a rywal nie jest w strefie przed bramką; instrukcja ciasnego
  krycia podnosi tylko dolną granicę udziału. Punkt odniesienia: środek między rywalem a drugim celem (przy wielu
  zaangażowanych), punkt na linii od środka bramki do piłki (przy kilku), środek bramki (przy jednym), mały rozrzut (gdy
  nikt inny). Gdy kryjący nie zdąży przeciąć podania do rywala, podchodzi bliżej rywala ("skoro nie przetnę, to doskoczę przy
  przyjęciu", sens INTERPRETACJA).
- **Instrukcje krycia** (00b77c50, 00b77cb0, 00b77d10): w nowszych wersjach "tak", gdy zawodnik ma bit albo ma "jak drużyna",
  a drużyna ma bit; bit krycia indywidualnego bez przypisanego rywala jest zdejmowany przy kopiowaniu taktyki (00b86420).
  [SPRAWDZONE]

### E4. Wbiegi i wsparcie
- **Zakładka**: tylko boczny obrońca (00b4a720) albo boczny pomocnik lub napastnik (00b1fd50), gdy pas wzdłuż skrzydła przed
  nim jest pusty według siatki zajętości (00b75a80); kontynuacja trwa, dopóki warunki są aktualne. [SPRAWDZONE]
- **Wbieg w kanał**: instrukcja zawodnika, strona boiska względem piłki (00b4f7f0), limit jednoczesnych wbiegów za linię
  (00b86ab0), losowanie z gry bez piłki (00b1fda0) i z cechy technicznej (00b1fe00), preferowane zagrania. [SPRAWDZONE]
- **Wbieg w wolne pole**: szukanie wolnego miejsca (00b56880) w kilku wariantach, potem test spalonego z błędem percepcji;
  w środkowej części dochodzą testy "kto pierwszy do punktu" (00b46820). [SPRAWDZONE]
- **Szukanie wolnego miejsca** (00b56880): punkty na okręgu wokół zawodnika (krok kąta i promień częściowo losowe), ocena:
  kara za zagęszczenie pola siatki (szybciej niż liniowo), kara za rywali w pobliżu, premia za kierunek na bramkę i za
  zgodność ze skrzydłem z instrukcji, uwaga na linię spalonego i linię obrony, unikanie kolizji z partnerem; najlepszy punkt
  ponad progiem. [SPRAWDZONE]
- **Podaj i biegnij**: po podaniu, z losowania z gry bez piłki, zawodnik szuka miejsca przed sobą i od razu, w tym samym
  kroku, wykonuje bieg po podanie zwrotne (akcja woła samą siebie). [SPRAWDZONE: 00b60e70]
- **Wyjście linią**: po wybiciu z pola karnego daleko od bramki obrońcy sprintem wychodzą do pozycji liczonej dla miejsca
  lądowania piłki. [SPRAWDZONE: 00bd6660]
- **Odmowa wbiegu**: przy celu wymagającym biegu blisko sprintu jest losowanie z pracowitości i ustawienia meczu, które może
  dać odmowę. [SPRAWDZONE: 00b67124 i dalej; nazwa cechy INTERPRETACJA]

### E5. Asekuracja
- **Asekuracja bramkarza** (00be4613 do 00be46ef): gdy zawodnik nie bierze udziału w akcji, piłka jest w jego strefie obronnej,
  bramkarz wyszedł poza pole bramkowe, przewidywana piłka jest w polu karnym, a zawodnik jest bliżej bramki niż bramkarz
  (albo blisko piłki przy rywalu z piłką): cel to punkt na linii bramkowej przesunięty w bok za piłką. [SPRAWDZONE]
- **Zostaw bramkarzowi** i **puść na aut**: pierwsze gałęzie kaskady. [SPRAWDZONE]
- Jawnej asekuracji partnera, który doskakuje ("jeden naciska, drugi asekuruje"), nie znaleziono; są kody "asekuracja
  przeciwnika i odbiorcy" w słowniku, ale ich gałęzi nie powiązano. [INTERPRETACJA]

### E6. Spalony w decyzji bez piłki
- **Linie drużyny** (00b9d7f0) liczone co krok: głębokość linii obrony (średnia najgłębszych obrońców w strefie obronnej,
  z ograniczeniem wpływu odstającego), przedostatni zawodnik (bramkarz liczony), najdalej wysunięty, liczba w tercji ataku,
  kolejka do piłki. Nie czyta żadnego suwaka. [SPRAWDZONE]
- **Margines spalonego z błędem** (00ba83f0): o ile zawodnik jest za przedostatnim obrońcą względem piłki, plus błąd losowany
  tym mniejszy, im wyższa gra bez piłki lub przewidywanie, plus błąd, gdy obrońca jest daleko od piłki; wynik decyduje:
  biec dalej czy wrócić. Wołany trzy razy w końcówce kaskady (00be47fe, 00be51a3, 00be559f). [SPRAWDZONE; nazwa cechy
  INTERPRETACJA]
- Pułapki ofsajdowej jako decyzji drużyny nie znaleziono; obrońcy trzymają wspólną linię i wychodzą linią po wybiciu.
  [INTERPRETACJA]

---

## F. Wykonanie i wynik: podanie, dośrodkowanie, strzał, odbiór, przyjęcie

### F1. Zatwierdzenie kopnięcia i błąd wykonania (00bcfb70 do 00bd06a6)
- Losowanie umiejętności zagrania dla rodzaju (00b77350), sprawdzenie nogi (00b77830), losowanie techniki (00b7ab60).
  [SPRAWDZONE]
- Błąd: losowy błąd kierunku i długości, ograniczony tym mocniej, im wyższa wylosowana umiejętność; punkt celu liczony
  od nowa z kąta i długości; wysokość celu losowana. Już w planie (00ba8810) jest rozrzut celu zależny od cechy i presji.
  [SPRAWDZONE: struktura]
- Kod akcji = rodzaj z planu; punktacja sporu = jakość posiadania plus dodatek. [SPRAWDZONE]
- Wykonanie (00b4f8f0): kopiuje plan do "bieżącego kopnięcia", zapisuje statystyki i komentarz, zaznacza adresata, sprawdza
  spalonego w chwili zagrania (00b482a0), wystrzeliwuje piłkę (00b726f0). Tu nie ma nowego błędu. [SPRAWDZONE]
- Plan kopnięcia jest trzymany we wspólnym miejscu obiektu meczu, zapisywanym przez wielu zawodników w jednym kroku.
  [SPRAWDZONE]; ryzyko nadpisania [INTERPRETACJA]

### F2. Lot piłki
- **Wystrzał** (00b726f0): lot dzielony na odcinki między odbiciami; czas lotu z odległości i siły; podkręcenie daje
  odchylenie w bok rosnące z długością (nie działa przy krótkich zagraniach); po odbiciu piłka traci energię według murawy;
  jedno losowanie zapamiętane przy piłce. [SPRAWDZONE]
- **Tor krok po kroku** (00b70bd0, nazwa z napisu `MATCH_BALL::plot_bounce`): wypełnia bufor toru, dokłada dryf od wiatru
  (proporcjonalny do siły wiatru i wysokości), wykrywa przecięcie linii bramkowej między słupkami pod poprzeczką (gol),
  trafienie w słupek lub poprzeczkę (losowy kąt odbicia w pętli "losuj, aż pasuje"), wyjście poza boisko. [SPRAWDZONE]
- **Wniosek**: "gol czy nie" jest geometryczny na z góry policzonym torze; losowość weszła wcześniej (błąd kopnięcia), potem
  tylko przy słupku i w obronie bramkarza. [SPRAWDZONE]
- Piłka przy nodze: plik przesunięć `ball_at_feet_offsets.mdt`. [SPRAWDZONE: istnienie; użycie INTERPRETACJA]

### F3. Celowanie strzału (bloki od 00bd2bf6 do 00bd50c9, czytane z bajtów pliku)
- **Rozdzielnik** po rodzaju strzału przez tablicę skoków 00bd6608 (jeden wpis na rodzaj). [SPRAWDZONE]
- **Wspólny schemat** (domyślny, siłowy, plasowany, główka plasowana, "na pewno") [SPRAWDZONE]:
  1. wariant z gotowym planem (flaga z wcześniejszej oceny) kopiuje gotowy punkt;
  2. jak blisko słupka: zawodnik celuje bliżej słupka, gdy wygra kilka losowań (umiejętność strzału, druga cecha, jakość
     posiadania);
  3. kąt od piłki do bramkarza i do dwóch punktów przy słupkach; luka po każdej stronie;
  4. premia dla dalszego słupka, gdy pasuje do lepszej nogi albo słabsza noga jest dość dobra (tylko z większej odległości);
  5. większa luka wygrywa, przy remisie strona dalsza od zawodnika;
  6. korekta nogą: gdy strona nie pasuje do lepszej nogi, słabsza jest słaba, a przewaga luki mała, zawodnik zmienia stronę;
  7. podkręcenie w wąskim zakresie (czasem z cechy technicznej i z pogody), mała losowa wysokość, siła z losowania między
     dwiema prędkościami plus składnik umiejętności, nie mniejsza niż potrzeba na tę odległość.
- **Plasowany**: przy ostrym kącie celuje bliżej środka; gdy bramkarz jest w ruchu, a strzał z dalszej odległości, strona,
  w którą bramkarz już się rusza, traci ("na wykroku"). [SPRAWDZONE: 00bd3734 do 00bd37cd]
- **Lob**: dwie flagi wcześniejszej oceny wymuszają słupek; inaczej strona dalsza od bramkarza, jeśli pasuje do nogi.
  [SPRAWDZONE]
- **Rzut wolny bezpośredni**: losowo bliższy albo dalszy słupek (z przewagą dalszego), podkręcenie i uniesienie z sumy cechy
  rzutów wolnych, techniki i wylosowanej umiejętności, wysokość celu domyślnie "nad murem", potem losowana. [SPRAWDZONE;
  "nad murem" INTERPRETACJA]
- **Karny**: przy przegranym losowaniu cechy punkt losowy w całej szerokości bramki ("na ślepo"); przy wygranej losowo lewa
  albo prawa, bliżej słupka przy dobrym losowaniu; w nowszej gałęzi tym niżej, im lepsze losowanie. [SPRAWDZONE]
- **Główki i przewrotka**: kąt do bramki plus losowe odchylenie; główka siłowa celuje "w dół"; główka plasowana jak schemat.
  [SPRAWDZONE; "w dół" INTERPRETACJA]
- **Wspólne zakończenie** (00bd50c9): dolna granica uniesienia z odległości, przycięcie podkręcenia dla podkręconego i wolnego
  według nóg, potem rozrzut z umiejętności strzału (kąt z tablicy, losowania, przeliczenie punktu) i zapis pozycji bramkarza.
  [SPRAWDZONE; że to rozrzut INTERPRETACJA, mocna]

### F4. Kontakt z piłką, przyjęcie, odbiór (00b53ac0, 00b5ef60, 00bc6260)
- **Trudność kontaktu** (00b53ac0): szybkość piłki (więcej, gdy przed chwilą odbita lub zagrana), wysokość względem zasięgu
  skoku (00b77730), odległość, kąt między lotem piłki a ustawieniem ciała ("zza pleców" trudniej); łagodzona losowaniem
  z pierwszego kontaktu albo prowadzenia. Trudność ponad tolerancję to nieudane przyjęcie. Funkcja zwraca też wynik
  rywalizacji do sporu. [SPRAWDZONE]
- **Rywal obok przy przyjęciu**: porównanie cechy (najpewniej siły) i odległości; przewaga rywala daje "nieudane przyjęcie
  i zatrzymanie" albo faul. [SPRAWDZONE; nazwa INTERPRETACJA]
- **Obrońca: atak czy dystans**: nie wchodzi, gdy nie jest zaangażowany i jest dalej od piłki niż rywal o więcej niż margines
  z cechy odbioru, albo gdy rywal jest szybszy, bliżej piłki i technicznie lepszy. [SPRAWDZONE]
- **Wynik odbioru**: losowanie z odbioru minus trudność minus iloczyn losowań z siły i równowagi rywala dzielony przez jego
  odległość od piłki; piłka w zasięgu bez wyciągania daje blok, inaczej wślizg. [SPRAWDZONE]
- **Odbiorca podania** (00bc6260): punkt przejęcia, porównanie swojego czasu dotarcia z piłką, "biegnij po podanie" albo "puść
  na aut", podejście lekko z boku, by przyjąć przodem do gry, pod presją wyjście do piłki. [SPRAWDZONE]
- **Po przejęciu** (00b5ef60): "zrób sobie miejsce" albo "przyjmij w biegu" z porównania losowań (bazowe minus presja kontra
  morale); statystyki (udane podanie, kluczowe, przechwyt), punkty oceny, "rozpęd" drużyny. [SPRAWDZONE]
- **Punkt przechwytu** (00bb3740): przegląd kroków toru piłki do horyzontu; koszt to odległość plus kara za wysokość rosnąca
  szybciej niż liniowo; punkty ponad zasięgiem pomijane; zawodnik z dobrym przewidywaniem (losowanie z dwóch cech) sprawdza
  "na sucho", czy zdąży, słabszy patrzy tylko na odległość. [SPRAWDZONE]
- **Rejestr "kto pierwszy"**: jeden zgłoszony przechwytujący i jego krok w obiekcie meczu; nowy zastępuje go przy
  wcześniejszym kroku; w biegu cel jest losowo przesuwany (błąd oceny toru). [SPRAWDZONE: 00b60e70]

### F5. Drybling, obrót, przytrzymanie (wykonanie w 00b60e70)
- **Utrata kontroli przy dużej prędkości** (00b62d88): gdy zadana prędkość jest bliska maksymalnej prędkości z piłką
  (sprint plus premia z dryblingu, 00b777d0), losowanie "skłonności do błędu" kontra losowanie o zakresie malejącym przy
  maksimum; przegrana to odskok piłki i spadek jakości posiadania. [SPRAWDZONE]
- **Poślizg albo potknięcie** przy złej murawie i przegranym losowaniu z jakości posiadania. [SPRAWDZONE: struktura;
  "poślizg" INTERPRETACJA]
- **Błąd dotknięcia** (00b64055 i dalej): losowanie z nacisku plus baza, dodatek przy złej nodze, minus losowanie z jakości
  posiadania; stosowany **tylko**, gdy przekracza cechę kontroli; mokra murawa wydłuża wypuszczenie. [SPRAWDZONE; "mokra"
  INTERPRETACJA]
- **Zwód** (00b59530): drybler losuje z dryblingu; każdy pobliski rywal ma odporność (bliskość, kąt względem ciała dryblera,
  iloczyn dwóch cech obrońcy, kryjący ma pełną odporność); im wyraźniej drybler wygra, tym dłużej obrońca nie podejmie nowej
  decyzji ("zamrożenie"). [SPRAWDZONE]
- **Obrót z piłką**: rzadkie losowanie błędu, potem plan biegu w nowym kierunku. **Przytrzymanie**: w wykonaniu tylko komentarz
  i zwykły ruch z piłką; osłona wynika z punktacji sporu. **Minięcie bramkarza**: ten sam test utraty kontroli i schemat
  wypuszczenia. [SPRAWDZONE; wniosek o osłonie INTERPRETACJA]

### F6. Spór o piłkę (00b21200)
- Gdy kilku zawodników ma w tym samym kroku akcję dotyczącą piłki (zagranie, przyjęcie, przechwyt, odbiór, wślizg, blok,
  wejście barkiem, obrona bramkarza), wygrywa wyższa punktacja. Przegrany dostaje kod przegranej (przegrany pojedynek,
  nieudany odbiór, przegrane wejście barkiem), jego punktacja (gdy z innej drużyny) jest obniżana o punktację zwycięzcy,
  a minięcie trafia do statystyki dryblingów. Brak losowania w tej funkcji. [SPRAWDZONE]
- Pętla przestaje porównywać zawodnika, który już przegrał, więc wynik może zależeć od kolejności w tablicy. [INTERPRETACJA]

### F7. Blok strzału i bramkarz w wyniku
- Gol wynika z toru, z dotarcia bramkarza (00bb3740, 00b598a0) i z bloków obrońców przez zwykły kontakt (00b53ac0). Osobnej
  "szansy na gola" nie ma. [SPRAWDZONE: łańcuch wywołań] Obrona bramkarza: rozdział K.

---

## G. Drużyna: taktyka, role, kształt, krycie, mentalność

### G1. Z czego składa się taktyka (obiekt `TACTICS`)
- Na zawodnika: kod pozycji (linia i pas boczny jako bity), druga pozycja na drugą fazę gry (odpowiednik "strzałki"),
  siatka kotwic (dwie fazy), słowa bitów instrukcji, rola przy stałych fragmentach, kilka suwaków (mentalność, doskok, tempo
  i inne) z zastępstwem przez wartość drużyny. [SPRAWDZONE: 00b0e8d0, 00b86420, 00b0b960 i sąsiednie; "strzałka"
  INTERPRETACJA, mocna]
- Na drużynę: mentalność, szerokość, długość zespołu (odstęp linii), suwak tylko drużynowy używany przez planistę podania
  (najpewniej styl podań lub bezpośredniość), słowa instrukcji drużyny z dwoma trybami ("wszystko do ataku", "bronimy
  wyniku"). [SPRAWDZONE; nazwy suwaków INTERPRETACJA]
- **Wartości "jak drużyna"**: pusty suwak zawodnika bierze wartość drużyny, pusty suwak drużyny bierze wartość środkową;
  instrukcje bitowe w nowszych wersjach mają trzy stany (tak, nie, jak drużyna). [SPRAWDZONE]
- **Gotowe formacje** z katalogu `preset_tactics` (00b08bc0), numer kształtu formacji (00b0bc50), drugi identyfikator zależny
  od mentalności (00b0bab0). [SPRAWDZONE]

### G2. Kształt: siatka kotwic generowana z ról (00b0e8d0)
- Przy każdym wczytaniu taktyki siatka kotwic jest generowana od nowa: wzdłuż boiska z numeru linii razy długość zespołu
  plus przesunięcie z położenia piłki; w poprzek z miejsca w linii (00b091d0) razy rozstaw z suwaka szerokości (00b093f0),
  wyśrodkowane; bramkarz ma stały punkt; druga pozycja wchodzi do siatki drugiej fazy. Gracz nie ustawia punktów ręcznie.
  [SPRAWDZONE]
- Punkty są przycinane do boiska; obrońcy w jednej fazie nie przechodzą za linię środkową, napastnicy nie cofają się za nią.
  [SPRAWDZONE; która faza INTERPRETACJA]
- Rozstaw w linii dzieli szerokość przez liczbę miejsc w linii, więc jedna osoba w linii nie psuje wzoru. [SPRAWDZONE]
- **Wyważenie pośrednie**: długość zespołu i droga przesuwu za piłką dzielą długość boiska (dłuższy zespół mniej przesuwa
  się z piłką); pasmo mentalności ogranicza przesunięcie; wyższa mentalność zmniejsza promień krycia strefowego; tryb ataku
  zdejmuje krycie z zawodników poza bocznymi obrońcami; pressing kosztuje siły. Jawnego "kosztu" skrajnej taktyki nie ma.
  [SPRAWDZONE: składniki; że to celowe wyważenie INTERPRETACJA]

### G3. Linia, pressing, tempo, szerokość, nastawienie (od suwaka do zachowania)
- **Linia obrony**: nie ma osobnego suwaka linii; wynika z kotwic, mentalności i korekt, a wspólna linia jest liczona co krok
  (00b9d7f0). [SPRAWDZONE]
- **Pressing**: suwak "doskok" zawodnika wyznacza zasięg doskoku (E2), powiększany w trybach ataku i kontry. [SPRAWDZONE]
- **Tempo**: wartość kopiowana do zawodnika (00b86420) z losowaniem; wpływa na opóźnienie wykonania stałego fragmentu
  (wolniejsze tempo to dłuższa chwila). Inne skutki tempa **nie ustalono**. [SPRAWDZONE: opóźnienie w 00b6dfd0; reszta
  INTERPRETACJA]
- **Szerokość**: rozstaw zawodników w linii (00b093f0), w nowszych wersjach rośnie z położeniem piłki; boczni z instrukcją
  dostają przesunięcie do linii bocznej (00b5ac00). [SPRAWDZONE]
- **Nastawienie (mentalność)**: przesuwa punkt piłki przy odczycie kotwic (w paśmie), dodaje głębokość obrońcom, zmniejsza
  promień krycia strefowego; tryby ataku i obrony nadpisują ją na skrajne (00b78860). [SPRAWDZONE]
- **Styl podań**: suwak drużynowy czytany przez planistę (00b788a0): np. kara za podanie do tyłu rośnie przy bezpośrednim
  stylu. [SPRAWDZONE; nazwa INTERPRETACJA]

### G4. Role, krycie strefowe i indywidualne
- Role wynikają z kodu pozycji i bitów (boczny obrońca, boczny pomocnik, obrońca, ofensywny), sprawdzanych przez małe
  predykaty (00b4a720, 00b1fd50, 00b1fd10, 00b1fd30, 00b28150). [SPRAWDZONE]
- Krycie: rozdział E3. W interfejsie gry są napisy "Marking Style: Mixed / Zonal / Man". [SPRAWDZONE: napisy; związek
  z flagami silnika INTERPRETACJA]

### G5. Mentalność człowieka i komputera
- Mecz człowieka i komputera idzie tą samą drogą, ale **komputer sam liczy mentalność** (00b91960) z porównania siły obu
  jedenastek, różnicy bramek, minuty, oczekiwań wobec meczu, czerwonych kartek i kilku losowań, sam włącza tryby ataku
  i obrony i przycina wynik do zakresu suwaka; mentalność człowieka bierze się wprost z taktyki. [SPRAWDZONE]
- **Komputer wybiera formację** (00b93770): punkt wyjścia to obliczona mentalność (przesunięta przy grze u siebie); ma kilka
  ulubionych formacji; gdy brakuje mu zawodników, szuka najbliższej po liczbie zawodników w liniach i dopasowaniu ławki;
  wybór częściowo losowy i zależny od cechy menedżera. Zarządzanie w trakcie meczu (00b99840) kończy się od razu dla
  człowieka. [SPRAWDZONE: struktura; cecha menedżera INTERPRETACJA]
- **Tryb obrony u komputera** cofa ofensywne drugie pozycje (00b0fce0). [SPRAWDZONE]
- **Niepełna jedenastka** (00b95e10): ponowny wybór taktyki, przypisanie zawodników według oceny dopasowania, a bez bramkarza
  do bramki idzie najlepiej oceniony z pola. [SPRAWDZONE: przypadek bramkarza]
- **Stary zapis taktyki** nadpisuje instrukcje gracza domyślnymi według roli; taktyki nie da się wczytać: gotowe 4-4-2.
  [SPRAWDZONE: 00b0e8d0, 00b93770]

---

## H. Stałe fragmenty

### H1. Wspólny schemat (00bb4aa0, 00b6dfd0, 00b4c1f0)
- **Rozstawienie** to jedna wielka funkcja (00bb4aa0) wołana dla każdego zawodnika: strona (wykonujący czy broniący),
  rozgałęzienie po rodzaju stałego fragmentu (tablica 00bb4e2f), potem bity ról z taktyki po kolei (pierwszy ustawiony
  wygrywa), potem geometria liczona od piłki, osi boiska, linii bramkowych i punktu z siatki taktycznej. [SPRAWDZONE]
- **Ilu zostaje z tyłu**: podstawa to liczba zapisana w obiekcie taktycznym drużyny przeciwnej, zwiększana przez broniących,
  gdy ktoś zostaje z przodu do kontry, czyli "ilu rywali zostało z przodu"; korekta z dwóch ustawień drużyny (nadwyżka) i dolna
  granica, raz zależna od minuty. [SPRAWDZONE: struktura; sens INTERPRETACJA, mocna]
- **Ranking "kto zostaje"** (00b4ccf0) z taktyki, osobny dla grup rodzajów stałych fragmentów, bez wykonawcy. [SPRAWDZONE]
- **Wykonawca** (00b6dfd0): najpierw rozstawienie, potem piłka na miejscu, czas startu = teraz plus losowe opóźnienie (dłuższe
  przy grze na czas i wolniejszym tempie), cofnięcie na losowy rozbieg wzdłuż kierunku zagrania przesunięty według lepszej
  nogi. Wybór zagrania przez planistę w trybie stałego fragmentu. [SPRAWDZONE]
- **Odległość od piłki** (00b4c1f0), na końcu rozstawienia: punkt broniącego za blisko piłki jest przesuwany promieniowo na
  krawędź koła (mur i mur jednoosobowy zwolnione); punkt wykonującego w kole i bliżej bramki niż piłka idzie na krawędź koła
  z losowym odchyleniem (poza rolami "przy wykonawcy" i "przebiegnij nad piłką"); osobny mniejszy promień dla innego
  wznowienia. [SPRAWDZONE]
- **Wspólny koniec** (od 00bbea98): poprawka spalonego (00ba83f0), przycięcie do boiska, tempo dojścia według odległości,
  sprint dla kryjących i obrońców wracających do strefy obronnej. [SPRAWDZONE]
- Cech zawodników (wzrost, skok, gra głową) przy ustawianiu poza murem prawie się nie czyta. [SPRAWDZONE dla czytanych bloków]

### H2. Rzut wolny bezpośredni
- **Atak** (od 00bba8bd), kolejność bitów: rozbij mur (punkt w połowie między piłką a osią, losowe przesunięcie w bok, blisko
  muru); stań przed bramkarzem (na linii piłki, w głąb przy bramkarzu rywala); stań przy wykonawcy i przebiegnij nad piłką
  (tuż obok piłki, strona z porównania losowań dwóch cech, najpewniej lewej i prawej nogi); rola "przód albo tył" (ranking);
  brak roli: zawodnik ofensywny idzie "do przodu", reszta stoi na pozycji z siatki. [SPRAWDZONE; noga INTERPRETACJA]
- **"Do przodu"**: szerokość w połowie między pozycją "jak gdyby piłka była pod bramką rywala" a osią (zespół zwężony),
  głębokość w połowie między piłką a linią bramkową rywala; **korytarz strzału**: dopóki zawodnik stoi w wąskim stożku od piłki
  do bramki blisko piłki, jest odsuwany w bok. Czysta strefa, szybki dobieg. [SPRAWDZONE]
- **"Z tyłu"**: pierwszy w rankingu staje na szerokości średniej z rywali zostawionych z przodu (00b9fd50) i na głębokości
  przy wyróżnionym rywalu; pozostali w punkcie z siatki fazy obrony, potem po krótkiej chwili kryją najbliższego wysuniętego
  rywala (00ba8730) z wyprzedzeniem jego ruchu i odsunięciem w stronę własnej bramki. [SPRAWDZONE; który rywal INTERPRETACJA]
- **Obrona** (od 00bbb2b7): lewy słupek, prawy słupek (na linii, tuż przy osi), mur, "zostań na pozycji taktycznej", reszta:
  wybór strefowy i krycie od strony bramki z wyprzedzeniem ruchu rywala, a gdy nie ma kogo kryć, kilkukrotne ściąganie małym
  krokiem do osi piłka-bramka (zagęszczenie środka). Kody "przód" i "tył" obrony istnieją, ale w tym bloku nie są wpisywane.
  [SPRAWDZONE]
- **Mur** (`ME_DEF_DFK_FORM_WALL`): zawodnik z bitem muru i numerem miejsca; każdy członek dostaje kąt przesunięty o swój numer
  w łuk w poprzek linii strzału, w stałej odległości od piłki. Liczba członków wynika z liczby zawodników z rolą i numerem,
  dodatkowi tylko przy piłce w środkowym pasie (00b76110). Test pasa dostaje jako drugi argument linię bramkową, więc warunek
  głębokości jest martwy. Numer miejsca w murze zapisują funkcje drużyny (00b96200, 00b99840), nie rozstawienie.
  [SPRAWDZONE; brak liczenia wielkości muru i "przeoczenie" INTERPRETACJA]
- **Wykonanie** strzału z wolnego: rozdział F3.

### H3. Rzut wolny pośredni
- Osobna baza kodów (`ME_ATT_IFK_*`, `ME_DEF_IFK_*`), ta sama logika ról. [SPRAWDZONE: 00bbb834, 00bb4e1f]
- **Atak**: rola "w pole" dostaje losowy punkt w klinie przed bramką (losowanie do skutku); "przód albo tył" jak przy
  bezpośrednim. [SPRAWDZONE]
- **Obrona**: mur mniejszy, pozostali zaczynają z pozycji liczonej jak przy narożniku, potem wybór strefowy; zawodnik bez celu
  krycia z jednym z bitów zostaje z przodu do kontry, do małego limitu na drużynę; jednoosobowy mur na linii piłka-bramka
  rezerwuje się w obiekcie meczu (żeby drugi nie robił tego samego); blokowanie krótkiego podania; ograniczenie głębokości do
  linii obrony i pasa przed bramką. [SPRAWDZONE: fragmentami]
- Geometria sugeruje, że "pośredni" to w praktyce rzut wolny do dośrodkowania z boku. [INTERPRETACJA]

### H4. Rzut rożny
- **Atak**: role bliższy i dalszy słupek, przedłużenie na bliższym, stań na dalszym, atak z linii pola karnego, przeszkadzaj
  bramkarzowi, czekaj przed polem, krótko, kryj wysuniętego, z tyłu, pozycja taktyczna; każdy punkt liczony od piłki i środka
  bramki z losowym rozrzutem, część z prędkością losowaną między dwoma poziomami. "Przeszkadzaj bramkarzowi" stawia zawodnika
  w losowym punkcie przed bramką, nie przy bramkarzu. [SPRAWDZONE: 00bbc5a8 do 00bbc7cc, 00bb55ca]
- **Obrona**: kryj bliższy słupek, dalszy słupek, wysokiego, niskiego, zawodnika, doskok, z przodu, z tyłu. Słupki: punkt przy
  słupku na linii bramkowej (00bb56a7, 00bb56cf). Przypisania "krycie wysokiego" i "krycie niskiego" w widocznej części nie
  znaleziono. [SPRAWDZONE: kody; INTERPRETACJA co do braku]
- **Bramkarz przy rożnym**: rozdział K2. Bramkarz drużyny wykonującej może iść w pole karne rywala: bit z taktyki, drużyna
  przegrywa (także w dwumeczu), losowanie z jednej cechy bramkarza. [SPRAWDZONE: 00bb4eee do 00bb4fff]

### H5. Rzut karny
- Wykonawca: jakość posiadania z iloczynu trzech losowań jednej cechy (00b6dfd0). Rodzaj i celowanie: D5 i F3. Ustawienie:
  zawodnicy w polu karnym są wypychani na linię za polem (00b4c1f0). Bramkarz ma akcję "ruch do obrony karnego". [SPRAWDZONE]
- Seria rzutów karnych ma własną ścieżkę w pętli (00b37e79). [SPRAWDZONE]; szczegóły kolejności wykonawców **nie ustalono**.

### H6. Wznowienia z autu i od bramki
- **Wyrzut z autu**: role w obu stronach boiska (krótko, czekaj przed polem, bliższy słupek, z tyłu, do przodu, krycie);
  ranking "kto zostaje" zależny od strony; planista ma trzy warianty wyrzutu (normalny, wzdłuż linii, na bliższy słupek),
  umiejętność z cechy wyrzutów. W kaskadzie bez piłki jest "przyjęcie wyrzutu z autu". [SPRAWDZONE: kody, gałęzie planisty]
- **Wybicie od bramki**: gałąź planisty, w decyzji bez piłki "krycie przy wybiciu od bramki"; obrońcy po wybiciu wychodzą
  linią. [SPRAWDZONE]
- Geometria ról przy aucie i pełne ustawienie przy wybiciu od bramki **nie ustalono** (00bb4aa0 obcięte).

### H7. Rozpoczęcie gry
- Przy rozpoczęciu wykonawca od razu podaje do partnera ("podanie z rozpoczęcia") przez wywołanie decyzji z piłką
  i wykonania (00b6dfd0); wykonawców rozpoczęcia wybiera priorytet roli (00b9e8e0). [SPRAWDZONE]

---

## I. Sędzia i przepisy

- **Kiedy sędzia ocenia**: na początku wykonania akcji (00b60e70) jest losowanie urazu po starciu (00b75dd0), ocena przez
  sędziego (00be74e0), który może zamienić wślizg lub blok w faul i ustala kartkę (surowość, symulacja, korzyść), i ocena
  drugiego arbitra (00b44e50) z losowym odchyleniem na korzyść swojej drużyny. [SPRAWDZONE; podział ról arbitrów
  INTERPRETACJA]
- **Skłonność do faulu** (00b866b0): losowanie z agresji skalowane "brudną grą", wyższe wobec rywala już faulowanego.
  [SPRAWDZONE; nazwy INTERPRETACJA]
- **Rodzaj faulu** (00b8a2b0): wejście obiema nogami przy ataku z dużego kąta od tyłu, popchnięcie w powietrzu, podcięcie albo
  blokowanie zależnie od tego, kto jest bliżej piłki. Słownik zna też zagranie ręką, szarpanie, łokieć, uderzenie, kopnięcie,
  dyskusję i obrazę sędziego, kopnięcie piłki po gwizdku, symulację. [SPRAWDZONE: 00b8a2b0, 00b798d0]
- **Reakcja po faulu** (00b4b490): kopnięcie piłki, dyskusja. [SPRAWDZONE: nazwa z sesji 2; szczegóły nie opisane]
- **Kartki**: zdarzenia w `events.cfg` (żółta, druga żółta, czerwona, za faul taktyczny, za rękę). Dokładnego wzoru kartki,
  progu surowości i skutku drugiej żółtej w pętli nie opisano. [SPRAWDZONE: zdarzenia; wzór **nie ustalono**]
- **Korzyść**: składnik decyzji sędziego w 00be74e0. [SPRAWDZONE: obecność]; jak długo trwa i kiedy wraca się do faulu
  **nie ustalono**.
- **Symulowanie faulu**: zawodnik "leży" kilka kroków, piłka wypada powoli przed siebie; o faulu decyduje sędzia na początku
  wykonania. [SPRAWDZONE: 00b6d788]
- **Urazy** (00b75dd0): szansa z rodzaju wejścia (najgroźniejsze obiema nogami, potem wślizg, kopnięcie, łokieć; szarpanie
  rzadko), podatności zawodnika i ustawień meczu; wynik to stopień urazu. Losowanie z zakresu zero lub ujemnego nie jest
  blokowane, więc przy skrajnych wartościach szansa skacze do pewności albo do zera. [SPRAWDZONE: 00b75dd0, 0082e6a0]
- **Spalony** (00b482a0): linia to dalsza z dwóch (piłka albo przedostatni rywal) plus losowy zapas; błąd sędziego liniowego
  rośnie z jego odległością od linii spalonego i od piłki, z ograniczeniem; funkcja zwraca zawodnika na spalonym z uwzględnieniem
  zamierzonego odbiorcy i odległości od bramki. Sprawdzany w chwili zagrania. [SPRAWDZONE; które wywołania to sędzia, a które
  myśl zawodnika INTERPRETACJA]
- **Gol**: pętla pyta piłkę o wyjście z gry (00b701c0); gol uznany dopiero, gdy piłka "dojdzie" kilka kroków za linię;
  rejestracja (00b2cfd0) wybiera strzelca spośród strzelającego i ostatniego dotykającego (rykoszet, samobój), liczy gole
  zawodnika, komentarz, statystyki; gol jest ostateczny (brak cofania). [SPRAWDZONE: 00b3896f do 00b38987, 00b2cfd0
  fragmentami]
- **Druga ścieżka gola** (00b3b4b0, 00b3b61c) od razu kończy mecz z flagą "wielka radość": najpewniej złoty lub srebrny gol.
  [SPRAWDZONE: zapis flag; sens INTERPRETACJA]
- **VAR i kartka za zdjęcie koszulki**: brak (brak napisów i gałęzi). [SPRAWDZONE]

---

## J. Radość po golu i przerwy

- **Kto układa**: jedna funkcja drużyny strzelca (00ba4080). Strzelec dostaje akcję `ME_CELEBRATE_GOAL`. Musi należeć do
  drużyny, która strzeliła; inaczej radości nie ma (przy samobóju zwykle nie ma). [SPRAWDZONE; samobój INTERPRETACJA]
- **Rodzaje** [SPRAWDZONE]:
  - **wielka**: mecz właśnie rozstrzygnięty (złoty gol, decydujący karny w serii); wszyscy partnerzy biegną do strzelca
    bez sprawdzania odległości (00b9f530);
  - **pełna**: strzelec biegnie do jednego z kilku celów losowanych po równo (okolice chorągiewek przy atakowanej bramce
    albo miejsce za linią końcową obok bramki);
  - **cicha**: krótki trucht przy miejscu gola, gdy mecz "towarzyski", wielki faworyt prowadzi już wyraźnie albo prowadzenie
    jest bardzo wysokie, **chyba że** to hat-trick;
  - **pośpiech**: drużyna dalej przegrywa w końcówce najwyżej jedną bramką: strzelec wyjmuje piłkę z siatki i biegnie
    z nią na środek, jego drużyna od razu wraca na pozycje;
  - **brak**: drużyna dalej przegrywa poza tymi warunkami: strzelec zostaje przy bramce.
- **Wejścia decyzji**: wynik po golu z dwumeczem i bramkami na wyjeździe (00b1ff50, 00b1fe50), czas do końca (00b22ab0),
  oczekiwana przewaga drużyny (pole w obiekcie decyzji trenera, 00b96200), rodzaj meczu i flaga dużej stawki, liczba goli
  strzelca w meczu. [SPRAWDZONE; znaczenie pól INTERPRETACJA]
- **Partnerzy**: każdy liczy "zasięg chęci" z jednej cechy osobistej; kolega strzelca (lista relacji) biegnie z bardzo daleka,
  ktoś, kto strzelca nie lubi, tylko z bliska; mecz "towarzyski" zmniejsza, duża stawka zwiększa, remis lub prowadzenie jedną
  bramką w końcówce zwiększa; leczony za linią nie dołącza. Cel partnera to losowy punkt blisko **celu** strzelca (spotykają
  się tam, dokąd on biegnie), losowany do skutku. [SPRAWDZONE: 00b420f0, 00b42150, 00b76ba0; nazwy relacji INTERPRETACJA]
- **Rywale** (00b9e8e0): wracają marszem na pozycje do rozpoczęcia we własnej połowie, dwóch staje przy środku (napastnik ma
  pierwszeństwo); brak reakcji emocjonalnej. [SPRAWDZONE]
- **Tempo** strzelca: średnia ze sprintu i chodu, obniżona zmęczeniem. [SPRAWDZONE]
- **Czas do wznowienia**: koniec radości to chwila dobiegnięcia ostatniego świętującego plus krótka losowa dokładka; przy
  pośpiechu chwila dobiegnięcia strzelca; plus minimalny odstęp po golu; gwizdek końca połowy czeka. [SPRAWDZONE]
- **Skutki**: drużyna strzelca dostaje przyrost pola "rozpędu" z górnym limitem (00b9fa10). [SPRAWDZONE; nazwa INTERPRETACJA]
- **Tryb bez obrazu**: radość jest pomijana (flaga sprawdzana na wejściu 00ba4080, 00b9e8e0, 00b9f530). [SPRAWDZONE;
  "szybka symulacja" INTERPRETACJA]
- **Przerwy**: wznowienie po golu opisane wyżej; przerwa między połowami i zamknięcie połowy (00b32b30 i sąsiednie)
  **nie przeczytane**; wykonanie rozpoczęcia po golu (funkcje wołane z 00b3c2b7, 00b3c82b, 00b3cf54) **nie przeczytane**.

---

## K. Bramkarz

### K1. Pozycja w grze
- **Skracanie kąta** (00bc0670): cel na prostej od punktu bramki do piłki, w odległości będącej częścią odległości piłki,
  z dolną i górną granicą; przy sam na sam wychodzi dalej zależnie od cechy wychodzenia i biegnie sprintem, poza tym
  prędkością pośrednią; bliska wolna piłka: bieg do piłki. [SPRAWDZONE]; że punktem bramki jest środek linii, a nie
  dwusieczna kąta [INTERPRETACJA: 00b42260]
- **Pozycja taktyczna bramkarza** (gałąź w 00b5b5e0): stały punkt z siatki plus przesunięcie w stronę piłki o mały ułamek
  odległości liczonej **od bramkarza** (00b42410, 00b423b0); przy bliskiej piłce w nowszych wersjach ta odległość jest
  spłaszczana; przy własnej piłce cofnięcie w stronę środka bramki; bez losowego błędu pozycji. Ograniczenia głębokości
  są pomijane przy piłce w pasie przy bramce i przy stałym fragmencie. [SPRAWDZONE]
- **Akcje bramkarza** w słowniku: skracanie kąta, czekanie na przechwyt, ruch do obrony, ruch do obrony karnego,
  wykorzystanie czasu z piłką, upuszczenie piłki do rozegrania. [SPRAWDZONE: 00b798d0]

### K2. Wyjścia (dośrodkowania, rożne)
- Bramkarz przy rożnym nie ma własnej roli: bramkarz broniący idzie w rozstawieniu prosto do zwykłej pozycji taktycznej,
  a w locie piłki do zwykłej decyzji 00bc0670, która nie wie, że to rożny. [SPRAWDZONE: 00bb4aa0 okolice 00bb4c29, 00bc0670]
- **Decyzja o wyjściu** (00bb3740 wołana z 00bc0670, od etykiety 00bc0fab): szukanie punktu przechwytu na przewidywanym
  torze tylko do chwili, gdy piłka ma dojść do adresata dośrodkowania; czy zdążę (czas dobiegu); sprint tylko przy wygranym
  losowaniu z dwóch cech, zmniejszanym z odległością; odrzucenie punktów ponad zasięgiem (zasięg rąk w polu karnym 00b77750,
  mniejszy poza nim 00b77730); kara za punkty poza polem karnym i z boku bramki; koszt to odległość plus kara za wysokość.
  Gdy nic nie pasuje, druga próba łagodniejsza. [SPRAWDZONE]
- **Wynik**: punkt, gdzie wolno grać ręką (00b7e660), to "ruch do obrony"; poza nim przechwyt nogą lub głową, gdy piłka nisko;
  brak punktu: powrót do pozycji liczonej z **przewidywanego** położenia piłki (bramkarz przesuwa się za piłką w poprzek
  bramki). [SPRAWDZONE]
- Na rywali, tłok, wzrost napastników i własnych obrońców wyjście nie patrzy. Decyzja jest przeliczana przy kolejnych
  decyzjach, bez "punktu bez powrotu". [SPRAWDZONE; skutek "połowicznych wyjść" INTERPRETACJA]

### K3. Obrony (00b598a0)
1. Przewidywane położenie piłki w najbliższych krokach. [SPRAWDZONE]
2. **Zasięg**: składnik bazowy (00b4ef80, nieczytany) plus losowania z dwóch cech (najpewniej refleks i skoczność lub zasięg),
   pomnożone przez czynnik meczu; mniejszy, gdy bramkarz biegnie w innym kierunku niż piłka. [SPRAWDZONE; nazwy INTERPRETACJA]
3. **Kary**: piłka wysoko ponad zasięgiem rąk (brak obrony), szybka piłka (kara rośnie szybko powyżej pewnej szybkości), bardzo
   krótki czas od strzału (krzywa reakcji z tablicy), losowanie z cechy zmniejsza karę. [SPRAWDZONE]
4. Wymagana odległość to suma różnic w dwóch osiach (nie odległość w linii prostej). Gdy odległość i kary przekraczają zasięg:
   brak obrony albo próba w następnym kroku. [SPRAWDZONE]
5. **Jakość obrony**: zasięg minus kary plus kilka losowań z chwytania minus kwadrat odległości minus pogoda (deszcz, śnieg,
   wiatr, każdy z inną karą) minus składnik szybkiej piłki z daleka. [SPRAWDZONE]
6. **Wynik**: złapanie (wysoko albo nisko), piąstkowanie (wysoka piłka, nie strzał, czyli dośrodkowanie), odbicie przed siebie,
   muśnięcie na granicy zasięgu, "rozrzucenie" piłki w tłoku; wybór przez progi jakości i jedno losowanie. Wynik wchodzi do sporu
   jak każda akcja z piłką. Gdy piłka nie jest w miejscu gry ręką, działa zwykły kontakt (00b53ac0), gdzie tłok podnosi
   szansę piąstkowania. [SPRAWDZONE]

### K4. Bramkarz z piłką
- Wyrzut albo wykop przez planistę w trybie bramkarza (zagrania do zbyt dalekich partnerów pomijane), gra na czas
  ("wykorzystaj czas z piłką"), upuszczenie piłki do rozegrania. [SPRAWDZONE: kody i gałęzie w 00bc8000, 00ba8810]
- Gdy piłkę trzyma bramkarz, drużyna ustawia się według punktu umownego (00b6ec10). [SPRAWDZONE]; kierunek [INTERPRETACJA]

---

## L. Losowość i powtarzalność

- **Generator**: Mersenne Twister; inicjalizacja z ziarna (0082e7f0), odnowienie stanu (0082e5f0), wynik skalowany mnożeniem
  do zakresu od zera do n (0082e6a0); losowanie z przedziału (00b201d0, 00b428b0); losowanie z obiektu zawodnika (00b428a0).
  [SPRAWDZONE]
- **Ziarno**: domyślny konstruktor bierze ziarna z zegara systemu (0082e990); mecz ma własny generator ustawiany z dwóch
  zapisanych ziaren (0082e840 wołane z 00b2c4e0). [SPRAWDZONE]
- **Jeden strumień**: ruch, decyzje, urazy, komentarz, odbicia od słupka idą z tego samego generatora meczu. Każde dodatkowe
  losowanie (np. dla komentarza) przesuwa wszystkie kolejne, więc zmienia mecz. [SPRAWDZONE dla wywołań przez obiekt
  zawodnika; dla pozostałych INTERPRETACJA]
- **Suma kontrolna**: licznik pozycji generatora ("random index") mówi, czy dwa przebiegi są takie same. [SPRAWDZONE: 005cae70,
  005a01a0, 005cab80]
- **Ponowne liczenie**: mecz jest liczony z wyprzedzeniem względem tego, co ogląda gracz (005cab80); drugi egzemplarz jest
  grany od początku i porównywany po liczniku losowań; przy różnicy liczony jest trzeci raz i bierze się trzeci wynik. Przy
  rozjeździe po zmianie taktyki (005a01a0) tworzony jest nowy mecz z tymi samymi ziarnami i odgrywany do bieżącego kroku.
  [SPRAWDZONE]; że to objaw niepełnego determinizmu [INTERPRETACJA]
- **Niedeterministyczna liczba losowań** w jednym miejscu: odbicie od słupka "losuj, aż pasuje" (00b70bd0), cele partnerów
  w radości (00ba4080), punkty w klinie przy pośrednim (00bbb912). [SPRAWDZONE]
- **Brak zabezpieczenia zakresu**: losowanie z zakresu zero zwraca zero, z ujemnego liczbę ujemną (0082e6a0). [SPRAWDZONE]
- **Kształty rozkładów**: paczka losowań na start decyzji, iloczyny losowań (chęć prowadzenia, doskok, karny, zwód), losowania
  dwutrybowe ("cały zakres albo górna połowa"), sumy losowań porównywane z innymi losowaniami. [SPRAWDZONE]

---

## M. Słabości FM2005 (co LigaPL27 ma zrobić lepiej)

Zebrane ze wszystkich sesji, bez powtórzeń; przy każdej: gdzie widać.
1. **Brak jednej miary użyteczności**: podanie, strzał i drybling mają osobne skale ("ocena planu", "chęć strzału",
   "chęć prowadzenia") i wygrywa pierwsza spełniona gałąź kaskady. [SPRAWDZONE: 00bc8000, 00bd6660]
2. **Ogromne funkcje**: decyzja z piłką, decyzja bez piłki, planista, wykonanie i rozstawienie mają po kilkadziesiąt tysięcy
   bajtów; dekompilator ich nie przetwarza, tablica strzałów nie była rozpoznana jako kod. Trudne do przeglądu i testów.
   [SPRAWDZONE: rozdział P]
3. **Setki miejsc losowania w jednej decyzji i paczka losowań na start**: opcje skorelowane w niewidoczny sposób, kolejność
   wywołań decyduje, który rzut trafi do której opcji. [SPRAWDZONE: 00bc8000]
4. **Jeden strumień losowy na wszystko**: komentarz zmienia wynik; stąd ponowne liczenie meczu. [SPRAWDZONE]
5. **Iloczyny losowań i losowania dwutrybowe**: rozkłady skośne albo z dwoma garbami, wpływ cechy nieliniowy i trudny do
   kalibracji. [SPRAWDZONE: 00b53960, 00b77350, 00b77220, 00b59530]
6. **Twarde progi i premie skokowe**: kara kwadratowa za słabszą nogę, utrata jakości przy czekaniu, wielkie premie za jeden
   bit instrukcji, przełączanie strony strzału, dolne granice krycia. [SPRAWDZONE]
7. **Remisy rozstrzyga kolejność w tablicy** (adresat podania, spór o piłkę). [SPRAWDZONE: porównania "większe niż"]
8. **Wspólne rekordy nadpisywane z wielu miejsc** (rekord decyzji: decyzja, spór, sędzia, uraz; plan kopnięcia w obiekcie
   meczu). [SPRAWDZONE]
9. **Akcja woła decyzję i samą siebie w tym samym kroku** (podaj i biegnij). [SPRAWDZONE: 00b60e70]
10. **Doskonała percepcja z błędem doklejonym w kilku miejscach** (spalony, krycie, przechwyt); brak pola widzenia. [INTERPRETACJA]
11. **Kto goni piłkę według odległości, nie czasu dotarcia**; dokładny test "zdążę" tylko dla wylosowanych. [SPRAWDZONE:
    00b9fab0, 00bb3740]
12. **Czas decyzji bez piłki nie zależy od cech reakcji**; brak jawnego rozłożenia decyzji w czasie. [INTERPRETACJA]
13. **Kontynuacje zamiast jednej histerezy**: każdy rodzaj ruchu ma własne warunki trwania; łatwo o migotanie albo trzymanie
    się starego planu. [SPRAWDZONE]
14. **Ukryte skutki**: zwód "zamraża" obrońcę przez przesunięcie jego czasu decyzji; przytrzymanie bez modelu osłony.
    [SPRAWDZONE: 00b59530, 00b6361a]
15. **Bramkarz**: na prostej do środka bramki (nie na dwusiecznej), zasięg jako suma osi, pozycja liczona od własnego miejsca
    (cel "płynie"), brak roli przy rożnym, wyjście ignoruje ludzi, losowanie sprintu zamiast decyzji, brak punktu bez powrotu,
    brak komunikacji z obrońcami. [SPRAWDZONE; część skutków INTERPRETACJA]
16. **Stałe fragmenty bez cech zawodników** (wzrost, gra głową), mur bez liczenia wielkości z kąta, martwy warunek pasa muru,
    "przeszkadzaj bramkarzowi" z dala od bramkarza. [SPRAWDZONE dla czytanych bloków]
17. **Karny "na ślepo"** przy przegranym losowaniu: dwa skrajne tryby zamiast jednego rozkładu celności. [SPRAWDZONE]
18. **Celowanie powielone w kilku blokach** prawie bez różnic. [SPRAWDZONE]
19. **Tor piłki liczony z góry do końca**: każde dotknięcie wymaga przeliczenia, ryzyko niespójności planu z fizyką. [SPRAWDZONE]
20. **Pogoda i wiatr w wielu miejscach osobno** (ruch, lot, bramkarz, cechy), każde z własną formułą. [SPRAWDZONE]
21. **Gałęzie zależne od wersji silnika** w każdej funkcji. [SPRAWDZONE]
22. **Trygonometria z tabel w liczbach całkowitych**: skoki kątów i błędy zaokrągleń. [SPRAWDZONE]
23. **Losowanie bez sprawdzenia zakresu** (zero, ujemny). [SPRAWDZONE]
24. **Nastrój z reputacji drużyn i bieżącej różnicy bramek** może utrwalać przewagę faworyta niezależnie od gry. [SPRAWDZONE:
    mechanizm; siła INTERPRETACJA]
25. **Taktyka bez miary kosztu** skrajnych ustawień; aktualizacja starego zapisu kasuje instrukcje gracza. [SPRAWDZONE]
26. **Radość po golu bez nowoczesnych skutków** (kartka za koszulkę, VAR, reakcja rywali). [SPRAWDZONE]
27. **Pętle "losuj, aż pasuje"** zmieniają liczbę losowań i przesuwają strumień. [SPRAWDZONE]

---

## N. Co warto zapożyczyć jako pomysł (własnymi słowami, bez liczb)

W każdym punkcie najpierw pomysł z FM2005, a po dwukropku: jak zrobić to lepiej u nas.
1. **Trzy fazy kroku: wszyscy decydują, potem spory, potem wykonanie**: zachować, ale spory rozstrzygać symetrycznie (bez
   zależności od kolejności) i bez wspólnego nadpisywanego rekordu.
2. **Słownik nazwanych zachowań** z bez piłki i przy stałych fragmentach: jawny słownik ról z czasem reakcji z cech.
3. **Plan ruchu z przyspieszeniem, ograniczonym skrętem, karą za bieg bokiem i trybem "na sucho"**: krótszy horyzont,
   odświeżanie, liczby zmiennoprzecinkowe, czas dotarcia liczony tą samą funkcją co ruch.
4. **Presja jako jedna liczba**: liczona deterministycznie, opanowanie jako składnik wzoru, losowość tylko w rozstrzygnięciu.
5. **Próbny lot jako test ryzyka podania**: tańszy, analityczny test "kto pierwszy na torze" z czasów dotarcia.
6. **Ocena adresata jako jakość pozycji minus ryzyko, premie za wbieg i karę za podanie do tyłu**: w jednej skali
   użyteczności razem ze strzałem, dryblingiem, wybiciem i przytrzymaniem; wybór z rozkładu z "temperaturą" z decyzji.
7. **Rodzaj strzału w hierarchii: przepisy, ciało, pewność, styl**: każdy poziom ogranicza zbiór opcji, wybór końcowy
   wspólną oceną.
8. **Celowanie w stronę luki i "na wykroku" bramkarza**: kilka punktów w poprzek bramki z oceną szansy gola dla każdego;
   ruch bramkarza i noga jako składniki, nie przełączniki.
9. **Błąd wykonania malejący z umiejętnością i błąd dotknięcia znikający u technika**: ciągła szerokość rozkładu, rosnąca
   z naciskiem, słabszą nogą i trudnością piłki; jedno losowanie na wymiar.
10. **Gol jako skutek toru i fizycznego dotarcia bramkarza**: zasięg kontra wymagany ruch, odległość w linii prostej, czas
    reakcji jako jawny parametr, kierunek odbicia jako wynik (dobitki i rożne).
11. **Kształt z ról i dwóch pokręteł (szerokość, długość) oraz budżet przestrzeni boiska**: każde ustawienie daje sensowny
    blok, koszt skrajności wynika z geometrii; własne przesunięcia jako odchyłka od kotwicy z ograniczeniem.
12. **Kotwice w dwóch fazach z przewidywaną piłką**: płynne mieszanie faz i wygładzony punkt odniesienia.
13. **Wspólne linie liczone raz na krok** (linia obrony, przedostatni, kolejka do piłki): z histerezą i limitem prędkości zmiany.
14. **Krycie strefowe z licznikiem kryjących i histerezą, punkt na odcinku rywal-punkt odniesienia**: przydział całą drużyną
    naraz, udział rywala jako ciągła funkcja zagrożenia i czasu przecięcia podania.
15. **Limit jednoczesnych wbiegów i siatka zajętości**: liczone raz na krok dla całego meczu.
16. **Pressing**: wyzwalacz drużynowy i zasada "jeden naciska, drugi asekuruje", kolejka według czasu dotarcia.
17. **Asekuracja bramkarza jako reguła drużyny** z jedną rezerwacją; bramkarz "woła" przy wyjściu, obrońcy schodzą z drogi.
18. **Stałe fragmenty: najpierw role, potem geometria od piłki i bramki, przepis odległości jako osobna poprawka na końcu**;
    asekuracja "tylu, ilu rywali z przodu, plus nadwyżka" liczona z faktycznego ustawienia rywala; korytarz strzału;
    zagęszczenie środka w obronie jako ciągłe przyciąganie; dodać cechy (gra w powietrzu) i mur liczony z kąta.
19. **Trzy stany instrukcji ("tak, nie, jak drużyna") i jawne zastępstwo**: aktualizacja zapisu nie kasuje instrukcji gracza.
20. **Komputer liczy mentalność z siły, wyniku i minuty i dobiera plan**: skrajna taktyka gracza spotyka odpowiedź.
21. **Kapitan mieszający charakter drużyny**: czytelnie i mierzalnie.
22. **Radość po golu jako scena drużyny**: siła z sytuacji meczu, pośpiech przy stracie w końcówce, relacje w szatni, czas
    wznowienia z biegu ludzi, gwizdek czeka; dodać to, czego FM2005 nie ma (VAR, kartka za koszulkę, reakcja rywali); w trybie
    szybkim pominąć scenę, ale czas meczu liczyć tak samo.
23. **Tablica "ciekawości" dla skrótów**: skróty wybierane bez wpływu na symulację.
24. **Ziarno meczu i licznik losowań jako suma kontrolna**: osobne strumienie dla decyzji, wykonania, bramkarza, fizyki piłki
    i komentarza; każde losowanie ze sprawdzonym zakresem; brak pętli "losuj, aż pasuje"; bez liczenia meczu z wyprzedzeniem.
25. **Jeden słownik cech meczowych z nazwami**, w którym zmęczenie, pogoda i charakter modyfikują cechy w jednym miejscu.

Czego nie kopiować: żadnych stałych, progów ani wag z FM2005; jednej wielkiej funkcji decyzji i jednego wielkiego planisty;
iloczynów losowań i losowań dwutrybowych; rozstrzygania remisów kolejnością w tablicy; wspólnego rekordu planu; gałęzi wersji;
tabel trygonometrycznych; modyfikatora nastroju z różnicy reputacji; liczenia meczu z wyprzedzeniem i ponownego liczenia.

---

## O. Czego nie ustalono (luki z adresami i powodem)

| Nr | Temat | Adres | Powód |
|---|---|---|---|
| 1 | Pełne warunki gałęzi obrotu z piłką, przytrzymania, minięcia bramkarza, symulowania faulu, "wypuść i biegnij" | 00bc8000 (00bcd754 do 00bcf9ff) | funkcja nie dekompiluje się; czytano tylko kody i wywołania |
| 2 | Jak ocena najlepszego podania jest ważona przeciw chęci strzału i prowadzenia w drugiej połowie kaskady | 00bc8000 (00bce1aa do 00bcf9ff) | widać porównania z progami, nie pełną logikę |
| 3 | Znaczenie flag, które wymuszają gotowy plan strzału i stronę lobu | 00bd2bf6, 00bd3ad0 | flagi ustawiane wcześniej w niedekompilowanej części |
| 4 | Środkowa część decyzji bez piłki przed kryciem (odczyty ról i stref) | 00bd6660 (00bdfad9 do 00be1a62) | nieopisana; dekompilacja obcięta |
| 5 | Geometria ról "stań przy wykonawcy" i "przebiegnij nad piłką" poza tym, co w H2; reszta rożnych w obronie, wyrzuty z autu, wybicie od bramki | 00bb4aa0, bloki 00bbc0d1, 00bbcb97, 00bbd875, 00bbe225, 00bbe664, 00bbea51 | funkcja obcięta w dekompilacji, czytana fragmentami |
| 6 | Gdzie przypisywane są role "krycie wysokiego" i "krycie niskiego" przy rożnym | 00bb4aa0 (sprawdza je 00bd6660) | nie znaleziono w widocznej części |
| 7 | Pełna środkowa część rzutu wolnego pośredniego w obronie | 00bbbd24 do 00bbe7b9 | czytane tylko fragmenty |
| 8 | Skąd numer miejsca w murze i ile osób w murze | 00b96200, 00b99840 | miejsca zapisu znalezione, logika nieczytana |
| 9 | Pełny wzór kartki, progu surowości, korzyści, drugiej żółtej i skutku czerwonej w pętli | 00be74e0, 00b44e50 | czytane tylko w sesji 2 na poziomie struktury |
| 10 | Mechanizm sędziego liniowego i zdarzeń "apelacja o karnego" | 00b482a0 i klasa `MATCH_LINESMAN` | nie powiązano wywołań sędziego i zawodnika |
| 11 | Przerwa między połowami i zamknięcie połowy (kondycja w przerwie, zmiany taktyki) | 00b32b30, 00b32f60, 00b33c00, 00b341d0 | tylko rozgałęzienie w pętli, treść nieczytana; **temat wyraźnie brakujący** |
| 12 | Wykonanie rozpoczęcia po golu (kto podaje, kiedy) | funkcje wołane z 00b3c2b7, 00b3c82b, 00b3cf54 | nieczytane |
| 13 | Zmiany zawodników w meczu (kiedy komputer zmienia, jak wchodzi zmiennik) | 00b99840, 00b8eba0, 00b7ead0 | czytany tylko wczesny powrót dla człowieka i przypisanie bramkarza; **temat wyraźnie brakujący** |
| 14 | Wybór wykonawcy stałego fragmentu i kolejność w serii karnych | 00b6dfd0 (wybór poza nią), 00b37e79 | wykonawcę wybiera inna część silnika, nieczytana |
| 15 | Składnik bazowy zasięgu bramkarza i wysokość zasięgu | 00b4ef80, 00b77750 | 00b4ef80 nieczytana |
| 16 | Wejście w ścieżkę "piłka leci do mnie" u bramkarza i reakcja na przedłużenie głową | 00bc0670 (przed 00bc0fab) | nieczytane |
| 17 | Druga część pozycji taktycznej pod kątem bramkarza przy stałym fragmencie | 00b5b5e0 | nie wykluczono rzadkiej zmiany głębokości |
| 18 | Tłok przy piąstkowaniu i "rozrzuceniu" | 00b53ac0 | opis z sesji 2, nie sprawdzony ponownie |
| 19 | Mapowanie pól cech na nazwy (szybkość, przyspieszenie, zwinność, cechy bramkarza, flair, tryb "górnej połowy") | 00b50050 przez 00b4e760 | plik nie ma nazw pól; wszystko z użycia |
| 20 | Pełne znaczenie suwaków zawodnika (tempo i drugi suwak) oraz bitów instrukcji drużyny poza trybami | 00b86420, 00b91960 | kopiowanie widoczne, użycie rozproszone |
| 21 | Kod ekranu taktyki (zakres suwaków, przycinanie przy zapisie) | nie zlokalizowano | poza silnikiem meczu |
| 22 | Cechy menedżera przy wyborze formacji i mentalności | 00b8f770, 00b8f800 | nieczytane |
| 23 | Kopiowanie taktyki z listy zapisanych i zapis poprawionej taktyki | 00b09780, 00b0fe10 | nieczytane |
| 24 | Częstotliwość dotknięć przy prowadzeniu i użycie przesunięć "piłka przy nodze" | 00b60e70, `ball_at_feet_offsets.mdt` | nie znaleziono |
| 25 | Szczegóły rejestracji gola (samobój, rykoszet), wielka radość bez strzelca | 00b2cfd0, 00b9f530 (wołana z 00b37c7e, 00b37e0b) | czytane we fragmentach |
| 26 | Znaczenie cechy chęci do radości, pola odległości partnera, rodzaju meczu, flagi dużej stawki | 00ba4080 | nazwy tylko z użycia |
| 27 | Ustawienia meczu mnożące koszt wysiłku i szansę urazu (pogoda, murawa, prędkość meczu) | pola obiektu meczu, 00b44d20, 00b75dd0 | nie powiązano z interfejsem |
| 28 | Przewaga własnego boiska w silniku meczu | brak adresu | nie znaleziono; w wyborze formacji komputera jest tylko przesunięcie mentalności przy grze u siebie |
| 29 | Wiele funkcji pomocniczych (lista w źródłach, np. 00b42a20, 00b4acd0, 00b763f0, 00b26650, 00b46820, 00b8a440, 00b74b70, 00b7cba0, 00b27d30, 00b4d0e0, 00b771a0, 00b6f260, 00b73d50, predykaty 00b7cdb0 do 00b7cf80, 00ba7f60 do 00ba8040, 00b84f10, 00b73e00, 00b7d000, 00b7d110 do 00b7d180, 00b9d110, 00b7e740, 00b42200, 00ba7fb0, 00b4a8b0, 00b4da80, 00b70160, 00b70060, 00b20110, 00b20130, 00b12020) | jak w kolumnie | opisane tylko z użycia albo wcale |
| 30 | Sprzeczne nazwy między sesjami do rozstrzygnięcia | 00b7d040 (sesja 3: odległość od własnej bramki, sesja 6: od bramki rywala); 00b76000 (sesja 3: pole karne, sesja 6: pas przed bramką); 00b77b10 (sesja 3: tryb obrony, sesja 5: gra z kontry); 00b7ab60 (sesja 4: decyzje, sesja 6: technika) | każda sesja wnioskowała z innego miejsca użycia |

---

## P. Mapa: wszystkie przeczytane funkcje

Kolumna "bajty" to rozmiar ciała funkcji odczytany z Ghidry 16 grudnia 2026 (jedyny nowy odczyt do tego raportu).
Kolumna "linie" to **szacunek** liczby instrukcji maszynowych (rozmiar podzielony przez cztery, zaokrąglony); dokładnej
liczby linii nie liczono. Kolumna "sesja" mówi, gdzie funkcja jest opisana: 1 i 2 `fm2005-analiza.md`, 3
`fm2005-pozycjonowanie.md`, 4 `fm2005-przeplyw.md`, 5 `fm2005-silnik-dokumentacja.md`, 6u `fm2005-uzupelnienie.md`,
6t `fm2005-taktyki.md`, Br `fm2005-bramkarz-rozny.md`, Ci `fm2005-cieszynki.md`, Wo `fm2005-wolny-ustawienie.md`.
Miejsca czytane jako obszary wewnątrz większych funkcji (np. 00b382b0 w 00b37800, bloki strzału w 00bc8000) nie mają
osobnego wiersza.

| Adres | Co robi | Sesja | Bajty | Linie (szac.) |
|---|---|---|---|---|
| 005a01a0 | Wykrycie rozjazdu meczu i odegranie go od początku z tymi samymi ziarnami | 1 | 530 | około 132 |
| 005cab80 | Mecz liczony z wyprzedzeniem, drugi i trzeci przebieg kontrolny | 1 | 742 | około 186 |
| 005cae70 | Prowadzenie meczu do zadanego czasu, kontrola licznika losowań | 1 | 350 | około 88 |
| 0072e890 | Wczytanie taktyki po numerze: z listy zapisanych albo z pliku gotowej formacji | 6t | 288 | około 72 |
| 0082e5f0 | Odnowienie stanu generatora Mersenne Twister | 1 | 165 | około 41 |
| 0082e6a0 | Losowanie od zera do n (bez zabezpieczenia zakresu) | 1 | 101 | około 25 |
| 0082e730 | Przejście do losowania | 1, Ci | 8 | około 2 |
| 0082e7f0 | Inicjalizacja stanu generatora z ziarna | 1 | 69 | około 17 |
| 0082e840 | Ustawienie dwóch ziaren | 1 | 92 | około 23 |
| 0082e970 | Przejście do ustawienia ziaren | 1 | 18 | około 4 |
| 0082e990 | Konstruktor generatora z ziarnem z zegara systemu | 1 | 117 | około 29 |
| 00b08840 | Mentalność drużyny z wartością domyślną | 6t | 16 | około 4 |
| 00b08870 | Suwak tylko drużynowy z wartością domyślną | 6t | 16 | około 4 |
| 00b08bc0 | Numer gotowej taktyki na nazwę pliku w preset_tactics | 6t | 710 | około 178 |
| 00b09140 | Liczba zawodników formacji pasujących do maski linii | 6t | 74 | około 18 |
| 00b091d0 | Miejsce zawodnika w linii z bitów pasa bocznego | 6t | 532 | około 133 |
| 00b093f0 | Szerokość linii z suwaka szerokości | 6t | 214 | około 54 |
| 00b0b960 | Suwak zawodnika z zastępstwem przez wartość drużyny | 6t | 46 | około 12 |
| 00b0b990 | Suwak zawodnika z zastępstwem przez wartość drużyny | 6t | 46 | około 12 |
| 00b0ba00 | Suwak zawodnika z zastępstwem przez wartość drużyny | 6t | 46 | około 12 |
| 00b0ba30 | Suwak zawodnika z zastępstwem przez wartość drużyny | 6t | 46 | około 12 |
| 00b0bab0 | Drugi identyfikator formacji zależny od mentalności | 6t | 265 | około 66 |
| 00b0bc50 | Numer kształtu formacji | 6t | 122 | około 30 |
| 00b0e8d0 | Aktualizacja starego zapisu, poprawka zdublowanych pozycji, generowanie siatki kotwic z ról i dwóch suwaków | 6t, Br | 5127 | około 1282 |
| 00b0fce0 | Cofnięcie ofensywnych drugich pozycji (tryb obrony komputera) | 6t | 161 | około 40 |
| 00b10410 | Odczyt pliku taktyki, przeliczenie siatki, zapis po aktualizacji | 6t | 264 | około 66 |
| 00b1fc60 | Linia bramkowa rywala zależnie od kierunku gry | 6u, Wo | 13 | około 3 |
| 00b1fc70 | Linia bramkowa własna zależnie od kierunku gry | 6u, Wo | 13 | około 3 |
| 00b1fcf0 | Odczyt presji (liczy, gdy nieaktualna) | 1, 6u | 25 | około 6 |
| 00b1fd10 | Flaga kategorii pozycji: ofensywny | Wo | 28 | około 7 |
| 00b1fd30 | Flaga kategorii pozycji | Wo | 27 | około 7 |
| 00b1fd50 | Rola: boczny w pomocy lub ataku | 5, Wo | 25 | około 6 |
| 00b1fda0 | Losowanie z cechy gry bez piłki (wbiegi) | 5, 6u | 16 | około 4 |
| 00b1fdb0 | Losowanie z cechy zależnej od strony boiska | 4 | 36 | około 9 |
| 00b1fe00 | Losowanie z cechy flair lub technicznej (drybling, wbiegi, paczka startowa) | 4, 6u | 16 | około 4 |
| 00b1fe50 | Wynik z bramkami na wyjeździe (dwumecz) | Ci | 138 | około 34 |
| 00b1ff50 | Czy drużyna przegrywa, także w dwumeczu | Br, Ci | 138 | około 34 |
| 00b200b0 | Funkcja pomocnicza przy radości po golu | Ci | 21 | około 5 |
| 00b201d0 | Losowanie z przedziału | 1 | 39 | około 10 |
| 00b20210 | Warunek "druga połowa" przy doliczonym czasie | 1 | 20 | około 5 |
| 00b20250 | Przesunięcie poziome dla kąta i odległości (tablica) | 6u | 79 | około 20 |
| 00b202a0 | Przesunięcie pionowe dla kąta i odległości (tablica) | 6u | 79 | około 20 |
| 00b21200 | Rozstrzyganie sporów o piłkę (wyższa punktacja wygrywa) | 4 | 4158 | około 1040 |
| 00b22ab0 | Czas do końca meczu | Ci | 425 | około 106 |
| 00b22c60 | Kąt między punktami z tablicy kątów | 5, 6u | 371 | około 93 |
| 00b22de0 | Kąt między punktami z tablicy, wariant z pół komórki | 5, 6u | 703 | około 176 |
| 00b23200 | Odległość między dwoma punktami | 5, 6u | 24 | około 6 |
| 00b27320 | Różnica dwóch kątów | 5, 6u | 51 | około 13 |
| 00b273d0 | Czy trwa martwa piłka (stały fragment w przygotowaniu) | Br | 91 | około 23 |
| 00b277c0 | Czy zdarzenie było niedawno (komentarz, dźwięk) | 1 | 43 | około 11 |
| 00b28150 | Sprawdzenie bitów roli zawodnika | 5 | 42 | około 10 |
| 00b2aa40 | Próbny lot piłki i ocena ryzyka planu kopnięcia | 2 | 6325 | około 1581 |
| 00b2c4e0 | Przygotowanie meczu: ziarna, siatka stref, rozpoczynający, wiatr | 1 | 2651 | około 663 |
| 00b2cfd0 | Rejestracja gola: strzelec, licznik goli, komentarz (fragmenty) | Ci | 11890 | około 2972 |
| 00b37800 | Jeden krok meczu: trzy fazy, gol, doliczony czas, koniec połowy (fragmenty) | 1, 4, Ci | 23842 | około 5960 |
| 00b41a90 | Pozycja zawodnika z planu w kroku t | 2 | 234 | około 58 |
| 00b420f0 | Odczyt listy relacji zawodnika (pierwszy typ) | Ci | 83 | około 21 |
| 00b42150 | Odczyt listy relacji zawodnika (drugi typ) | Ci | 83 | około 21 |
| 00b42220 | Punkt przy słupku dalszym od zawodnika | 6u | 19 | około 5 |
| 00b42260 | Głębokość własnej linii bramkowej | 2, Br | 31 | około 8 |
| 00b422a0 | Prędkość sprintu | 2, Ci | 127 | około 32 |
| 00b42320 | Prędkość truchtu | 2 | 79 | około 20 |
| 00b42370 | Prędkość chodu | 2, Ci | 63 | około 16 |
| 00b423b0 | Odległość od stopy do punktu | 2, Br | 82 | około 20 |
| 00b42410 | Kąt od zawodnika do punktu | Br | 435 | około 109 |
| 00b428a0 | Losowanie z generatora meczu przez obiekt zawodnika | 1 | 14 | około 4 |
| 00b428b0 | Losowanie z przedziału przez obiekt zawodnika | 1, 6u | 42 | około 10 |
| 00b42920 | Losowanie wartości między dwiema prędkościami | 2 | 81 | około 20 |
| 00b42980 | Wskaźnik na piłkę meczu | 1 | 7 | około 2 |
| 00b42d70 | Kąt od zawodnika do środka własnej bramki | Br | 65 | około 16 |
| 00b42ed0 | Plan biegu: przyspieszenie, skręt, patrzenie, wiatr, bufor ścieżki | 1, 2, 5 | 7710 | około 1928 |
| 00b44cf0 | Dopisanie planu biegu na końcu obecnego | 2 | 37 | około 9 |
| 00b44d20 | Zmiana kondycji i koszt wysiłku | 1, 6u | 302 | około 76 |
| 00b44e50 | Ocena zdarzenia przez drugiego arbitra | 2 | 6143 | około 1536 |
| 00b46880 | Prędkość pośrednia | 2, Ci | 27 | około 7 |
| 00b47380 | Czas dotarcia (plan na sucho) | 2 | 34 | około 8 |
| 00b482a0 | Linia spalonego z błędem oceny w chwili podania | 2 | 9074 | około 2268 |
| 00b4a670 | Losowanie z jednej cechy | 4 | 16 | około 4 |
| 00b4a720 | Rola: boczny obrońca | 5 | 25 | około 6 |
| 00b4a840 | Losowanie z cechy (najpewniej siły) | 4, 6u | 16 | około 4 |
| 00b4a880 | Losowanie skłonności do błędu | 6u | 16 | około 4 |
| 00b4a8a0 | Losowanie z cechy bramkarza (wyjście na rożny rywala) | Br | 13 | około 3 |
| 00b4a9c0 | Bit instrukcji zawodnika (wbiegi) | 5 | 14 | około 4 |
| 00b4a9e0 | Bit instrukcji zawodnika | 4 | 14 | około 4 |
| 00b4a9f0 | Bit instrukcji zawodnika | 4 | 14 | około 4 |
| 00b4b490 | Reakcja po faulu (kopnięcie piłki, dyskusja) | 2 | 3423 | około 856 |
| 00b4c1f0 | Odległość od piłki przy stałym fragmencie, wypchnięcie z pola przy karnym | Wo | 2077 | około 519 |
| 00b4cc30 | Czy rywal to przypisany cel krycia indywidualnego | 5 | 66 | około 16 |
| 00b4ccf0 | Ranking "kto zostaje z tyłu" bez wykonawcy | Wo | 156 | około 39 |
| 00b4ce30 | Flaga "zaangażowany w akcję" | 4 | 683 | około 171 |
| 00b4d3e0 | Liczenie presji rywali | 1 | 1690 | około 422 |
| 00b4e760 | Cecha meczowa z poprawkami i przemianą | 2 | 2067 | około 517 |
| 00b4f7f0 | Czy zawodnik jest po drugiej stronie boiska niż punkt odniesienia | 5 | 39 | około 10 |
| 00b4f820 | Flaga pochodna presji | 4 | 25 | około 6 |
| 00b4f840 | Flaga pochodna presji | 4 | 25 | około 6 |
| 00b4f8f0 | Wykonanie planu kopnięcia: statystyki, spalony, wystrzał | 2, 5 | 1853 | około 463 |
| 00b50050 | Cechy meczowe, szybkość obrotu, pogoda, kapitan | 2, 6u | 8414 | około 2104 |
| 00b52130 | Ponowne losowanie cech psychicznych "dnia" | 1 | 1064 | około 266 |
| 00b52560 | "W opałach, trzeba się pozbyć piłki" | 4 | 1499 | około 375 |
| 00b52ed0 | Pomoc przy sam na sam | 4 | 714 | około 178 |
| 00b531d0 | Wolna droga do prowadzenia | 4 | 1932 | około 483 |
| 00b53960 | Chęć prowadzenia (iloczyn losowań) | 4 | 344 | około 86 |
| 00b53ac0 | Kontakt z piłką: trudność, odbiór, przyjęcie, wynik rywalizacji | 2 | 11677 | około 2919 |
| 00b56880 | Szukanie najlepszego wolnego miejsca | 1 | 5472 | około 1368 |
| 00b590e0 | Sam na sam: przewaga nad ostatnim obrońcą | 4 | 1100 | około 275 |
| 00b59530 | Zwód: zamrożenie pobliskich obrońców | 6u | 865 | około 216 |
| 00b598a0 | Obrona bramkarza: zasięg, jakość, rodzaj | 2, 5, Br | 4922 | około 1230 |
| 00b5ac00 | Punkt kotwicy z siatki taktyki według piłki i mentalności | 2, 3, 6t | 2490 | około 622 |
| 00b5b5e0 | Korekty pozycji taktycznej, gałąź bramkarza | 2, 3, Br | 14705 | około 3676 |
| 00b5ef60 | Przejęcie piłki: statystyki, oceny, sposób przyjęcia | 1 | 7902 | około 1976 |
| 00b60e70 | Wykonanie akcji: uraz, sędzia, prowadzenie, obrót, dotknięcie, podanie (części) | 1, 4, 6u | 51786 | około 12946 |
| 00b6dfd0 | Przygotowanie wykonawcy stałego fragmentu i rozpoczęcia | 2, 5 | 3132 | około 783 |
| 00b6ec10 | Punkt odniesienia piłki, flaga posiadania, pozycja z pamięcią na krok | 3 | 1607 | około 402 |
| 00b6fc80 | Pozycja piłki w kroku t | 2 | 305 | około 76 |
| 00b701c0 | Czy piłka wyszła z gry i jakim kodem | Ci | 342 | około 86 |
| 00b704c0 | Bieżący krok gry | 5 | 32 | około 8 |
| 00b70bd0 | Tor piłki krok po kroku: odbicia, wiatr, gol, słupek, aut | 1, 5 | 6296 | około 1574 |
| 00b72470 | Czy przewidywana piłka jest w polu karnym drużyny | 6u | 187 | około 47 |
| 00b726f0 | Wystrzał piłki: odcinki lotu, podkręcenie, murawa | 2, 5 | 1638 | około 410 |
| 00b73c40 | Bit instrukcji zawodnika | 4 | 14 | około 4 |
| 00b75770 | Lista kodów krycia, wyrejestrowanie z licznika | 4, Wo | 113 | około 28 |
| 00b75800 | Licznik "ilu naszych przy tym rywalu" | 4 | 114 | około 28 |
| 00b75a80 | Siatka zajętości wzdłuż promienia przed zawodnikiem | 5 | 290 | około 72 |
| 00b75dd0 | Losowanie urazu po starciu | 1 | 455 | około 114 |
| 00b76000 | Punkt w pasie przed własną bramką (lub w polu karnym) | 3, 6u, Br | 103 | około 26 |
| 00b76110 | Piłka w środkowym pasie (dodatkowi w murze) | Wo | 67 | około 17 |
| 00b761c0 | Punkt w tercji obronnej | 3, Wo | 48 | około 12 |
| 00b761f0 | Punkt w tercji ataku | 3 | 48 | około 12 |
| 00b76250 | Szerszy pas przy własnej bramce | 6u, Br | 48 | około 12 |
| 00b762e0 | Czy wskazany zawodnik jest w pasie przy bramce | Br | 14 | około 4 |
| 00b764a0 | Czy punkt leży poza własnym polem karnym | 5 | 49 | około 12 |
| 00b76600 | Czy punkt leży w strefie zagrożenia pod bramką rywala | 4 | 382 | około 96 |
| 00b768b0 | Losowy błąd pozycji malejący z cechą | 3 | 57 | około 14 |
| 00b76900 | Czy to zawodnik drużyny wyznaczony do piłki | 2 | 145 | około 36 |
| 00b76ba0 | Czy zawodnik jest leczony za linią | Ci | 40 | około 10 |
| 00b76bd0 | Odczyt obiektu z tablicy meczu (najpewniej bramkarz rywala) | 5, 6u | 18 | około 4 |
| 00b77220 | Umiejętność strzału według odległości i rodzaju | 4, 6u | 294 | około 74 |
| 00b77350 | Umiejętność zagrania według rodzaju, tryb "górna połowa" | 4, 6u | 242 | około 60 |
| 00b77730 | Zasięg wysokości w skoku (poza polem karnym) | 2, Br | 28 | około 7 |
| 00b77750 | Zasięg rąk bramkarza | 2, Br | 71 | około 18 |
| 00b777d0 | Maksymalna prędkość z piłką | 6u | 33 | około 8 |
| 00b77830 | Czy kierunek pasuje do lepszej nogi | 4 | 192 | około 48 |
| 00b779b0 | Tryb gry: na czas albo pogoń za wynikiem (minuta, bramki) | 3, 5 | 349 | około 87 |
| 00b77b10 | Flaga drużyny (tryb obrony albo gra z kontry) | 3, 5 | 10 | około 2 |
| 00b77b60 | Licznik i sortowanie partnerów | 6t | 240 | około 60 |
| 00b77c50 | Instrukcja krycia ścisłego (bit albo "jak drużyna") | 3, 6t | 95 | około 24 |
| 00b77cb0 | Instrukcja krycia indywidualnego | 3, 5, 6t | 95 | około 24 |
| 00b77d10 | Trzecia instrukcja krycia (najpewniej ciasne krycie) | 5, 6t | 95 | około 24 |
| 00b77d70 | Wybór numeru komentarza | 6t | 2037 | około 509 |
| 00b78860 | Mentalność zawodnika z nadpisaniem przez tryby | 3, 6t | 57 | około 14 |
| 00b788a0 | Suwak drużynowy w meczu (styl podań) | 6t | 24 | około 6 |
| 00b788c0 | Czy zawodnik prowadzi piłkę (flaga z kodów akcji) | 6t, Br | 122 | około 30 |
| 00b79830 | Zgłoszenie zdarzenia komentarza | 1 | 151 | około 38 |
| 00b798d0 | Kod akcji na nazwę ME_* | 1, 4, 5, Ci, Wo | 2760 | około 690 |
| 00b7ab60 | Losowanie z cechy technicznej | 4, 6u | 30 | około 8 |
| 00b7ab80 | Losowanie z cechy kontroli piłki | 6u | 30 | około 8 |
| 00b7af20 | Bity preferowanych zagrań | 4 | 34 | około 8 |
| 00b7b120 | Pozycja taktyczna dla bieżącej flagi posiadania | 3, Br, Wo | 42 | około 10 |
| 00b7b1e0 | Nastrój i motywacja w meczu | 1 | 6558 | około 1640 |
| 00b7ce10 | Czy bramkarz jest w polu bramkowym | 6u | 64 | około 16 |
| 00b7d040 | Odległość zawodnika od bramki (która: sprzeczne notatki) | 3, 6u | 56 | około 14 |
| 00b7e660 | Czy bramkarz może tu grać ręką | Br | 218 | około 54 |
| 00b86420 | Kopiowanie taktyki do zawodnika meczu | 5, 6t | 651 | około 163 |
| 00b866b0 | Skłonność do faulu | 2 | 606 | około 152 |
| 00b86ab0 | Liczba partnerów już wbiegających za linię | 5 | 210 | około 52 |
| 00b86d30 | Odległość stopy od piłki w kroku t, kąt ciała do piłki | 2, 5 | 341 | około 85 |
| 00b88bf0 | Punkty oceny i wahania morale | 1 | 659 | około 165 |
| 00b88e90 | Flaga liczona raz i pamiętana przy zawodniku | 5 | 40 | około 10 |
| 00b8a230 | Czas następnej decyzji | 1, 4 | 128 | około 32 |
| 00b8a2b0 | Rodzaj faulu | 2 | 396 | około 99 |
| 00b8dc50 | Podstawa liczby zostających z tyłu | Wo | 79 | około 20 |
| 00b8e820 | Liczba bazowa plus różnica liczby zawodników | 5 | 53 | około 13 |
| 00b91960 | Mentalność i tryby: człowiek z taktyki, komputer liczy | 6t | 7247 | około 1812 |
| 00b93770 | Wybór i wczytanie taktyki menedżera meczu | 6t | 4942 | około 1236 |
| 00b95e10 | Przypisanie zawodników do pozycji, bramkarz z pola | 4, 6t | 986 | około 246 |
| 00b96200 | Funkcja drużyny (pole oczekiwań, numer w murze; tylko użycie) | 6u, Ci | 13680 | około 3420 |
| 00b99840 | Zarządzanie komputera w meczu (zmiany, formacja) | 6u, 6t | 3936 | około 984 |
| 00b9d7f0 | Linie drużyny co krok | 3, 6t | 1643 | około 411 |
| 00b9de60 | Ustawienie do rozpoczęcia gry | 3 | 2675 | około 669 |
| 00b9e8e0 | Powrót na rozpoczęcie marszem, wybór wykonawców | 3, Ci | 3136 | około 784 |
| 00b9f530 | Wielka radość po golu | Ci | 838 | około 210 |
| 00b9fa10 | Przyrost "rozpędu" drużyny | Ci | 50 | około 12 |
| 00b9fab0 | Najbliższy punktowi zawodnik drużyny | 2 | 201 | około 50 |
| 00b9fb80 | Zawodnik z pozycją taktyczną najbliżej punktu | 3 | 203 | około 51 |
| 00b9fd50 | Szerokość pierwszego zostającego z pozycji rywali | Wo | 147 | około 37 |
| 00ba4080 | Radość po golu drużyny strzelca | 2, Ci | 1983 | około 496 |
| 00ba7f30 | Test strefy zagrożenia dla pozycji zawodnika | 4, 6u | 14 | około 4 |
| 00ba7f50 | Losowanie z techniki podkręcenia | 6u | 16 | około 4 |
| 00ba7fd0 | Losowanie lub flaga | 4 | 13 | około 3 |
| 00ba7fe0 | Losowanie lub flaga | 4 | 13 | około 3 |
| 00ba8000 | Bit instrukcji zawodnika | 4 | 14 | około 4 |
| 00ba83f0 | Margines spalonego z błędem percepcji | 5, 6u, Wo | 824 | około 206 |
| 00ba8730 | Najbliższy wysunięty rywal do krycia przez zostających | Wo | 200 | około 50 |
| 00ba8810 | Planista kopnięcia: gałęzie stałych fragmentów, pętla po partnerach | 2, 5 | 41049 | około 10262 |
| 00bb2880 | Wybór strefowy rywala do krycia | 3, 5, Wo | 3764 | około 941 |
| 00bb3740 | Punkt przechwytu na torze piłki | 2, Br | 4951 | około 1238 |
| 00bb4aa0 | Rozstawienie przy stałych fragmentach (fragmenty) | 5, 6u, Br, Wo | 42213 | około 10553 |
| 00bbefd0 | Plan wybicia | 4 | 5771 | około 1443 |
| 00bc0670 | Decyzja bramkarza | 2, Br | 22860 | około 5715 |
| 00bc5fc0 | Kogo kryć: kolejność źródeł | 3, 5 | 661 | około 165 |
| 00bc6260 | Decyzja odbiorcy podania | 3 | 7581 | około 1895 |
| 00bc8000 | Decyzja z piłką (lista instrukcji, oknami) | 2, 4, 5, 6u | 49440 | około 12360 |
| 00bd6660 | Decyzja bez piłki (lista instrukcji i obcięta dekompilacja) | 2, 4, 5, 6u | 61397 | około 15349 |
| 00be5640 | Rozdzielnik decyzji | 4, Br | 2232 | około 558 |
| 00be74e0 | Ocena starcia przez sędziego, kartka | 2 | 4121 | około 1030 |

Razem 205 funkcji.
