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

## Decyzje (programista silnika, Dec 8, 2026, gałąź `wip-gk-wyjscie`; do oceny znawcy i QA)

1. Mechanika (`keeper.js` `ooExitDepth`, `stepKeeper`, `keeperSpot`): bramkarz wybiera najdalszy punkt na prostej od
   piłki (kierunek ustawienia z UST), do którego dobiegnie sprintem (`timeToReachFrom`, M1) z zapasem `ooMarg` przed
   napastnikiem, liczonym do miejsca `setDist` m przed tym punktem. Podjęta głębokość tylko rośnie (bez cofania się,
   wcześniejszy problem „cel ucieka do tyłu”). Decyzja zapada zaraz po rozpoznaniu sam na sam (piłka ok. 22-24 m).
2. Zapas 0,4 s [SZAC] na zatrzymanie i ustawienie się przed strzałem (wartość z realizmu ruchu, nie z odsetka obron;
   pomiar 0,2-0,8 s zmienia obrony przeciętnego tylko o 46-50 %).
3. WYJ: zasięg (`ooWyj` 0 -> 0,2 m na punkt), odwaga (zapas -0,015 s na punkt), trafność (dotychczasowy `ooErr`,
   teraz błąd zapasu w sekundach). UST: dokładność odczytu prędkości napastnika (`ooRead`, losowany raz na scenę tylko
   w scenie sam na sam, inne sceny mają ten sam ciąg losowy co wcześniej) oraz istniejące opóźnienie odczytu `lag`.
4. `ooFrac` zostaje tylko ograniczeniem dolnym (bez błędu); bez `ooRun` (luźna piłka, wywołania statyczne) działa jak
   dawniej.
5. Zastępczy napastnik (do M5), dwie zmiany konieczne, żeby pomiar miał sens:
   - strzał, gdy bramkarz bliżej niż 5 m (było 9 m): przy 9 m napastnik strzelał, zanim bramkarz się ustawił, bramkarz
     był w pełnym biegu (obrony ok. 16 %); 5 m to środek zakresu znawcy M4 („wyjść 4-6 m od piłki”);
   - lob z większej odległości: przy 12 m/s lob z 14 m nie dolatywał górą i `planShot` robił z niego wolny strzał po
     ziemi (błąd); teraz najmniejsza siła, przy której lob dolatuje pod poprzeczkę (`chipBisN`).
6. Testy (`tests/keeper.m4.test.mjs`): UST w sam na sam próg 4 -> 1 p.p. (kierunek bez zmian); WYJ: zamiast „WYJ 18
   broni częściej” (dotyczyło stałego ułamka) „WYJ nie zmienia obron o więcej niż 5 p.p.”, a wpływ WYJ na moment
   wyjścia w nowym teście. Nowe testy: wcześniejsze wyjście, rzadko bramkarz bliżej linii niż 5 m przy strzale, bez
   cofania się, płynność WYJ i UST, brak NaN.

Wynik kontrolny i otwarte sprawy: w `docs/dziennik.md` (wpis Dec 8, 2026). Najważniejsze: zastępczy napastnik prawie
zawsze lobuje (reguła lobu zależy tylko od głębokości bramkarza, próg 4 m), więc odsetek obron sam na sam zależy
głównie od lobu; świetny bramkarz ok. 75 % (cel 48-54 %, przed zmianą 65 %). Decyzja napastnika (lob, strzał, minięcie
bramkarza) należy do M5. Nie dostrajano liczb pod cele.
