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

Taktyka (krok 3, `ACT.match2d.tac`, `teamFromSquad(name, squad, formation, tactics)`):
- Opcje jak w grze (`src/data/instructions.js`): `line`, `pressing`, `tempo`, `passing`; `width` (narrow / normal / wide)
  tylko w meczu 2D (gra nie ma tej instrukcji). Opcja średnia = liczby sprzed zmiany (mecz domyślny bit w bit).
  Nastawienie (`mentality`), krycie i agresja w odbiorze bez wpływu w meczu 2D (otwarte).
- Linia: tabela spec 2.1 (wysoka 38-50 m, niska 18-28 m). Szerokość: spec 2.3 (atak 54-62 m, obrona 38-46 m).
  Tempo: czas z piłką w zakresie spec 7 (0,6-1,0 s) i wagi podań bezpiecznych / do przodu, biegi za linię.
  Podania: waga i próg długich podań.
- Pressing: spec 3.1 podaje LP 52 / 40 / 30 jako dolną granicę strefy nacisku, więc wysoki pressing miałby mniejszą
  strefę niż średni (sprzeczność z opisem). Decyzja: wysokość pressingu przesuwa górną granicę strefy (wysoki do 95 m,
  czyli pod pole karne rywala; niski blok do 52 m), LP w zakresie spec 30-55; niski blok: 1 naciskający, bez
  kontrpressingu (spec 3.1); wysoki: drugi naciskający do 14 m, szersze wyzwalacze.
- Nowa statystyka `presses` (początki nacisku zawodnika). Narzędzie `node tools/mecz2d-taktyki.mjs [ziarna] [A] [B]`.
- Pomiar (Legia, ten sam skład, przeciw Lechowi 433, ziarna 1-3): A 433 linia wysoka, pressing wysoki, krótkie,
  szeroko; B 442 linia niska, pressing niski, tempo szybkie, długie, wąsko. Naciski 609 / 258, posiadanie 47,7 / 34,4 %,
  podania 523 / 445, długie 60 / 82, strzały 25 / 25, odbiory 55 / 27, linia obrony 36,0 / 23,2 m, szerokość z piłką
  55,6 / 46,6 m, bez piłki 47,3 / 39,1 m, podania rywala 632 / 800. Pojedyncze instrukcje (4231): pressing wysoki /
  niski naciski 529 / 217, posiadanie 48,5 / 37,2 %; tempo szybkie / wolne podania 445 / 538, strzały 22,7 / 8,0;
  podania krótkie / długie długie podania 50 / 93. Skrajne zestawienie (wysoko, szybko, krótko, szeroko kontra
  nisko, wolno, długo, wąsko): strzały 39 / 7,7, gole 6,3 / 1,7 na mecz (do kalibracji razem ze strzałami).
