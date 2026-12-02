# Przegląd sędziego, krok M2 (faule w pojedynku 1 na 1), Dec 1, 2026

Agent: sędzia, ekspert przepisów (Sonnet, medium), tylko odczyt. Liczby [SZAC].

## Wnioski

- Rodzaje przewinień w 1 na 1 (Przepis 12) i co je odróżnia w danych: podcięcie lub kopnięcie (wślizg albo odbiór,
  obrońca nie dotknął najpierw piłki), wejście od tyłu lub z boku (kąt wejścia), popchnięcie lub trzymanie (odbiór
  stojąc, mała odległość, piłka przy nodze), blokowanie bez piłki (piłka luźna poza zasięgiem obrońcy, wejście w tor;
  dziś nie występuje). „Nierozważne / z narażeniem / nadmierna siła” to ocena sędziego (krok D), nie rodzaj.
- Faul w ok. 13 % prób odbioru: wiarygodny poziom bazowy. Ok. 19 % pojedynków równych zawodników kończy się faulem,
  ale nie przenosić tego wprost na mecz: w grze większość pojedynków kończy się bez kontaktu. Faule na mecz
  (25-28) kalibrować w kroku D przez częstość pojedynków.
- Wślizg 23-25 % prób to dużo (realnie ok. 10-20 %), częściowo przez ustawienie piaskownicy.
- Cele dla kroku D: ok. 15 % fauli z żółtą, czerwone bezpośrednie ok. 0,3-0,5 % fauli; wślizg z tyłu częściej z kartką.
- Korzyść: w M2 tylko zapis, czy była możliwa; blokowanie ciałem bez piłki dopiero w M3 lub D.

## Zalecenia

- MUST (M2 teraz, tylko zapis, bez zmiany liczb): w zdarzeniu „faul” pola `kind` (`tackle_stand`, `slide`,
  `from_behind`, zarezerwowane `hold_push`, `block`), `behind`, `slide`, `sep`, `pF`, `vDef`, `vAtt`, prędkość
  zbliżania, `ballPlayable`, `touchedBallFirst` (w M2 false), zmęczenie i agresja obrońcy, pozycje obu, odległość
  i kąt napastnika do bramki, czy sam na sam, kontrola piłki, `advantagePossible`, numer próby, czas.
- SHOULD: rozbić szansę faulu na rodzaje; test, że każdy faul ma komplet pól bez NaN.
- LATER (krok D): ocena sędziego i kartki, przerwana sytuacja bramkowa i korzystna akcja, korzyść, drugi arbiter,
  VAR, kalibracja do 25-28 fauli i ok. 4 żółtych na mecz.
