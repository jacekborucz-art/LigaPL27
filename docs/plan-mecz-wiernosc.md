# Plan: mecz 2D musi zachowywać się jak mecz (wzorzec: zachowanie zawodników w FM2005), Dec 8, 2026

Problem (uwaga właściciela): obecny mecz w podglądzie nie wygląda jak mecz. Silnik meczu 2D nie działa jak trzeba.
Cel naprawy (decyzja właściciela): co najmniej tak dobrze jak FM2005 w zachowaniu zawodników i przebiegu meczu,
do testów naszego silnika. Dopiero potem dalsze prace (strzał, wrzutki, stałe fragmenty).

Co uznajemy za sukces (mierzalne, w pliku `tools/mecz2d-mecz.json` i w podglądzie):
1. Zawodnicy trzymają formację: w danej fazie gry każdy stoi w swojej strefie, linie zespołu zachowują odstępy
   (obrona, pomoc, atak), kształt drużyny zmienia się płynnie wraz z piłką.
2. Ruch bez piłki: zawodnicy biegną do miejsc, nie teleportują się, nie stoją zbitym tłumem, wychodzą na wolne
   pole, wracają w obronie, nie wyprzedzają się bez powodu.
3. Piłka: podania idą do zawodników w ruchu, zmiany posiadania mają sens (przechwyt, odbiór, wybicie), piłka nie
   skacze, nie zostaje w powietrzu bez powodu.
4. Przebieg meczu: rytm jak w meczu (akcje, przerwy, wznowienia, zmiany tempa), liczby w zakresach z
   `docs/zespol-ai-2d.md` rozdz. 8 (po naprawie: kalibracja w kolejnym kroku).
5. Oglądanie: właściciel ocenia wizualnie, że przebieg wygląda jak mecz (kryterium końcowe).

Źródło wzorca: FM2005 analizowany w Ghidrze (tylko ideały, bez kodu i stałych), `docs/fm2005-analiza.md` (sesje 1 i 2).
Brak w analizie: pozycjonowanie zespołu i zachowanie bez piłki (wzory kotwic, interpolacja po położeniu piłki,
krycie). To trzeba uzupełnić w Ghidrze (funkcje z listy LP_ w dokumencie analizy, np. 00b5ac00, 00b5b5e0, 00bd6660).

Etapy:
A. (równolegle) Analiza FM2005 w Ghidrze: pozycjonowanie zespołu, zachowanie bez piłki, krycie, wybór podania.
   Wynik: `docs/fm2005-pozycjonowanie.md` (własnymi słowami, adresy, [SPRAWDZONE]/[INTERPRETACJA]).
B. (równolegle) Diagnoza obecnego meczu: metryki (prędkości, teleporty, odstępy, kształt linii, długości posiadania,
   skoki piłki) i lista defektów wg ważności. Wynik: `docs/diagnoza-mecz2d.md`.
C. Naprawa po A i B: pozycjonowanie i ruch bez piłki (wzór FM2005, własna implementacja w `src/engine/match2d/`),
   potem przebieg piłki i rytm meczu. Programista (Opus). Gra bez zmian (wzorzec lokalny).
D. Weryfikacja: testy metryk z pkt 1-4 (automatyczne), kontrola jakości (Opus), znawca (Sonnet) ocenia przebieg
   z pliku. Po scaleniu właściciel ogląda mecz w podglądzie.

Zasady: nic nie zmienia gry; FM2005 tylko jako inspiracja (bez kopiowania); decyzje merytoryczne podejmują znawca
i kontrola jakości; wynik i raport dla właściciela krótko i prostymi słowami.
