# Przegląd QA: prototyp meczu 2D, etap 1 (gałąź wip-mecz-1), Dec 8, 2026

Autor: QA (kontrola jakości). Zakres: commity 9c56393..f177a51 na `wip-mecz-1` (baza 7fbb941 z `silnik-2d`),
plan `docs/plan-prototyp-mecz.md` (etap 1, kryteria, „Decyzje”, status), spec zespołu AI `docs/zespol-ai-2d.md`
z gałęzi `wip-mecz-2` (rozdz. 10 MUST).

## Werdykt: SCALIĆ (MERGE)

Pełny mecz przechodzi bez błędu w ok. 1,6-2,4 s, bez NaN, wszyscy na boisku, statystyki zgodne ze zdarzeniami,
gra bez zmian (bit w bit). Braki wobec spec to uproszczenia lub elementy częściowe, nie błędy blokujące pokaz;
lista niżej jako zadania na etap 3-4.

## 1. Gra bez zmian

- Zmienione pliki (git diff 7fbb941..f177a51): tylko nowe `src/engine/match2d/match.js`, `teams2d.js`, `viewer.js`,
  `tools/mecz2d.mjs`, `tools/mecz2d-mecz.json`, `tests/mecz2d.test.mjs`, blok `ACT.match2d` na końcu
  `src/engine/actions/config.js` (config.js:713-784, końce linii CRLF zachowane, `git ls-files --eol`: i/crlf w/crlf),
  `sw.js` (tylko skróty plików z `npm run sw`), `docs/plan-prototyp-mecz.md`. Nic w `src/engine/match/` ani w grze.
- `node tools/wzorzec-lokalny.mjs` w kopii z `git archive HEAD`: „obecna gra bez zmian (bit w bit wobec wzorca)”.
- M1-M4: w tej kopii `node tools/ruch-m1.mjs`, `pojedynki-m2.mjs`, `gra-m3.mjs`, `bramkarz-m4.mjs`; `cmp` wszystkich
  czterech `tools/*-scenariusze.json` z plikami gałęzi: identyczne.
- `node tools/sw-list.cjs` w kopii: `sw.js` identyczny z zapisanym (464 pliki, v0.3-3c809899ab).
- `node tools/mecz2d.mjs 1` w kopii: `tools/mecz2d-mecz.json` identyczny bajt w bajt z zapisanym (5 206 486 B).

## 2. Poprawność meczu (20 ziaren, Legia 4-2-3-1 - Lech 4-3-3, skrypt QA z zapisem klatek każdego meczu)

| Sprawdzenie | Wynik |
|---|---|
| Wyjątek | brak w 20 meczach |
| NaN w klatkach (piłka, 22 zawodników, wszystkie pola) i w statystykach | 0 |
| Zawodnik poza boiskiem (margines 0,5 m) | 0 klatek |
| Piłka poza boiskiem w zapisie | 1-6 klatek na mecz, odchylenie najwyżej 0,00 m (zaokrąglenie Float32 na linii) |
| Gole w zdarzeniach = wynik = suma `goals` | tak, każdy mecz |
| Strzały >= celne, podania celne <= podania (obie drużyny osobno) | tak |
| Dwie połowy (`przerwa` raz, ostatnie zdarzenie `koniec`) | tak |
| Wznowienia w 20 meczach | aut 421, od bramki 122, rożny 43, wolny 459 (każde w wielu meczach) |
| Czas meczu | najwyżej 2,04 s (Windows, Node 24), limit 10 s |
| Samobóje | 2 z 67 goli (po bloku strzału i po piąstkowaniu), wiarygodne |

Średnio na mecz: gole 3,35, strzały 23,7 (celne 54 %), faule 23, auty 21, od bramki 6,1, rożne 2,2, spalone 0,2,
podania 1544 (celność 90 %), dośrodkowania 12,7, faule w polu karnym zamienione na wolny 0,45.

## 3. Zgodność z MUST spec zespołu AI (rozdz. 10)

| MUST | Stan | Dowód / brak |
|---|---|---|
| Stany ATAK, OBRONA, PO_STRACIE, PO_ODBIORZE, WOLNA, przełączanie 2.4 | jest, częściowo | match.js:51, 216-248. Brak wcześniejszego końca stanu przejścia przy stabilnym posiadaniu 2 s (2.4 a). |
| Cel = dom + przesunięcie `k` + wysokość linii L (średnia) | jest | match.js:264-323; histereza i prędkości 1.1: 363-371; separacja 1222-1229. Linia nigdy przed piłką (decyzja 6, odstępstwo od 2.1 opisane). Brak 1.1 p. 5 (powrót do dom po zakleszczeniu). |
| Role: BR podstawowy, ŚO/BO linia i asekuracja, reszta, wbieg NAP i BP za linię | jest, częściowo | match.js:296-320, 341-360, startRuns 658-669 (NAP, SN, BP). Brak: bramkarz za linią po stracie (`L` - 20, 1.2), wyjście M4 w sam na sam wyłączone (opisane w „Ograniczeniach”). |
| Pressing: 1 naciskający, drugi do 10 m, blok poza polem, wyzwalacz D | jest | match.js:385-419 (LP 40-75, Dt <= 2 s, nie ŚO, warunek 3 w 20 m, 8 s i odpoczynek 3 s: 423). Wyzwalacze 3.3 p. 1, 3, 6; brak p. 2, 4, 5 (nie MUST) i warunku zmęczenia < 40 % (3.3 b). |
| Wybór akcji: strzał A/B/C, podanie bezpieczne / do przodu, prowadzenie do 3,5 s, długie jako wyjście z presji, dośrodkowanie od ax 75 | jest, częściowo | match.js:484-647. Brak w wierszach A i B warunku „partner z wyższym xG o 0,15 / 0,1” (4.7). Pod presją P >= 2 tylko wiersz A: zgodnie (501). |
| Spalony prosty z błędem oceny | jest, z usterką | ocena z błędem 513, 521; gwizdek 92 %: 872-879. Usterka: `doPass` (687) liczy spalony także przy wyrzucie z autu, od bramki i krótkim rożnym (przepisy: bez spalonego). W 20 meczach 0 takich przypadków (spalone 4 łącznie), ale do poprawy. |
| Przejścia 5.1 i 5.2 skrócone | jest | kontrpressing do 3 w 12 m, bez niego po stracie w S1, przerwanie przy 15 m: 394-401; kontra NAP/SN 252-261, próg prostopadłego 0,30 w kontrze 563. |
| Stałe fragmenty: aut, od bramki krótko/długo, rożny, wolny | jest, częściowo | 972-1125. Od bramki i wyrzut bramkarza idą ogólnym wyborem akcji (tryb `gk`): reguła 6.2 „rywal wysoko, więc długo 40-60 m” i wyrzut ręką 4.10 nie są wprost; stałe `gkLong`, `gkShortR`, `gkThrow`, `carryLook` w ACT.match2d nieużywane. Mur brak (LATER, decyzja 11). |
| Zasady rozdz. 9 | jest | jeden generator z ziarnem (67), te same funkcje dla obu drużyn, wynik nie wpływa na decyzje (wynik czytany tylko w tekstach zdarzeń 1122, 1262, 1268); test powtarzalności ziarna. |
| Konfig jako jedyny plik wartości | częściowo | ACT.match2d config.js:713-784; w match.js zostały stałe w kodzie (np. 0,8 s presji czasowej 506, 596; 12 m DP 418; 0,45 odcięcia 437; 0,3 tyłem 407; 2 m krycia 337). Do przeniesienia przy kalibracji. |

## 4. Decyzje „bez keeperSpot z M4” i „podanie do bramkarza tylko po ziemi do 20 m”

- Opisane w planie (Decyzje, p. 9) i w kodzie (match.js:351). Ustawienie bramkarza w 30 m to dokładnie wzór spec 1.2
  (`d` = 2,5 + 0,10 x (dystans - 11) w 2,5-6 m, kąt do 0,5 m od słupka: 352-356), więc zgodne ze spec.
- Podanie do bramkarza (519): tylko w grze otwartej, do `gkPassMax` 20 m, najwyżej raz na `gkGap` 20 s, gdy rywal nie
  ma `Dt` <= 1,5 s do bramkarza (spec 4.3). Przy 20 m rodzaj `feet` (po ziemi, 536). Bramkarz nie łapie podań własnej
  drużyny (855: tylko piłka rywala), co zgadza się z przepisem o podaniu do bramkarza. Ograniczenie 20 m jest ostrzejsze
  niż spec (bezpieczne do 18 m, średnie do 30 m), ale nie sprzeczne.

## 5. Podgląd

- `tools/podglad-ruchu.html`: jedna zmiana, `mecz2d-mecz.json` na początku listy plików (i komentarz kolejności).
  Grafika i animacja bez zmian.
- Funkcja `sprawdz` podglądu wyjęta z pliku i uruchomiona w Node na `tools/mecz2d-mecz.json`: bez błędu, 41 scenariuszy
  (40 klipów + `pelny-mecz`: 5641 klatek zawodników, 14 101 klatek piłki, 2136 zdarzeń).
- Przeglądarka (Playwright, serwer na 127.0.0.1:8791, zatrzymany): „Wczytano mecz2d-mecz.json z serwera.”, 41 pozycji
  na liście, ostatnia „Pełny mecz: Legia Warszawa 4:1 Lech Poznań”; w konsoli tylko brak favicon (404).

## 6. Testy

- `node --test tests/mecz2d.test.mjs`: 5/5 (44 s).
- 7 standardowych plików silnika 2D (`keeper.m4`, `m3`, `duel.m2`, `motion.m1`, `core`, `actions.off`,
  `actions.shadow`): 143/143 na gałęzi.
- Po scaleniu z obecnym `silnik-2d` (zmiany w keeper.js i config.js z wip-gk-wyjscie-3, konflikt tylko w `sw.js`,
  rozwiązany przez `npm run sw`): 20 ziaren daje identyczne statystyki, plik meczu identyczny, wzorzec „bez zmian”,
  `mecz2d` + 7 standardowych plików: 151/151.
- Pełny `npm test` w kopii po scaleniu: 1350/1357. Niezdane: 5 znanych różnic środowiska (4 złote skróty:
  „Pełny silnik: 210 meczów”, „Siła drużyn ... bez zmian”, „Wszystkie wyłączniki false”, „Wyłączniki TACTIX false”;
  oraz „Pełny sezon z pucharami ... poniżej 15 s”, 21 s) i 2 testy czasu pod obciążeniem („Pełny sezon: wszystkie mecze
  rozegrane”, „Silnik ... poniżej 10 ms na mecz”), które osobno przechodzą (`tests/season.test.mjs` 12/12,
  `tests/matchEngine.test.mjs` 14/14). Nic ponad to; ten sam obraz co w raporcie programisty (1347/1354 przed
  scaleniem M4 z QA 3).

## 7. Zasady kodu

- Komentarze po polsku, identyfikatory po angielsku: tak.
- [SZAC]: blok ACT.match2d ma jedno zbiorcze oznaczenie w nagłówku (config.js:716: „Wszystkie liczby [SZAC] ...,
  własne programisty oznaczone prog.”). Przyjęte; przy kalibracji warto oznaczać linie pojedynczo jak w ACT.keeper.
- Brak półpauzy (em dash) w nowym kodzie i dokumentach.
- Martwy kod do usunięcia przy okazji: `const k ...; void k;` (494-495), `const g = T.goal;` i `void g;` (1058, 1088).

## 8. Zadania na kolejne etapy (nie blokują scalenia)

1. Spalony tylko z gry otwartej: w `doPass` przekazać tryb wznowienia i dla autu, od bramki i rożnego `offside = false`.
2. Od bramki i wyrzut bramkarza wg 6.2 i 4.10 (użyć `gkLong`, `gkShortR`, `gkThrow`) albo usunąć nieużywane stałe.
3. Strzał A/B: warunek partnera z wyższym xG (4.7).
4. Kalibracja (etap 4): podania 1544 na mecz (cel 800-900), celność 90 % (78-84), rożne 2,2 (9), spalone 0,2 (4),
   gole 3,35 (2,4-2,9), celne 54 % (35 %).
5. Rzuty wolne za spalony nie są liczone w `freeKicks` (tylko w `offsides`); przy statystykach dla gracza ujednolicić.
6. Przenieść stałe z kodu do ACT.match2d (rozdz. 3, ostatni wiersz tabeli).

## 9. Polecenia i scalenie

```
git archive HEAD | tar -x -C <kopia>; cd <kopia>
node tools/wzorzec-lokalny.mjs
node tools/ruch-m1.mjs; node tools/pojedynki-m2.mjs; node tools/gra-m3.mjs; node tools/bramkarz-m4.mjs   # cmp z gałęzią
node tools/sw-list.cjs; node tools/mecz2d.mjs 1                                                       # cmp z gałęzią
node --test tests/mecz2d.test.mjs
node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs tests/motion.m1.test.mjs tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs
```
