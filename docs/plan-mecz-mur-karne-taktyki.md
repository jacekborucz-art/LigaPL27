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
