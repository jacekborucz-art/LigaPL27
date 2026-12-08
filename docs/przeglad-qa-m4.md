# Przegląd kontroli jakości, krok M4 (Dec 3, 2026)

Agent: QA (Opus, high), diff `9ded55c..wip-m4` (HEAD `b103cfd`), tylko odczyt, eksperymenty poza repozytorium.

Werdykt: NIE w obecnym stanie, TAK po poprawce W1 i testach z W3. Gra bez zmian bit w bit, scenariusze M1-M3 bajt w bajt,
121/121 testów, deterministyczne (10 losowań na rozstrzygnięcie), płynne po atrybutach (największy skok 2,5 p.p.).

## Ustalenia

- W1 WYSOKIE (zasada 9): scena luźnej piłki (`keeper.js` ok. 728-757) nie sprawdza przejścia piłki przez linię bramkową;
  bramkarz goni bieżące położenie piłki zamiast punktu przechwytu z `rushCall`; warunek przejęcia blokuje bramkarza, gdy
  napastnik jest tuż za piłką. Skutek: piłka wpada do bramki, a scena zapisuje „złapanie”, bramkarz łapie za linią
  (np. 448 na 500 ziaren dla jednego ustawienia, do x = 129,6 m). Poprawka: sprawdzanie przejścia linii na torze,
  gol, aut lub rożny; bieg do punktu przechwytu; test: przejęcie nigdy za linią bramkową.
- W2 ŚREDNIE: `planShot` przy nieosiągalnej wysokości strzela lobem pod 40° (słaby strzał 10 m/s z 16 m: 0 % celnych,
  11 m/s: 100 %). Poprawka: najniższy kąt, przy którym piłka dolatuje, albo strzał niski; test ciągłości po sile.
- W3 ŚREDNIE: 17 z 30 mutacji przeżyło (m.in. brak dwusiecznej, kara za ruch w złą stronę, błąd przy strzale niecelnym,
  złapanie niecelnego liczone jako obrona, ZWI bez wpływu na zasięg, SKO bez wpływu na wysokość, pogoda bez wpływu na
  chwytanie, brak cofania do bliższego słupka, brak opóźnienia odczytu z UST). Poprawka: testy po jednym atrybucie,
  test dwusiecznej z ostrych pozycji, `blad` i `obrona` tylko przy strzale celnym.
- W4 NISKIE-ŚREDNIE: `scatterShot` przy kącie ponad 90° rzutuje cel za strzelca (strzał do tyłu z linii końcowej);
  rozrzut nakładać na kierunek lotu.
- NISKIE: odbicie od słupka i poprzeczki bez uwzględnienia kąta toru; `planShot` z `ty = NaN` daje NaN; nieaktualny
  komentarz `ooShootAt` i status planu, brak wpisu w dzienniku; liczby poza ACT (`keeper.js` ok. 418, 431, 751-799,
  domyślne pozycje scen, strefy `ZONES` w `shots.js`); stałe strzelca sam na sam w `ACT.keeper` (przenieść w M5
  i ponownie skalibrować `ooFrac0`); w podglądzie nachodzące etykiety i powtórzony tekst „błąd bramkarza: Błąd
  bramkarza”; lekka niemonotoniczność po kącie przy bliższym słupku z 14 m.
- Poluzowane progi testów (git log): głębokość wyjścia +1,5 na +1 m, przedziały odległości +20 na +12, zasłona `> 0,2`
  na przedział (uzasadnione przeróbką modelu zasłony).

## Sprawdzone i poprawne

Gra bez zmian; gol tylko z przejścia toru przez światło bramki (poza W1); `goal.js` bez losowania; niezmienniki M1 przed
rzutem (7200 scen); 8120 przebiegów skrajnych bez wyjątków; podgląd bezpieczny i zgodny wstecz.

## Przegląd ponowny (Dec 8, 2026, po poprawkach `33786eb`..`2ee33c1`)

Werdykt: bezpieczne do scalenia do `silnik-2d`: TAK. W1 poprawione (0 przejęć za linią na 5 ustawieniach po 500 ziaren,
tor przez światło bramki bez dotknięcia daje gola), W2 poprawione (strzał po ziemi zamiast lobu, NaN obsłużone),
W3: 25 z 30 mutacji zabitych (przeżywają: brak kary za brak ustawienia, bramkarz nieruchomy przed reakcją, SKO bez
wpływu na górny zasięg, muśnięcie bez odchylenia, scena bez lobu), W4 poprawione, niskie punkty zrobione (jedno `* 0.5`
w `keeper.js` ok. 441 poza ACT; „piłka” dwa razy w tekście błędu). Płynność: najwyżej 2,8 p.p. po atrybutach,
4,7 p.p. po odległości. 130/130 testów, scenariusze M1-M3 i M4 bajt w bajt, progi testów nie poluzowane.
