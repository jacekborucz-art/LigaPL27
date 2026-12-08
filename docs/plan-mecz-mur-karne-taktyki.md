# Plan: mur, rzuty karne i przebieg meczu przy różnych taktykach (Dec 8, 2026)

Stan (po scaleniu naprawy meczu 2D, `silnik-2d` 69ed2f6): zawodnicy poruszają się płynnie, podania i ruch zespołu są
realistyczne w kierunku. Brakuje: mur przy rzutach wolnych (ustawienie i zachowanie muru), rzuty karne (wykonawca,
strzał, obrona bramkarza, prawidłowe ustawienia), oraz wyraźny wpływ formacji i taktyki na przebieg meczu.

Cel (decyzja właściciela): mecz ma wyglądać jak mecz także w stałych fragmentach i przy różnych taktykach.

Zakres:
1. Mur (rzut wolny): liczba zawodników w murze zależna od odległości i pozycji (np. 3-5), mur stoi 9,15 m od piłki
   (zasada), bramkarz ustawia się za murem na linii piłka-bramka; mur ustawia się w linii, nie w tłoku; zawodnicy
   muru skaczą lub stoją zależnie od wysokości strzału; strzał nad murem albo obok; mur blokuje strzał albo dośrodkowanie.
2. Rzut karny: wykonawca (najlepszy wykonawca w drużynie), punkt karny 11 m, bramkarz na linii, decyzja strzału
   (róg albo środek, zależnie od umiejętności bramkarza i wykonawcy), obrona bramkarza przez `keeper.js`, gol albo
   obrona, wynik wpisany w statystykach i zdarzeniach; jeden karny = jeden wykonawca, bez dogrywek.
3. Przebieg meczu przy różnych taktykach i ustawieniach: formacje (np. 4-4-2, 4-3-3, 3-5-2, 4-2-3-1) i instrukcje
   (linia obrony wysoka/niska, pressing, tempo, szerokość) mają wyraźnie zmieniać kształt zespołu i przebieg:
   liczba podań, posiadanie, pressing, liczba strzałów. Test: dwie różne taktyki na tym samym składzie dają wyraźnie
   różny przebieg (mierzalnie).
4. Zakończone kroki z listy `docs/plan-mecz-wiernosc.md` (A2 wybieganie) i liczby strzałów (około 24) oraz podań
   (800-1000) zostają w kolejnej rundzie kalibracji.

Zasady: gra bez zmian (wzorzec lokalny), tylko `src/engine/match2d/` i testy/narzędzia meczu, FM2005 tylko jako wzorzec
(analiza ustawień zespołu w `docs/fm2005-pozycjonowanie.md`), bez sztucznych limitów.

Wykonanie: programista (Opus) na gałęzi `wip-mecz-stale` (od `silnik-2d`), najpierw mur, potem karne, potem taktyki.
Znawca futbolu (Sonnet) ocenia mur i karne. Kontrola jakości (Opus) decyduje o scaleniu. Wynik dla właściciela: krótko.

## Decyzje (programista silnika, Dec 8, 2026)

Mur (krok 1, `src/engine/match2d/setpieces.js`, `match.js` buildWall/fkShot):
- Liczba w murze ze spec 6.4 (do 35 m 2, do 28 m 3, do 22 m 4, do 16 m 5, dalej 0). Przy kącie widzenia bramki poniżej
  progu strzału bezpośredniego (12 st., rzut wolny z boku) najwyżej 2 [SZAC]: z takiego miejsca jest dośrodkowanie.
- Ustawienie: prosta prostopadła do linii piłka - środek bramki, 9,15 m od piłki; skrajny zawodnik na linii piłka -
  bliższy słupek (0,3 m na zewnątrz), kolejni co 0,6 m do środka. Mur zasłania bliższą część bramki, bramkarz stoi za
  murem na linii piłka - środek bramki, 1 m od linii bramkowej (zadanie architekta). Odstępstwo od spec 6.4
  („bramkarz na bliższym słupku”): bramkarz na bliższym słupku za murem nie widzi piłki i zostawia dalszą część pustą.
- Kto w murze: najbliżsi zawodnicy z pola; środkowy obrońca liczony jako dalszy o 15 m [SZAC], bo zostaje kryć
  w polu karnym. Odstępstwo od spec 6.4 („najwyżsi w składzie”): gra nie ma wzrostu, a środkowi obrońcy są potrzebni
  przy dośrodkowaniu. Najwyżej skaczący (SKO) stoi przy słupku.
- Zawodnicy muru i bramkarz biegną dokładnie na swoje miejsca (bez histerezy celu), sędzia czeka na mur (0,5 m od
  miejsca, najdłużej deadMax s). Pomiar: w chwili wykonania mur na miejscu, 9,15-9,4 m od piłki.
- Strzał: decyzja wykonawcy nad murem w stronę bliższego słupka (55 %, wyżej i wolniej) albo obok muru w stronę
  dalszego słupka (nisko) [SZAC]. Mur skacze przy strzale górą z szansą 0,75, przy strzale dołem mylnie 0,25 [SZAC].
  Blok bez losowania: tor piłki mija zawodnika bliżej niż 0,35 m i na wysokości ciała (stojący do 1,85 m, skaczący od
  wysokości skoku do 1,85 m + skok z SKO), więc strzał dołem przechodzi pod skaczącym murem. Reszta: keeper.js
  (zasłona muru opóźnia reakcję bramkarza przez screenDelay). Dośrodkowanie z wolnego jak dotąd (mur może przeciąć
  niską piłkę w zwykłym kontakcie).
- Pomiar poza meczem (`node tools/mecz2d-stale.mjs`, 4000 strzałów z 18-28 m): mur 19,7 %, gol 4,5 %, obrona 37,5 %,
  obok/nad 38,3 % (nad murem: mur 25 %, gol 2,9 %; obok muru: mur 13 %, gol 6,5 %).

Rzut karny (krok 2):
- Faul w polu karnym = karny (zdarzenie `karny`), koniec zastępczego rzutu wolnego z 18 m (`fkEdge` usunięte).
- Wykonawca: najwyższa ocena WYK 0,4, OPA 0,35, SFR 0,25 [SZAC] (gra nie ma atrybutu „rzuty karne”).
- Ustawienie: piłka 11 m, bramkarz 0,2 m przed linią na środku, reszta co najmniej 17,5 m od linii i 9,5 m od punktu;
  sędzia czeka, aż wszyscy są poza polem karnym i łukiem.
- Decyzje: strzelec róg (70 % + 2 % na punkt oceny ponad 10) albo środek, wysoko 30 %; bramkarz zostaje 15 % albo
  rzuca się w stronę odczytaną trafnie z szansą 0,5 + 0,1 x (JNJ - OPA strzelca) / 10 i w chwili strzału sunie
  3,5 m/s w tę stronę. Wynik wyłącznie z keeper.js i goal.js (zła strona = strata czasu na zatrzymanie).
- Pomiar (4000 karnych, kadry ekstraklasy): gol 69,3 %, obrona 22,8 %, obok/nad 4,6 %, słupek 3,3 %; bramkarz
  w dobrą stronę: gol 54 %, w złą: 87 %. Spec 6.5 oczekuje 75-78 % (kryterium, nie parametr): bramkarz z M4 sięga
  rogu ze środka w 0,4 s częściej niż realnie; poprawka w keeper.js poza zakresem (otwarte).
- Statystyki: penalties, penGoals, spGoals (gol w 10 s od rożnego, wolnego albo karnego, zanim rywal przejmie
  piłkę), walls, fkShots, wallBlocked; zdarzenia `karny`, `karny-wynik`, `mur`, `blok` (mur); `res.setPieces`:
  ustawienie w chwili wykonania (testy).
