# Przegląd kontroli jakości, krok M1 (Dec 1, 2026)

Agent: QA (Opus, high), diff `c9b8759..wip-m1`, tylko odczyt, eksperymenty poza repozytorium.

Werdykt: gra bez zmian (wzorzec lokalny zgodny, `motion.js` nieużywany przez grę), ale **scalenie po poprawkach**,
bo jedno wymaganie planu nie jest spełnione.

## Ustalenia

1. WYSOKIE: `timeToReach` przy zwrocie zaniża czas (np. zwrot 180° na 30 m: ruch 5,82 s, wzór 4,30 s), a test
   (`tests/motion.m1.test.mjs` ok. linii 282) sprawdza odwrotny warunek i to ukrywa; trafienie w cel liczone tylko
   w punktach klatek. Plan wymaga: „nigdy nie zaniża czasu przy zwrocie”. Poprawka: narzut za hamowanie i obrót
   w `timeToReachFrom`, test odwrócony, przecięcie odcinka między klatkami.
2. ŚREDNIE: zapamiętany kierunek biegu psuje się po zapisie stanu do JSON (`NaN` zamienia się w `null`, a warunek
   `h0 - h0 === 0` przepuszcza `null`). Poprawka: `Number.isFinite`.
3. ŚREDNIE: 3 z 14 mutacji przeżyły testy: zdjęta ochrona zapamiętanego kierunku, wyłączone zwolnienie na zakręcie
   (`turnSlow`), pogoda bez wpływu na przyspieszenie. Poprawka: po jednym teście.
4. NISKIE: szybka ścieżka i pełny krok różnią się o zaokrąglenia; na bardzo długich przebiegach tory się rozjeżdżają
   (oba tryby powtarzalne). Opis „identyczne tory” dotyczy 8 scenariuszy.
5. NISKIE: ogromna prędkość wejściowa daje NaN; przyciąć prędkość wejściową.
6. NISKIE: dolna granica truchtu 3,0 m/s wobec 3,5 w rozdz. 2.8, odstępstwo nieopisane.
7. NISKIE: `docs/kalibracja-m1.md` nieaktualny po `5e26491` (test opisany jako niezaliczony, `effRecWyt` jako niewdrożony).
8. NISKIE: podgląd: brak sprawdzenia `targets`, `pitch`, kolejności czasów; techniczny komunikat przy złych danych.
9. NISKIE: koszt 53-79 ms na mecz wobec celu 30 ms (decyzja architekta: wrócić w kroku B na prawdziwych meczach).

## Sprawdzone i poprawne

Niezmienniki fizyki na 600 000 kroków przy skrajnych danych (prędkość, przyspieszenie, hamowanie, skręt, obrót ciała,
zmęczenie w [0,1], brak NaN); determinizm; format JSON zgodny z podglądem; podgląd bezpieczny (teksty przez
`textContent`, test z wstrzykniętym HTML nie zadziałał), bez zasobów z sieci, działa na 1600 i 390 px; 36/36 testów.
