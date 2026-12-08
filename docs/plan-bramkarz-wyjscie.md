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

## Poprawka 3: wyjście na 11-15 m (Dec 8, 2026, gałąź `wip-gk-wyjscie-3`, uwaga właściciela)

Uwaga właściciela (podgląd, scena „Sam na sam: bramkarz skraca kąt i broni”): bramkarz w sam na sam ma wyjść na ok.
11-15 m od linii, gdy tylko widzi napastnika samego; był 7,3 m przy strzale (przed poprzednią poprawką 3,2 m).

### Analiza (pomiar w każdym kroku sceny, skrypt roboczy z kopią `keeper.js`, ziarno 1 sceny, WYJ 15, JNJ 15)

Stan przed: bramkarz stoi 2,45 m od linii, aż widziana piłka (opóźnienie `lag` 0,3 s) jest 25 m od bramki
(`isOneOnOne`, `ooDist` 25). Decyzja zapada przy piłce 22,8 m, napastnik biegnie już 5,9 m/s. Wybrana głębokość 7,19 m,
przy strzale 7,32 m (bramkarz stoi). Składniki warunku `ooExitDepth` przy decyzji (czas bramkarza do punktu, hamowanie,
zapas kontra czas napastnika do punktu `setDist` m przed punktem):

| punkt d | bieg bramkarza | hamowanie | zapas | razem | napastnik |
|---|---|---|---|---|---|
| 7 m | 1,30 s | 0,48 s | 0,38 s | 2,17 s | 2,24 s (osiągalny) |
| 9 m | 1,57 s | 0,52 s | 0,38 s | 2,47 s | 1,89 s |
| 11 m | 1,83 s | 0,52 s | 0,38 s | 2,73 s | 1,55 s |
| 13 m | 2,09 s | 0,52 s | 0,38 s | 2,99 s | 1,21 s |

- (a) `setDist` (4,5 m przy JNJ 15) w warunku: ok. 0,77 s czasu napastnika, największy pojedynczy składnik; `setMax` 7
  nie działa (setDist 4,5). Ograniczenie `bu - setDist` w `ooExitDepth` (18 m przy decyzji) nie działa.
- (b) hamowanie: 0,52 s, cofa punkt o ok. 1,5 m (bez niego ok. 8,7 m przy decyzji).
- (c) `ooMax` (13 m): nie działa przed poprawką (wyścig kończy się wcześniej).
- (d) napastnik: start z miejsca z 36 m, przy 25 m już 5,9 m/s (bieg), nic nietypowego.
- Przyczyna główna: późne rozpoznanie (od `ooDist` 25 m) przy bramkarzu stojącym 2,45 m od linii. Pomiar 500 scen
  (starty jak w kalibracji): nawet bez `setDist` i bez hamowania w warunku głębokość przy strzale tylko 8,9-9,4 m,
  a bramkarz biegnie wtedy 4-5,6 m/s. Z fizyki: od 2,45 m z miejsca przy piłce 22,7 m i napastniku 5,9 m/s bramkarz w
  pełnym biegu spotyka napastnika (odstęp 5 m) ok. 8,8 m od linii. Wyjście na 11-15 m z ustawieniem przed strzałem jest
  więc możliwe tylko przy wcześniejszym rozpoznaniu.

### Decyzje (programista silnika, do oceny znawcy i QA)

1. Rozpoznanie sam na sam do decyzji wyjścia od `ooSee` 40 m [SZAC] (scena sam na sam, `isOneOnOne` z nowym
   opcjonalnym argumentem `maxD`, domyślnie `ooDist`): bramkarz rusza, gdy tylko widzi napastnika samego z piłką
   (opóźnienie `lag` z UST zostaje). `ooDist` 25 m zostaje w pozostałych miejscach (ułamek `ooFrac`, luźna piłka), więc
   inne sceny bez zmian. 40 m: wyjście za linię obrony; pomiar wrażliwości: 35 i 40 m dają to samo (starty 31-39 m),
   30 m daje 9,8 m (za późno). Scena przyjmuje `cfg.ooSee` (późne rozpoznanie, np. napastnik wychodzi zza obrońcy).
2. Warunek wyjścia bez zmian (wyścig czasu z `setDist`, hamowaniem i zapasem). Przy wczesnym rozpoznaniu nie ogranicza
   głębokości (decyduje zasięg `ooMax` z WYJ i JNJ: 11 m przeciętny, 13 m WYJ/JNJ 15, 15 m WYJ/JNJ 20, 9,8 m WYJ 4).
   Hamowanie zostaje, bo bez niego przy późnym rozpoznaniu bramkarz przy strzale biegnie (1,8 kontra 0,2 m/s); przy
   bliskim napastniku to fizyka zatrzymania, nie sztuczna granica. Usunięcie `setDist` z warunku (wyścig do samego punktu)
   odrzucone: bramkarz przy strzale biegł 3-4 m/s.
3. Napastnik bliżej (późne rozpoznanie) to płycej: `ooSee` 22 m 8,7 m, 25 m ok. 6,7 m, od ok. 32 m zasięg `ooMax`.
   WYJ zmienia jak daleko (zasięg, odwaga), UST jak wcześnie (opóźnienie odczytu) i, przy późnym rozpoznaniu, jak daleko.
4. Bez nowych liczb poza `ooSee`; bez strojenia odsetków obron.
5. Testy (`tests/keeper.m4.test.mjs`): cztery testy mierzyły wyścig czasu w scenie z rozpoznaniem od 25 m (UST: głębokość
   i bieg przy strzale; UST nie bliżej linii; C2 błąd odczytu prędkości; D2 SZY napastnika). Z daleka wyścig nie działa,
   więc te testy dostały `ooSee: KP.ooDist` (dawna scena bit w bit), progi bez zmian, intencja zachowana. Nowe testy:
   wyjście 11-15 m (decyzja przy piłce ponad 28 m, głębokość przy strzale równa zasięgowi, bramkarz stoi średnio poniżej
   0,5 m/s, przeciętny ponad 10,7 m, WYJ/JNJ 20 poniżej 16 m), płynność względem `ooSee` (płycej przy późnym rozpoznaniu),
   test bezwzględny „bramkarz stoi przy strzale” przy późnym rozpoznaniu (warunek QA 2 R1, zabija mutację bez hamowania).
   Mutacja „ignoruj ooSee” pada na dwóch nowych testach.

### Wynik kontrolny (3000 scen, starty jak w kalibracji)

- Scena `sam-na-sam` (ziarno 1): głębokość przy strzale 7,32 m -> 13,05 m; bramkarz rusza przy piłce 36 m, staje na
  13 m przy piłce ok. 23 m, stoi przy strzale.
- Kalibracja M4 1na1 (przed -> po): przeciętny 52,3 -> 52,6 % [40-45], świetny 81,0 -> 83,8 % [48-54], słaby 32,5 -> 33,6 %
  [33-38], III liga 30,6 -> 31,0 % [30-36]; głębokość przy strzale 6,72 -> 11,00 m (przeciętny), 7,68 -> 13,40 m (świetny),
  6,19 -> 9,40 m (słaby); loby 63,6 -> 65,8 % (przeciętny). Odchyłka łączna 52,7 -> 55,4.
- Przegląd WYJ/UST/JNJ (obrony %, przed -> po): WYJ 4 / 10 / 18: 53,3 / 53,2 / 53,5 -> 52,4 / 52,4 / 52,8; UST 4 / 18:
  47,2 / 59,4 -> 49,2 / 55,6 (różnica +12,2 -> +6,4 p.p.); JNJ 4 / 18: 43,7 / 65,4 -> 39,1 / 70,4 (+21,7 -> +31,3 p.p.).
- Do M5 (bez strojenia teraz): wpływ JNJ rośnie, bo reguła lobu czyta `setDist` z JNJ (QA 2 R2), a głębszy bramkarz
  częściej jest w zasięgu tej reguły; wpływ UST maleje, bo przy wczesnym rozpoznaniu opóźnienie odczytu nie zmienia
  głębokości. Napastnik przy bramkarzu na 11-13 m strzela z ok. 15-18 m (próg odstępu 5 m); decyzja napastnika w M5.
