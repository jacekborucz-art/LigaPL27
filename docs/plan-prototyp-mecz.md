# Plan: prototyp meczu 2D (pokaz kluczowych akcji i pelnego meczu), Dec 8, 2026

Cel (decyzja wlasciciela): w mozliwie krotkim czasie zbudowac prototyp, ktory pokaze co najmniej kluczowe akcje meczu,
najlepiej caly mecz do obejrzenia w podgladzie 2D. Priorytet: dzialajacy pelny mecz (nawet uproszczony) przed
dopracowaniem pojedynczych elementow. Dopracowanie kolejno: po pokazie pelnego meczu.

## Co juz mamy (scalone do silnik-2d)
- M1 ruch zawodnika, M2 pojedynek 1 na 1, M3 2 na 2 (podania, przechwyty, gra bez pilki), M4 bramkarz.
- Podglad 2D (tools/podglad-ruchu.html) do odtwarzania scen (wzor JSON: players frames, ball, events, passes, goal).
- Mapa decyzji: docs/decyzje-zawodnika.md.

## Zasada architektury (nowa, zeby nie psuc gry)
- Nowy modul `src/engine/match2d/` (tylko nowe pliki). Nic w `src/engine/match/` ani w grze nie zmieniamy.
- Silnik 2D skladany z istniejacych klockow: ruch (motion.js), pilka (ball.js), decyzje i pojedynki (duel.js, pass.js,
  offball.js), bramka i bramkarz (goal.js, keeper.js), boisko (pitch.js), formacje (src/data/formations.js).
- Glowna petla: krok 0,2 s, zawodnicy 22 + pilka, decyzje co 0,4 s, stan posiadania (kto ma pilke, druzyna w ataku).
- Wyjscia: wynik meczu z przebiegu (zasada 9: bez sterowania wynikiem), statystyki z dziennika zdarzen, pliki
  JSON w formacie podgladu: (a) klipy kluczowych akcji (gol, strzal, obrona, faul, rozny), (b) caly mecz jako
  jeden plik z kluczowymi klatkami co 1 s (zeby plik byl mały i dało się oglądać x2, x4, x8).

## Etapy i przydzial (rownolegle tam gdzie sie da)
Etap 1 (dzisiaj): szkielet meczu 2D: 22 zawodników w formacji, pilka, rozpoczecie, posiadanie, podania i strzaly
  z istniejacych funkcji, aut i wznowienie z miejsca, gol i koniec polowy. Narzedzie `tools/mecz2d.mjs`: jeden mecz
  od startu do konca (90 min symulowanego czasu), wypisuje statystyki i zapisuje JSON pelnego meczu. Programista (Opus).
Etap 2 (rownolegle z etapem 1): zespol AI: role (bramkarz, obrona, pomoc, atak), zasady ustawienia wzgledem pilki,
  pressing, asekuracja, przejscie po stracie. Znawca futbolu i trener (Sonnet) pisze spec (docs/zespol-ai-2d.md)
  z wartosciami [SZAC] i zasadami; programista wdraza.
Etap 3: stale fragmenty uproszczone (rozny, rzut wolny, rzut karny) z modulow M6 (jeszcze nie zrobione: wstawic proste
  wersje: rozny = dosrodkowanie w pole + bramkarz/obrona, wolny = strzal lub dosrodkowanie).
Etap 4: kalibracja do wynikow realnego meczu (cele: ok. 2,7 gola, 24 strzaly, 26 fauli, posiadanie ok. 50 %), matematyk
  (Opus). Testy: `npm test`-owe testy silnika 2D bez zmian, testy meczu (dlugosc, brak NaN, gole 0-7, zdarzenia spojne).
Etap 5: podglad pelnego meczu: lista akcji, skok do minuty, tempo x2-x8 (grafik, Sonnet).
Etap 6: QA (Opus) i decyzja o scaleniu do silnik-2d (decyzja zespolu, wlasciciel dostaje raport).

## Kryteria gotowosci prototypu (pierwszy pokaz)
- Pelny mecz (90 min) przechodzi bez bledu, w czasie rzedu sekund na PC.
- Co najmniej: gole, strzaly, obrony bramkarza, faule, auty, rozne, zmiany posiadania; wszystko w pliku JSON.
- Mozna obejrzec w podgladzie: klipy kluczowych akcji i caly mecz w skroconym tempie.
- Zgodnosc z celami statystycznymi w rozsadnym zakresie (nie dopasowujemy na sile, kalibracja tylko mechanika).

## Co nie wchodzi w prototyp
- Zmiany i taktyka gracza w meczu, kontuzje, kartki wg przepisow (krok D), VAR, rzuty karne (poza prostym).
- Dopracowanie kazdej decyzji (to po pokazie).

## Wykonanie
Programista silnika (Opus) buduje etap 1; zespol AI (Sonnet, znawca) etap 2; grafik (Sonnet) etap 5 po pierwszym
pliku meczu. Kazdy etap commitowany na wlasnej galezi `wip-mecz-<etap>` od `silnik-2d`, scalanie po QA.
Decyzje merytoryczne podejmuja znawca i QA; wlasciciel dostaje raport po zakonczeniu pokazu.
