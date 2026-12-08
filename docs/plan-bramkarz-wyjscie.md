# Plan: wyjście bramkarza w sam na sam zależne od czasu (poprawka modelu, Dec 8, 2026)

Problem: w scenie sam na sam bramkarz czeka długo i spotyka napastnika na ok. 5 m. Przyczyna: parametr `ooFrac`
(wyjście na metr zbliżenia piłki) dobrany pod odsetek obron, a nie pod mechanikę. Zgodnie z zasadą 9 wynik ma
wynikać z mechaniki.

Zmiana (tylko `src/engine/actions/keeper.js` i stałe w `ACT.keeper`):
1. Decyzja wyjścia w sam na sam: bramkarz rusza do przewidywanego punktu toru piłki, gdy zdąży tam dobiec przed
   napastnikiem z zapasem. Czas bramkarza i napastnika z `timeToReachFrom` (M1), zapas [SZAC], czas reakcji z UST.
2. WYJ wpływa na zasięg i odwagę wyjścia (nie na stały ułamek), UST na dokładność odczytu toru.
3. `ooFrac` przestaje być głównym parametrem wyjścia; zostaje tylko jako ograniczenie dolne/górne, jeśli potrzebne.
4. Ponowna kalibracja odsetka obron sam na sam (cel 40-45 % dla przeciętnego, z docs/przeglad-znawca-m4.md) jako
   kontrola, nie jako cel strojenia: wynik ma wyjść z mechaniki; jeśli wypadnie poza cel, zgłosić znawcy, nie
   dostrajać na siłę.

Testy: typowe sam na sam, bramkarz wychodzi wyraźnie wcześniej niż obecnie; napastnik rzadko dochodzi do bramkarza
na 5 m; WYJ/UST zmieniają moment wyjścia płynnie; brak NaN; gra bez zmian (wzorzec lokalny).

Wykonanie: programista (Opus) w worktree `wip-gk-wyjscie` od `silnik-2d`; znawca futbolu (Sonnet) ocenia realizm;
kontrola jakości (Opus) decyduje o scaleniu do `silnik-2d`. Decyzje merytoryczne podejmują znawca i QA.
Po zakończeniu: wpis w `docs/dziennik.md`, status w `docs/decyzje-zawodnika.md`.
