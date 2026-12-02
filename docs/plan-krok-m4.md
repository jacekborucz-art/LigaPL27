# Plan kroku M4: bramkarz (piaskownica ruchu, do zgody właściciela)

Stan Dec 2, 2026, gałąź `silnik-2d` (M1, M2, M3 scalone). **Czeka na zgodę właściciela. Kodu jeszcze nie zmieniono.**
Podstawa: `docs/silnik-akcje.md` rozdz. 2.3 (bramkarz), 2.8, 3.3, „Krok M”; `docs/fm2005-analiza.md` sesja 2
(S2.5 bramkarz, S2.6 strzał, wnioski M4, słabości: odległość „sumą osi”); ruch M1, piłka i lot górą M2/M3.

## Po co (prosto)

Czwarty szczebel: bramkarz w bramce i strzały z różnych miejsc. Bramkarz ustawia się tak, żeby zasłonić jak
najwięcej bramki: na linii między piłką a środkiem kąta między słupkami, bliżej lub dalej od linii zależnie od
odległości piłki. Przy sam na sam wychodzi i skraca kąt. Na strzał reaguje z opóźnieniem zależnym od refleksu,
rzuca się w stronę piłki i albo ją łapie, albo odbija (do boku, przed siebie, nad poprzeczkę), albo nie sięga.
Wynik zależy od strzału (miejsce, siła, wysokość) i od bramkarza (refleks, chwytanie, ustawianie się, wychodzenie,
sam na sam, zwinność, wzrost przez skoczność) oraz od losu. Bez strzelającego „z planem”: strzały w M4 są
podawane w scenariuszach (punkt startu, cel w bramce, siła, wysokość); wybór strzału przez zawodnika to M5.
Gra bez zmian; wszystko widać w podglądzie 2D (bramka, rzut bramkarza, wynik).

## Co powstanie (nowe pliki i dopisane stałe)

1. `src/engine/actions/goal.js`: geometria bramki (słupki, poprzeczka 2,44 m, linia), przecięcie toru piłki
   ze światłem bramki (z lotem górą z M3: wysokość w chwili przejścia linii), słupek i poprzeczka jako wynik
   (z prostym odbiciem), strzał obok i nad bramką.
2. `src/engine/actions/keeper.js`:
   - ustawienie: punkt na dwusiecznej kąta widzianego z piłki, głębokość od linii z kompromisu „zakryty kąt
     kontra ryzyko lobu i minięcia” (UST, WYJ), przesunięcie płynne (ruch M1 z większym obrotem bramkarza);
   - wyjście przy sam na sam (WYJ, JNJ) i do luźnej piłki w polu karnym (czas dotarcia z M1 kontra napastnik);
   - reakcja na strzał: czas reakcji z REF (jawny parametr), widoczność (zasłonięcie przez zawodnika na linii
     strzału, przygotowanie pod M5), rzut: zasięg w linii prostej (nie „sumą osi” jak w FM2005), z ZWI, SKO
     (wysoko) i tego, czy bramkarz był w ruchu w przeciwną stronę;
   - wynik obrony: złapanie, odbicie do boku, odbicie przed siebie (dobitka), nad poprzeczkę lub na rożny, muśnięcie,
     brak sięgnięcia; szansa z zapasu zasięgu, siły piłki, CHW, REF, pogody; losowanie tylko tutaj;
   - dośrodkowania (podstawowo): wyjście do górnej piłki w polu bramkowym albo zostanie na linii, złapanie albo
     piąstkowanie zależnie od tłoku (przygotowanie pod M5 i krok D).
3. `src/engine/actions/shots.js`: generator strzałów do testów i scenariuszy (z punktu, w punkt bramki, siła,
   wysokość, podkręcenie zerowe w M4) i rozrzut strzału z WYK/TEC dla serii (decyzja o strzale w M5).
4. `tests/keeper.m4.test.mjs`, `tools/bramkarz-m4.mjs` (serie i scenariusze w formacie podglądu: bramka,
   zdarzenia „strzal”, „obrona”, „zlapanie”, „odbicie”, „gol”, „slupek”, „poprzeczka”, „obok”, „nad”, „wyjscie”),
   rozszerzenie podglądu (bramka w perspektywie z góry, rzut bramkarza jako krótka linia, wynik).
5. Stałe [SZAC] w `ACT.goal` i `ACT.keeper` (tylko dopisanie w `config.js`).

## Testy (proste i sprawdzalne)

- Bramkarz stoi na dwusiecznej kąta (odchylenie najwyżej kilka stopni); przy strzale z ostrego kąta bliższy słupek
  zakryty; przy sam na sam wychodzi dalej niż przy strzale z 25 m.
- Mocny strzał w róg z bliska broniony rzadziej niż słaby w środek; strzał w środek łapany częściej niż odbijany.
- REF 18 broni częściej niż REF 8 przy tym samym strzale; CHW wysokie łapie częściej, rzadziej odbija przed siebie.
- Strzał zasłonięty (zawodnik na linii) broniony rzadziej; strzał z daleka broniony częściej.
- Słupek i poprzeczka występują przy strzałach w okolice słupka; piłka nad poprzeczką nie jest golem.
- Powtarzalność, brak NaN, zasady ruchu M1, płynność wyników przy zmianie atrybutów bramkarza (bez skoków > 5 p.p.).
- Odsetki bliskie realnym [SZAC, sprawdzi znawca]: skuteczność obron ok. 65-75 % celnych strzałów, wyraźnie zależna
  od odległości i miejsca w bramce.

## Co bierzemy z FM2005 i co robimy lepiej

- Bierzemy pomysł: ustawienie na linii piłka i bramka z głębokością od odległości piłki, dalsze wyjście przy sam na sam,
  zasięg rzutu z atrybutów z karą za szybkość piłki i czas reakcji, jakościowe wyniki obrony, piąstkowanie w tłoku.
- Lepiej: dwusieczna kąta zamiast środka bramki; zasięg w linii prostej (FM2005 liczy „sumą osi”, co zniekształca
  rzuty po skosie); czas reakcji jako jawny parametr; kierunek odbicia jako wynik (dobitki i rożne w M5 i D);
  gol zawsze z toru piłki i zasięgu bramkarza, bez osobnej „szansy na gola” (zasada 9).

## Jak sprawdzimy, że gra się nie zmieniła

- Tylko nowe pliki, dopisane stałe, rozszerzony podgląd, `npm run sw`; scenariusze M1, M2, M3 bez zmian bajt w bajt.
- `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”; testy A.1, M1, M2, M3 przechodzą.

## Kto pracuje (do zgody)

| Kolejność | Agent | Model, wysiłek | Zadanie |
|---|---|---|---|
| 1 | Programista silnika | Opus, high | `goal.js`, `keeper.js`, `shots.js`, testy, narzędzie; gdy nie wie jak: FM2005 (analiza, Ghidra) |
| 1 (równolegle) | Grafik | Sonnet, medium | bramka, rzut bramkarza i wyniki w podglądzie |
| 2 | Znawca futbolu i trener bramkarzy (jeden agent) | Sonnet, medium | cele: skuteczność obron wg miejsca i siły, wyjścia, ustawienie |
| 3 | Matematyk | Opus, high | kalibracja do celów |
| na końcu | Kontrola jakości | Opus, high | przegląd przed scaleniem do `silnik-2d` |

Szacunek: 3-4 dni pracy agentów [SZAC].
