# Przegląd kontroli jakości, krok M2 (Dec 2, 2026)

Agent: QA (Opus, high), diff `5930185..wip-m2` (HEAD `1581df0`), tylko odczyt, eksperymenty poza repozytorium.

Werdykt: bezpieczne do scalenia (gra bez zmian bit w bit, M2 deterministyczny, bez NaN, zasady ruchu M1 dotrzymane
w 15 552 skrajnych pojedynkach), z zastrzeżeniem skoku zachowania przy wypuszczeniu piłki. Poprawki przed scaleniem.

## Ustalenia

- W1 WYSOKIE: próg wypuszczenia piłki (`paceDiff() >= knockPace`, `duel.js` ok. 399) działa jak wyłącznik:
  SZY 18 na SZY 7 wypuszczenie 48 % pojedynków, na SZY 8 (tuż pod progiem) 0,1 %; kondycja obrońcy 64 kontra 65:
  44 % kontra 0 %. Poprawka: łagodne przejście (kara w użyteczności zamiast progu), testy płynności po SZY obrońcy 6-9
  i po kondycji 55-70.
- S1 ŚREDNIE: skok przy SZY napastnika 13 na 14 (obrońca 10): odbiór -4 do -6 p.p., minięcia +4 do +6 p.p.;
  przyczyna nieustalona. Pozostałe atrybuty 1-20 płynne.
- S2 ŚREDNIE: test „szybki napastnik częściej mija szybkością” przechodzi przez przypadek ziaren (przy obrońcy 10
  wypuszczenie nie zachodzi); przenieść na parę SZY 18 na SZY 7 i kilka zakresów ziaren.
- S3 ŚREDNIE: 10 z 32 mutacji przeżyło: losowanie w fizyce luźnej piłki (zasada 9 niepilnowana na poziomie
  `runDuel`), agresja bez wpływu na decyzję, `decideJit` = 0 (płynność daje ciągły cel dystansu, nie rozrzut;
  poprawić opis w `docs/kalibracja-m2.md`), usunięta ostrożność przy wejściu z tyłu, rodzaj faulu `from_behind`
  nigdy nie występuje, dobieg przy `record: true` nadpisuje wynik, brak zdarzenia „miniecie” przy minięciu.
- NISKIE: dobieg zawyża `stats.touches` przy zapisie klatek; funkcje `ball.js` dają NaN lub Infinity dla
  nieskończonej prędkości; opisy i teksty zdarzeń w części scenariuszy niezgodne z przebiegiem (m.in. „wybija piłkę
  spod nóg” przy luźnej piłce); wyniki „pole”, „czas”, „aut” bez własnego typu zdarzenia; podgląd: typ zdarzenia
  `constructor`/`__proto__` daje „undefined” (użyć `Object.hasOwn`); kilka liczb poza ACT (`DW`, ±1 s, 0,5).

## Sprawdzone i poprawne

Gra bez zmian (wzorzec lokalny, tory M1 bajt w bajt, `sw.js` aktualny, gra nie importuje `ball.js`/`duel.js`);
fizyka piłki zgodna ze wzorem do 1e-6; rekord faulu kompletny; losowanie tylko w decyzjach i rozstrzygnięciach;
podgląd bezpieczny i zgodny wstecz z M1; 60/60 testów.
