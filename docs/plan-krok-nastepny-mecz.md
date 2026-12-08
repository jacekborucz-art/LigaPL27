# Plan: kolejny krok po prototypie meczu: strzał, wrzutki, stałe fragmenty i faule w pełnym meczu (Dec 8, 2026)

Stan faktyczny (sprawdzone):
- Gotowe i scalone: ruch zawodnika (M1), pojedynek 1 na 1 z faulem (M2), 2 na 2 z podaniami i przechwytami (M3),
  bramkarz (M4, w tym sytuacja sam na sam, która jeszcze wymaga poprawki wyjścia 11-15 m).
- Nie gotowe: decyzja zawodnika o strzale i wyborze strzału (M5), wrzutki i dośrodkowania w ruchu 2D (M5/M6),
  rzuty rożne, wolne i mur (M6), spalony (M5), zderzenia obrońców i samobój (M5), faul jako zdarzenie w meczu (D).
- W trakcie: prototyp pełnego meczu (`docs/plan-prototyp-mecz.md`, etap 1 na `wip-mecz-1`; zasady zespołu AI na `wip-mecz-2`).

Cel kroku: w prototypie meczu działają wszystkie kluczowe akcje: strzał z różnych pozycji i kątów (decyzja, nie
losowanie), wrzutka i dośrodkowanie do pola karnego, rzut rożny, rzut wolny (bezpośredni i pośredni) z murem, auty,
faule z kartką jako zdarzenie (bez oceny sędziego), spalony, rzut od bramki. Wszystko w pełnym meczu, w pliku do podglądu.

Zasady (bez zmian): gra działa bez zmian; zasada 9 (wynik z przebiegu, bez sterowania); randomness tylko w decyzjach
i rozstrzygnięciach; nowe liczby [SZAC] w ACT; wynik każdej akcji widoczny w podglądzie.

Etapy (po zakończeniu etapu 1 prototypu, w tej kolejności):
1. Decyzja strzału (M5 część 1): z jakiej strefy, pod jakim kątem, kiedy zamiast podania; wybór strzału: płaski przy
   słupku, lob nad bramkarzem, strzał w środek, dobitka. Wejście do modułu `src/engine/match2d/` (nowe pliki).
2. Wrzutka i dośrodkowanie (M5 część 2): rodzaj (z boku, z końca linii, po ziemi, na bliższy/dalszy słupek), wbieganie
   zawodników z drugiej linii, główka, dobitka, piąstkowanie bramkarza w tłoku.
3. Stałe fragmenty (M6): rzut rożny (wykonawca, rodzaj, krycie strefowe albo indywidualne, bramkarz wychodzi),
   rzut wolny bezpośredni (mur: liczba i ustawienie, bramkarz za murem, strzał nad murem albo obok) i pośredni,
   rzut od bramki i aut: rozegranie wg zasad zespołu AI.
4. Faule i kartki jako zdarzenie w meczu (krok D część 1): faul z pojedynku (M2) przechodzi do meczu, rzut wolny
   z miejsca faulu, kartka żółta/czerwona wg prostych progów z kalibracji sędziowskiej (docs/przeglad-sedzia-m2.md).
5. Spalony (M5): linia z pozycji w chwili podania, moment startu napastnika z RUC, pułapka obrońców (rzut wolny pośredni).
6. Zderzenia obrońców i samobój (M5): dwóch do tej samej piłki, trącenie do własnej bramki.

Kryteria zakończenia kroku:
- Pełny mecz zawiera: strzały z różnych pozycji, dośrodkowania, rzuty rożne, wolne (w tym mur), auty, faule z kartkami,
  spalone, rzuty od bramki; wszystko w pliku JSON i w podglądzie.
- Mecz przechodzi bez błędu w sekundach; liczby (gole, strzały, rożne, wolne, faule, kartki) w zakresach kalibracji.
- Testy: nowe moduły z testami, stare testy bez zmian, wzorzec lokalny „obecna gra bez zmian”.

Wykonanie: po scaleniu etapu 1 prototypu. Zespół: programista (Opus) dla etapów 1, 2, 4, 5, 6; znawca i trener
(Sonnet) dla zasad strzału, wrzutki, stałych fragmentów i kartek; matematyk (Opus) do kalibracji; grafik (Sonnet)
do rysowania rzutów rożnych, murów i spalonego w podglądzie; kontrola jakości (Opus) przed scaleniem.
Decyzje merytoryczne podejmują znawca i kontrola jakości; wynik dostaje wlasciciel.
